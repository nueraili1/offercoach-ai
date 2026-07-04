/**
 * 面试 AI 服务层
 *
 * 4 条核心链路:创建会话(首题)、下一题、追问、复盘。
 * 每条链路优先调用真实 LLM,失败时优雅降级到 mock。
 *
 * 设计原则:
 * - 前端 API 签名不变,只替换服务端实现
 * - LLM 失败时静默 fallback,不让 demo 崩
 * - 返回结构严格匹配现有类型,字段缺失时有兜底
 */

import {
  chatJson,
  chatText,
  isLLMAvailable,
  type ChatMessage,
} from "./client";
import {
  buildFirstQuestionPrompt,
  buildFollowupSystemPrompt,
  buildFollowupUserPrompt,
  buildInterviewerSystemPrompt,
  buildJobTargetSystemPrompt,
  buildJobTargetUserPrompt,
  buildNextQuestionPrompt,
  buildReviewSystemPrompt,
  buildReviewUserPrompt,
} from "./prompts";
import { normalizeParseResult } from "@/lib/job-target/normalize";
import { scenarioQuestions } from "@/lib/mocks/data";
import { getMockFallbackQuestion } from "@/lib/mocks/language-fallback";
import * as mockService from "@/lib/mocks/service";
import type {
  FollowupResponse,
  InterviewAnswerResponse,
  InterviewMessage,
  InterviewSession,
  JobTargetInterviewContext,
  JobTargetKnowledgeHint,
  JobTargetParseResult,
  JobTargetPressureContext,
  PracticeRole,
  ProgrammingLanguage,
  QuestionType,
  ReviewReport,
  RetrievedKnowledgeDoc,
  ScenarioId,
} from "@/types";

/** jobContext 兼容三种形态:无 / 字符串(旧调用) / 结构化对象(本轮升级) */
type JobContextParam = JobTargetInterviewContext | string | undefined;

/** 判断 jobContext 是否为结构化对象(非字符串、非 undefined) */
function isStructuredJobContext(ctx: JobContextParam): ctx is JobTargetInterviewContext {
  return !!ctx && typeof ctx === "object";
}

const questionFlow: QuestionType[] = [
  "self-introduction",
  "project",
  "foundation",
  "scenario",
  "reflection",
];

/** 主流程固定 5 轮，不允许提前结束 */
const MAIN_INTERVIEW_ROUNDS = 5;

/** 每轮的中文描述，用于兜底题和 prompt */
const roundLabelMap = [
  "自我介绍",
  "项目追问",
  "基础题",
  "场景题",
  "反问 / 总结",
] as const;

// 每条链路的超时(ms),超时后立即走 mock fallback
// 比赛演示用:避免长时间停在 loading 状态
const TIMEOUT = {
  createSession: 8000,
  nextQuestion: 8000,
  followup: 10000,
  review: 10000,
  // 岗位解析需要完整提取多字段,模型响应较慢,给更长时间
  jobTargetParse: 20000,
} as const;

const scenarioNameMap: Record<ScenarioId, string> = {
  "backend-intern": "后端实习",
  "frontend-intern": "前端实习",
  "test-development": "测开",
  "ai-application": "大模型应用",
  "resume-simulation": "简历模拟",
  "general-interview": "综合面试",
};

/** 把对话历史格式化为 LLM 可读的 messages */
function buildConversationMessages(
  systemPrompt: string,
  history: InterviewMessage[],
  userPrompt: string,
): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: "system", content: systemPrompt }];
  for (const msg of history) {
    messages.push({
      role: msg.role === "assistant" ? "assistant" : "user",
      content: msg.content,
    });
  }
  messages.push({ role: "user", content: userPrompt });
  return messages;
}

// ============================================================
// 1. 创建会话(生成首题)
// ============================================================

export interface CreateSessionOptions {
  /** 岗位定制上下文(结构化对象或字符串,字符串形态为旧调用兼容) */
  jobContext?: JobContextParam;
  /** RAG 知识提示块(为后续真实 RAG 预埋) */
  knowledgeHints?: JobTargetKnowledgeHint[];
  /** RAG v1:从知识库检索到的完整文档,注入 system prompt */
  retrievedDocs?: RetrievedKnowledgeDoc[];
}

export async function createSession(
  scenarioId: ScenarioId,
  jobContext?: JobContextParam,
  knowledgeHints?: JobTargetKnowledgeHint[],
  retrievedDocs?: RetrievedKnowledgeDoc[],
): Promise<InterviewSession> {
  // LLM 不可用时直接走 mock
  // 多语言能力 v1:岗位定制场景用 role+language fallback,不再掉回 Java 偏置
  if (!isLLMAvailable()) {
    if (isStructuredJobContext(jobContext)) {
      const role = scenarioIdToRole(scenarioId, jobContext);
      const lang = jobContext.primaryLanguage ?? null;
      return mockSessionFromFallback(scenarioId, role, lang, 0);
    }
    return mockService.createSession(scenarioId);
  }

  try {
    const systemPrompt = buildInterviewerSystemPrompt(scenarioId, jobContext, knowledgeHints, retrievedDocs);
    const userPrompt = buildFirstQuestionPrompt(scenarioId, jobContext);
    const firstQuestion = await chatText(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      { temperature: 0.8, timeoutMs: TIMEOUT.createSession },
    );

    const sessionId = `session-${scenarioId}-${Date.now()}`;
    return {
      id: sessionId,
      scenarioId,
      status: "waiting",
      currentQuestionIndex: 0,
      startedAt: new Date().toISOString(),
      messages: [
        {
          id: `${sessionId}-q0`,
          role: "assistant",
          content: firstQuestion.trim(),
          questionType: "self-introduction",
          timestamp: new Date().toISOString(),
        },
      ],
    };
  } catch (error) {
    console.warn("[ai/createSession] LLM 失败,回退 mock:", error);
    // 多语言能力 v1:LLM 失败也走 role+language fallback
    if (isStructuredJobContext(jobContext)) {
      const role = scenarioIdToRole(scenarioId, jobContext);
      const lang = jobContext.primaryLanguage ?? null;
      return mockSessionFromFallback(scenarioId, role, lang, 0);
    }
    return mockService.createSession(scenarioId);
  }
}

/** ScenarioId -> PracticeRole 映射,用于把 scenarioId 转成 language fallback 需要的 role */
function scenarioIdToRole(
  scenarioId: ScenarioId,
  jobContext: JobTargetInterviewContext,
): PracticeRole {
  switch (scenarioId) {
    case "backend-intern":
      return "backend";
    case "frontend-intern":
      return "frontend";
    case "ai-application":
      return "ai-application";
    case "test-development":
      return "test-development";
    case "resume-simulation":
    case "general-interview":
    default:
      // 综合场景按 direction 推断
      if (jobContext.direction?.includes("前端")) return "frontend";
      if (jobContext.direction?.includes("AI")) return "ai-application";
      if (jobContext.direction?.includes("测开")) return "test-development";
      return "computer-fundamentals";
  }
}

/** 用 role + language fallback 构造一个 mock session */
function mockSessionFromFallback(
  scenarioId: ScenarioId,
  role: PracticeRole,
  language: ProgrammingLanguage | null,
  round: 0 | 1 | 2 | 3 | 4,
): InterviewSession {
  const sessionId = `session-${scenarioId}-${Date.now()}`;
  const firstQuestion = getMockFallbackQuestion(role, language, round);
  return {
    id: sessionId,
    scenarioId,
    status: "waiting",
    currentQuestionIndex: 0,
    startedAt: new Date().toISOString(),
    messages: [
      {
        id: `${sessionId}-q0`,
        role: "assistant",
        content: firstQuestion,
        questionType: "self-introduction",
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

// ============================================================
// 2. 生成下一题
// ============================================================

export async function generateNextQuestion(params: {
  scenarioId: ScenarioId;
  currentQuestionIndex: number;
  messages: InterviewMessage[];
  jobContext?: JobContextParam;
  knowledgeHints?: JobTargetKnowledgeHint[];
  retrievedDocs?: RetrievedKnowledgeDoc[];
}): Promise<InterviewAnswerResponse> {
  const { scenarioId, currentQuestionIndex, messages, jobContext, knowledgeHints, retrievedDocs } = params;

  const nextIndex = currentQuestionIndex + 1;

  // 第 5 题答完 -> 主流程结束
  if (nextIndex >= MAIN_INTERVIEW_ROUNDS) {
    return {
      status: "completed",
      nextQuestion: undefined,
      statusHint: "主流程 5 轮已完成，可以生成复盘或进入压力追问。",
    };
  }

  // 多语言能力 v1:岗位定制场景走 role+language fallback
  const fallbackRole = isStructuredJobContext(jobContext)
    ? scenarioIdToRole(scenarioId, jobContext)
    : null;
  const fallbackLang = isStructuredJobContext(jobContext)
    ? (jobContext.primaryLanguage ?? null)
    : null;

  // LLM 不可用时走 mock 兜底
  if (!isLLMAvailable()) {
    return mockFallbackNextQuestion(
      scenarioId,
      currentQuestionIndex,
      fallbackRole,
      fallbackLang,
    );
  }

  try {
    const systemPrompt = buildInterviewerSystemPrompt(scenarioId, jobContext, knowledgeHints, retrievedDocs);
    const userPrompt = buildNextQuestionPrompt(scenarioId, currentQuestionIndex, jobContext);
    const conversationMessages = buildConversationMessages(systemPrompt, messages, userPrompt);
    const nextQuestion = await chatText(conversationMessages, { temperature: 0.7, timeoutMs: TIMEOUT.nextQuestion });

    const questionText = nextQuestion?.trim();
    if (questionText) {
      return {
        status: "followup-ready",
        nextQuestion: questionText,
        nextQuestionType: questionFlow[nextIndex],
        statusHint: `第 ${nextIndex + 1} / ${MAIN_INTERVIEW_ROUNDS} 题 · ${roundLabelMap[nextIndex]}，AI 已基于你的回答继续提问。`,
      };
    }

    // 模型返回空文本 -> fallback 到该轮兜底题，而不是提前结束
    return mockFallbackNextQuestion(
      scenarioId,
      currentQuestionIndex,
      fallbackRole,
      fallbackLang,
    );
  } catch (error) {
    console.warn("[ai/generateNextQuestion] LLM 失败,回退 mock:", error);
    return mockFallbackNextQuestion(
      scenarioId,
      currentQuestionIndex,
      fallbackRole,
      fallbackLang,
    );
  }
}

function mockFallbackNextQuestion(
  scenarioId: ScenarioId,
  currentQuestionIndex: number,
  role?: PracticeRole | null,
  language?: ProgrammingLanguage | null,
): InterviewAnswerResponse {
  const nextIndex = currentQuestionIndex + 1;

  // 第 5 题答完 -> 主流程结束
  if (nextIndex >= MAIN_INTERVIEW_ROUNDS) {
    return {
      status: "completed",
      nextQuestion: undefined,
      statusHint: "主流程 5 轮已完成，可以生成复盘或进入压力追问。",
    };
  }

  // 多语言能力 v1:有 role+language 就走 role+language fallback
  // 没有则回退到原 scenarioQuestions[scenarioId]
  const nextQuestion = role
    ? getMockFallbackQuestion(role, language ?? null, nextIndex as 0 | 1 | 2 | 3 | 4)
    : (scenarioQuestions[scenarioId]?.[nextIndex] ?? undefined);
  return {
    status: nextQuestion ? "followup-ready" : "completed",
    nextQuestion,
    nextQuestionType: questionFlow[nextIndex],
    statusHint: `第 ${nextIndex + 1} / ${MAIN_INTERVIEW_ROUNDS} 题 · ${roundLabelMap[nextIndex]}，当前为演示模式，题目来自题库。`,
  };
}

// ============================================================
// 3. 生成追问(压力面)
// ============================================================

export async function generatePressureFollowup(params: {
  sessionId: string;
  scenarioId: ScenarioId;
  answer: string;
  messages: InterviewMessage[];
  pressureContext?: JobTargetPressureContext;
  retrievedDocs?: RetrievedKnowledgeDoc[];
}): Promise<FollowupResponse> {
  const { sessionId, scenarioId, answer, messages, pressureContext, retrievedDocs } = params;

  if (!isLLMAvailable()) {
    return mockService.generateFollowup(sessionId, answer);
  }

  try {
    const systemPrompt = buildFollowupSystemPrompt(scenarioId, pressureContext, retrievedDocs);
    const userPrompt = buildFollowupUserPrompt(answer);
    const conversationMessages = buildConversationMessages(systemPrompt, messages, userPrompt);
    const result = await chatJson<{
      followup?: string;
      pressureLevel?: string;
      reason?: string;
    }>(conversationMessages, { temperature: 0.8, timeoutMs: TIMEOUT.followup });

    return {
      sessionId,
      followup: result.followup?.trim() || "你这段回答里提到方案,但缺少具体数据支撑,能补充一下当时的量级和结果吗?",
      pressureLevel: result.pressureLevel || "中高",
      previousAnswer: answer,
      statusHint: result.reason ? `追问原因:${result.reason}` : "这条追问会继续逼近你的真实项目细节。",
    };
  } catch (error) {
    console.warn("[ai/generatePressureFollowup] LLM 失败,回退 mock:", error);
    return mockService.generateFollowup(sessionId, answer);
  }
}

// ============================================================
// 4. 生成复盘报告
// ============================================================

export async function generateInterviewReview(params: {
  reviewId: string;
  scenarioId: ScenarioId;
  messages: InterviewMessage[];
  retrievedDocs?: RetrievedKnowledgeDoc[];
}): Promise<ReviewReport> {
  const { reviewId, scenarioId, messages, retrievedDocs } = params;

  if (!isLLMAvailable()) {
    return mockFallbackReview(reviewId, scenarioId);
  }

  try {
    const systemPrompt = buildReviewSystemPrompt(scenarioId, retrievedDocs);
    const userPrompt = buildReviewUserPrompt();
    const conversationMessages = buildConversationMessages(systemPrompt, messages, userPrompt);
    const result = await chatJson<{
      overallScore?: number;
      summary?: string;
      dimensionScores?: Array<{ label?: string; score?: number; insight?: string }>;
      weaknesses?: string[];
      suggestedAnswers?: Array<{ question?: string; answer?: string }>;
      nextFocus?: string[];
      highlights?: string[];
    }>(conversationMessages, { temperature: 0.6, timeoutMs: TIMEOUT.review });

    return {
      id: reviewId,
      overallScore: clampScore(result.overallScore ?? 75),
      scenarioName: scenarioNameMap[scenarioId],
      summary: result.summary?.trim() || "本轮面试已完成,整体表现有亮点也有可提升空间。",
      dimensionScores: normalizeDimensionScores(result.dimensionScores),
      weaknesses: normalizeStringArray(result.weaknesses, ["项目量化", "回答结构"]),
      suggestedAnswers: normalizeSuggestedAnswers(result.suggestedAnswers),
      nextFocus: normalizeStringArray(result.nextFocus, ["补量化指标", "复习核心基础"]),
      issues: [],
    };
  } catch (error) {
    console.warn("[ai/generateInterviewReview] LLM 失败,回退 mock:", error);
    return mockFallbackReview(reviewId, scenarioId);
  }
}

function mockFallbackReview(reviewId: string, scenarioId: ScenarioId): ReviewReport {
  return {
    id: reviewId,
    overallScore: 78,
    scenarioName: scenarioNameMap[scenarioId],
    summary: "当前为演示模式复盘。整体表达可以更量化,项目细节需要更扎实。",
    dimensionScores: [
      { label: "知识准确性", score: 80, insight: "基础点覆盖对,但个别表述偏抽象。" },
      { label: "表达清晰度", score: 76, insight: "结构逐渐清楚,但句子仍有点长。" },
      { label: "项目深度", score: 72, insight: "知道做了什么,但缺少为什么这样做。" },
      { label: "逻辑结构", score: 82, insight: "回答顺序合理,结论可以更前置。" },
      { label: "追问表现", score: 75, insight: "能接住问题,但细节支撑还不够强。" },
    ],
    weaknesses: ["项目量化", "技术选型理由", "追问时的案例细节"],
    suggestedAnswers: [
      {
        question: "你的项目里为什么选择这个方案?",
        answer: "先讲业务背景,再讲约束,最后说为什么选当前方案以及收益数据。",
      },
    ],
    nextFocus: ["把项目补出可量化指标", "准备 3 个技术取舍案例", "复习核心基础"],
    issues: [],
  };
}

// ============================================================
// 5. JD 解析
// ============================================================

export async function parseJobTarget(input: string): Promise<JobTargetParseResult> {
  if (!isLLMAvailable()) {
    return mockService.parseJobTarget(input);
  }

  try {
    const systemPrompt = buildJobTargetSystemPrompt();
    const userPrompt = buildJobTargetUserPrompt(input);
    const result = await chatJson<{
      company?: string;
      roleTitle?: string;
      direction?: string;
      keywords?: string[];
      technicalKeywords?: string[];
      engineeringKeywords?: string[];
      focusAreas?: string[];
      difficultyLevel?: string;
      interviewStyle?: string;
      weakPoints?: Array<{ title?: string; detail?: string }>;
      suggestedScenarios?: string[];
      practiceTopics?: string[];
    }>(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      { temperature: 0.3, timeoutMs: TIMEOUT.jobTargetParse },
    );

    const normalized = normalizeParseResult(
      {
        company: result.company?.trim() || "未提及",
        roleTitle: result.roleTitle?.trim() || "技术实习生",
        direction: result.direction?.trim() || "",
        keywords: normalizeStringArray(result.keywords, ["编程基础"]),
        technicalKeywords: result.technicalKeywords,
        engineeringKeywords: result.engineeringKeywords,
        focusAreas: normalizeStringArray(result.focusAreas, ["项目表达", "基础知识"]),
        difficultyLevel: result.difficultyLevel?.trim() || "",
        interviewStyle: result.interviewStyle?.trim() || "",
        weakPoints: Array.isArray(result.weakPoints)
          ? result.weakPoints
              .filter((wp) => wp && typeof wp === "object")
              .map((wp) => ({
                title: typeof wp.title === "string" ? wp.title.trim() : "",
                detail: typeof wp.detail === "string" ? wp.detail.trim() : "",
              }))
          : undefined,
        suggestedScenarios: normalizeScenarios(result.suggestedScenarios),
        practiceTopics: normalizeStringArray(result.practiceTopics, ["基础题练习"]),
      },
      { generatedFrom: "jd-text" },
    );
    return normalized;
  } catch (error) {
    console.warn("[ai/parseJobTarget] LLM 失败,回退 mock:", error);
    return mockService.parseJobTarget(input);
  }
}

// ============================================================
// 字段清洗工具
// ============================================================

function clampScore(score: number): number {
  if (typeof score !== "number" || isNaN(score)) return 75;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function normalizeStringArray(arr: unknown, fallback: string[]): string[] {
  if (!Array.isArray(arr)) return fallback;
  const filtered = arr.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  return filtered.length > 0 ? filtered : fallback;
}

function normalizeDimensionScores(
  scores: Array<{ label?: string; score?: number; insight?: string }> | undefined,
) {
  const defaultDimensions = [
    { label: "知识准确性", score: 75, insight: "评分数据缺失,使用默认值。" },
    { label: "表达清晰度", score: 75, insight: "评分数据缺失,使用默认值。" },
    { label: "项目深度", score: 75, insight: "评分数据缺失,使用默认值。" },
    { label: "逻辑结构", score: 75, insight: "评分数据缺失,使用默认值。" },
    { label: "追问表现", score: 75, insight: "评分数据缺失,使用默认值。" },
  ];
  if (!Array.isArray(scores) || scores.length === 0) return defaultDimensions;
  return scores.slice(0, 5).map((item, index) => ({
    label: item.label?.trim() || defaultDimensions[index]?.label || `维度${index + 1}`,
    score: clampScore(item.score ?? 75),
    insight: item.insight?.trim() || "暂无点评",
  }));
}

function normalizeSuggestedAnswers(
  answers: Array<{ question?: string; answer?: string }> | undefined,
) {
  if (!Array.isArray(answers)) return [];
  return answers
    .filter((item) => item && (item.question || item.answer))
    .map((item) => ({
      question: item.question?.trim() || "面试问题",
      answer: item.answer?.trim() || "",
    }));
}

function normalizeScenarios(scenarios: unknown): ScenarioId[] {
  const validIds: ScenarioId[] = [
    "backend-intern",
    "frontend-intern",
    "test-development",
    "ai-application",
    "resume-simulation",
    "general-interview",
  ];
  if (!Array.isArray(scenarios)) return ["general-interview"];
  const filtered = scenarios.filter((s): s is ScenarioId =>
    typeof s === "string" && validIds.includes(s as ScenarioId),
  );
  return filtered.length > 0 ? filtered : ["general-interview"];
}
