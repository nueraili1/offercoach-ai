/**
 * 岗位训练生成器
 *
 * 把岗位解析结果转成结构化训练产物:
 * - 训练计划(热身/模拟/压力)
 * - 岗位专项题单(8-12 道,带 whyThisWillBeAsked / expectedAnswerPoints)
 * - 模拟面试上下文(传给 AI 让首题/后续题吃到岗位信息)
 * - 压力追问上下文(按方向定制追问重点)
 *
 * 设计原则:
 * - 纯函数,不调 LLM,基于规则生成结构化数据
 * - 后续可叠加 LLM 增强,但结构不变
 */

import { buildJobSnapshot } from "./battle-plan";
import type {
  JobTargetInterviewContext,
  JobTargetParseResult,
  JobTargetPressureContext,
  JobTargetQuestion,
  JobTargetQuestionDifficulty,
  JobTargetQuestionPack,
  JobTargetQuestionType,
  JobTargetTrainingPlan,
  ProgrammingLanguage,
  RetrievedKnowledgeDoc,
  ScenarioId,
} from "@/types";

const directionByScenario: Record<ScenarioId, string> = {
  "backend-intern": "后端",
  "frontend-intern": "前端",
  "test-development": "测开",
  "ai-application": "AI 应用",
  "resume-simulation": "综合",
  "general-interview": "综合",
};

// ============================================================
// 训练计划
// ============================================================

export function buildTrainingPlan(parsed: JobTargetParseResult, packId: string): JobTargetTrainingPlan {
  return {
    warmupPlan: {
      title: "先练岗位专项题",
      duration: "约 15 分钟",
      description: "先练这个岗位最常问的 8-12 题,按答题卡学一遍再进模拟。",
      href: `/practice/job-pack/${packId}`,
    },
    mockInterviewPlan: {
      title: "开始岗位模拟面试",
      duration: "约 25 分钟",
      description: "走一轮完整岗位面试,首题结合岗位方向,后续题围绕 focusAreas 走。",
      href: "/interview/session/job-target",
    },
    pressureInterviewPlan: {
      title: "进入压力追问",
      duration: "约 10 分钟",
      description: "只练项目深挖和高压追问,按岗位方向定制追问重点。",
      href: "/interview/followup/pressure",
    },
  };
}

// ============================================================
// 岗位专项题单
// ============================================================

interface QuestionTemplate {
  type: JobTargetQuestionType;
  difficulty: JobTargetQuestionDifficulty;
  questionTemplate: string;
  whyTemplate: string;
  answerPoints: string[];
}

const templatesByType: Record<JobTargetQuestionType, QuestionTemplate[]> = {
  基础: [
    {
      type: "基础",
      difficulty: "高频",
      questionTemplate: "讲一下 {topic} 的核心原理,为什么需要它?",
      whyTemplate: "这是 {topic} 的基础题,面试官用来确认你是不是真的懂,而不是只会背概念。",
      answerPoints: ["业务背景", "核心原理", "为什么需要", "典型应用场景"],
    },
    {
      type: "基础",
      difficulty: "高频",
      questionTemplate: "{topic} 里最容易混淆的概念是什么?讲清区别。",
      whyTemplate: "区分概念是基础题的常见考法,这个岗位会围绕 {topic} 出这类题。",
      answerPoints: ["两个概念的定义", "关键区别", "各自适用场景"],
    },
  ],
  项目: [
    {
      type: "项目",
      difficulty: "进阶",
      questionTemplate: "你项目里 {topic} 是怎么落地的?结果指标是多少?",
      whyTemplate: "这个岗位重点考察项目深度,面试官想看你 {topic} 的真实落地,不是功能介绍。",
      answerPoints: ["项目背景和你的角色", "技术方案和关键取舍", "量化结果数据", "遇到的问题和解决"],
    },
    {
      type: "项目",
      difficulty: "进阶",
      questionTemplate: "讲一个你做过 {topic} 最有代表性的例子,为什么这么做?",
      whyTemplate: "面试官用这题判断你 {topic} 的真实深度,区分做过和没做过。",
      answerPoints: ["业务背景", "方案选型理由", "关键实现细节", "结果和复盘"],
    },
  ],
  追问: [
    {
      type: "追问",
      difficulty: "进阶",
      questionTemplate: "如果 {topic} 线上突然出问题,你会按什么顺序排查?",
      whyTemplate: "追问题用来逼出线上经验,这个岗位会围绕 {topic} 深挖排查链路。",
      answerPoints: ["先看哪个监控指标", "分层排查顺序", "真实排查过的例子", "如何区分是哪一层的问题"],
    },
    {
      type: "追问",
      difficulty: "进阶",
      questionTemplate: "为什么选 {topic} 这个方案,而不是其他做法?",
      whyTemplate: "技术选型理由是追问高频,这个岗位会围绕 {topic} 逼出取舍。",
      answerPoints: ["业务约束", "候选方案对比", "选当前方案的理由", "代价和收益"],
    },
  ],
  场景: [
    {
      type: "场景",
      difficulty: "高频",
      questionTemplate: "如果让你设计一个 {topic} 的方案,你会怎么做?",
      whyTemplate: "场景题考察综合能力,这个岗位会围绕 {topic} 看你的设计思路。",
      answerPoints: ["需求拆解", "核心方案", "关键取舍", "容量和稳定性考虑"],
    },
  ],
  压力: [
    {
      type: "压力",
      difficulty: "进阶",
      questionTemplate: "你刚才说的 {topic},如果数据量翻 10 倍会怎样?",
      whyTemplate: "压力题用来逼出边界思考,这个岗位会围绕 {topic} 看你的工程化能力。",
      answerPoints: ["瓶颈点在哪", "如何扩展", "需要改哪些设计", "代价是什么"],
    },
  ],
};

const questionTypePlan: JobTargetQuestionType[] = [
  "基础",
  "项目",
  "基础",
  "追问",
  "项目",
  "场景",
  "基础",
  "追问",
  "项目",
  "压力",
];

interface LanguageBiasProfile {
  language: ProgrammingLanguage;
  direction: string;
  label: string;
  stackHint: string;
  topicPool: string[];
  answerPointExtras: Partial<Record<JobTargetQuestionType, string[]>>;
}

const languageBiasProfiles: Record<string, LanguageBiasProfile> = {
  "后端:java": {
    language: "java",
    direction: "后端",
    label: "Java 后端",
    stackHint: "Spring Boot / Spring / MyBatis / JVM / JUC / Redis / MySQL",
    topicPool: [
      "Spring Boot 接口分层与事务边界",
      "JVM 内存模型与 GC 调优",
      "MyBatis / SQL 慢查询排查",
      "线程池 / CompletableFuture 并发编排",
      "Redis + Spring 缓存一致性",
    ],
    answerPointExtras: {
      基础: ["最好落到 Spring Boot / JVM / MyBatis 等真实技术栈"],
      项目: ["说清 Spring Boot、MyBatis、Redis 在项目里的分工和取舍"],
      追问: ["按日志、JVM、SQL、线程池的顺序讲排查链路"],
      场景: ["考虑事务、缓存、连接池、线程池这些工程边界"],
      压力: ["说明流量放大后的线程池、连接池、降级与限流策略"],
    },
  },
  "后端:python": {
    language: "python",
    direction: "后端",
    label: "Python 后端",
    stackHint: "FastAPI / Django / Flask / asyncio / Celery / SQLAlchemy / Redis",
    topicPool: [
      "FastAPI / Django 接口设计与依赖管理",
      "asyncio、GIL 与多进程 / 多线程取舍",
      "Celery 异步任务与重试策略",
      "SQLAlchemy / MySQL 数据层设计",
      "Redis 缓存与 Python 服务的一致性",
    ],
    answerPointExtras: {
      基础: ["最好落到 FastAPI / asyncio / Celery 等真实栈"],
      项目: ["说清 Web 层、异步任务层、数据层的分工"],
      追问: ["按日志、任务队列、数据库、Redis 的顺序排查"],
      场景: ["考虑 asyncio / Celery / cache / DB 在同一服务里的协同"],
      压力: ["说明 GIL、多进程、任务切分和降级方案"],
    },
  },
  "后端:go": {
    language: "go",
    direction: "后端",
    label: "Go 后端",
    stackHint: "Gin / Gorm / goroutine / channel / context / sync / Redis / MySQL",
    topicPool: [
      "Gin / Gorm 服务分层与接口边界",
      "goroutine / channel / context 并发编排",
      "Go 服务的 panic / recover 与错误处理",
      "Redis / MySQL 在 Go 服务中的一致性和性能",
      "基于 sync / pool / context 的高并发稳定性",
    ],
    answerPointExtras: {
      基础: ["最好落到 goroutine / channel / context / Gin / Gorm 等真实栈"],
      项目: ["说清 Gin、Gorm、Redis、MySQL 在服务里的协作方式"],
      追问: ["按日志、context、profiler、Redis / DB 的顺序讲排查"],
      场景: ["考虑 goroutine 泄漏、channel 阻塞、context 取消"],
      压力: ["说明并发扩展、P99 延迟、context 降级等工程细节"],
    },
  },
  "前端:typescript": {
    language: "typescript",
    direction: "前端",
    label: "TypeScript 前端",
    stackHint: "TypeScript 类型系统 / React + TS / Next.js / schema 校验 / 工程化",
    topicPool: [
      "TypeScript 类型设计与泛型取舍",
      "React + TS props / hooks / 类型边界",
      "API schema 校验与前后端类型对齐",
      "Next.js / 构建制品与 TS 工程化",
      "TypeScript 模块分层与重构边界",
    ],
    answerPointExtras: {
      基础: ["最好落到 TS 类型系统、React + TS 等真实栈"],
      项目: ["说清类型定义、props / hooks、schema 校验是怎么协同的"],
      追问: ["按类型错误、渲染异常、API 合约偏差的顺序排查"],
      场景: ["考虑类型安全、渲染性能、构建体验和兼容性"],
      压力: ["说明类型复杂度、构建开销、边界降级策略"],
    },
  },
  "AI 应用:python": {
    language: "python",
    direction: "AI 应用",
    label: "Python AI 应用",
    stackHint: "Python / FastAPI / LangChain / embeddings / Celery / eval pipeline / vector DB",
    topicPool: [
      "FastAPI 承载 LLM / RAG 服务",
      "embedding pipeline 与数据切分策略",
      "Celery / 异步任务队列与打分流水",
      "RAG 评测 pipeline 与回归标准",
      "Prompt / tool calling / retrieval 的工程化落地",
    ],
    answerPointExtras: {
      基础: ["最好落到 Python LLM 应用的 FastAPI / embeddings / eval 等真实栈"],
      项目: ["说清检索层、模型层、评测层、任务层的分工"],
      追问: ["按召回日志、模型输出、评测指标、任务队列顺序排查"],
      场景: ["考虑成本、延迟、回答稳定性、降级方案"],
      压力: ["说明向量检索扩容、模型降级、评测回归和成本控制"],
    },
  },
};

function resolveLanguageBiasProfile(
  parsed: JobTargetParseResult,
  direction: string,
): LanguageBiasProfile | null {
  const language = parsed.primaryLanguage;
  if (!language || language === "generic") {
    return null;
  }
  return languageBiasProfiles[`${direction}:${language}`] ?? null;
}

function resolveLanguageBiasedTopic(
  index: number,
  pool: string[],
  profile: LanguageBiasProfile | null,
): string {
  const baseTopic = pool[index % pool.length] ?? "岗位核心能力";
  if (!profile || profile.topicPool.length === 0) {
    return baseTopic;
  }
  const profileTopic = profile.topicPool[index % profile.topicPool.length];
  return index % 2 === 0 ? profileTopic : baseTopic;
}

function buildLanguageBiasedQuestion(
  baseQuestion: string,
  type: JobTargetQuestionType,
  profile: LanguageBiasProfile | null,
): string {
  if (!profile) {
    return baseQuestion;
  }
  const prefixByType: Record<JobTargetQuestionType, string> = {
    基础: `站在 ${profile.label} 岗位视角，`,
    项目: `请按 ${profile.label} 的真实项目经验来回答：`,
    追问: `假设这是 ${profile.label} 的真实线上场景，`,
    场景: `请按 ${profile.label} 的常用技术栈来设计：`,
    压力: `如果这是 ${profile.label} 的线上压力场景，`,
  };
  return `${prefixByType[type]}${baseQuestion}`;
}

function buildLanguageBiasedWhy(
  baseWhy: string,
  profile: LanguageBiasProfile | null,
): string {
  if (!profile) {
    return baseWhy;
  }
  return `${baseWhy} 这轮请优先按 ${profile.label} 常用栈（${profile.stackHint}）来展开，不要只给通用答案。`;
}

function buildLanguageBiasedAnswerPoints(
  basePoints: string[],
  type: JobTargetQuestionType,
  profile: LanguageBiasProfile | null,
): string[] {
  const extraPoints = profile?.answerPointExtras[type] ?? [];
  return Array.from(new Set([...extraPoints, ...basePoints]));
}

function buildLanguageBiasedTags(
  baseTags: string[],
  profile: LanguageBiasProfile | null,
): string[] {
  if (!profile) {
    return baseTags.slice(0, MAX_TAGS_PER_QUESTION);
  }
  return Array.from(new Set([profile.label, profile.language, ...baseTags])).slice(
    0,
    MAX_TAGS_PER_QUESTION,
  );
}

const OPENING_TOPIC_PROJECT_HINTS = [
  "项目",
  "落地",
  "模块",
  "业务",
  "场景",
  "方案",
  "接口",
  "服务",
  "实战",
  "负责",
  "设计",
  "排查",
  "优化",
  "监控",
  "链路",
  "部署",
  "架构",
  "工程",
];

const OPENING_TOPIC_FOUNDATION_HINTS = [
  "JVM",
  "GC",
  "事务",
  "锁",
  "线程",
  "操作系统",
  "网络",
  "TCP",
  "HTTP",
  "索引",
  "编译原理",
  "内存模型",
  "数据结构",
  "算法",
  "死锁",
  "进程",
];

function scoreOpeningTopic(topic: string): number {
  let score = 0;

  for (const hint of OPENING_TOPIC_PROJECT_HINTS) {
    if (topic.includes(hint)) {
      score += 3;
    }
  }

  for (const hint of OPENING_TOPIC_FOUNDATION_HINTS) {
    if (topic.includes(hint)) {
      score -= 3;
    }
  }

  if (topic.includes("如何") || topic.includes("怎么")) {
    score += 1;
  }

  return score;
}

function buildPreferredOpeningTopics(parsed: JobTargetParseResult): string[] {
  const pool = Array.from(
    new Set([...parsed.practiceTopics, ...parsed.focusAreas].map((item) => item.trim()).filter(Boolean)),
  );

  return pool
    .map((topic, index) => ({ topic, index, score: scoreOpeningTopic(topic) }))
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.index - b.index;
    })
    .slice(0, 3)
    .map((item) => item.topic);
}

export interface GenerateQuestionPackOptions {
  /** RAG v1:从知识库检索到的文档,每道题会循环对应一条文档,
   *  把 keyPoints 注入 expectedAnswerPoints、commonPitfalls 注入 whyThisWillBeAsked、
   *  topic 注入 focusArea、tags 合并到题目 tags。 */
  retrievedDocs?: RetrievedKnowledgeDoc[];
}

/** 每道题最多注入检索文档 keyPoints 的条数,避免 prompt 过长 */
const MAX_INJECTED_KEY_POINTS = 3;
/** 每道题 whyThisWillBeAsked 最多带 commonPitfalls 的条数 */
const MAX_INJECTED_PITFALLS = 2;
/** 题目 tags 合并检索文档 tags 后的最大条数 */
const MAX_TAGS_PER_QUESTION = 5;

export function generateJobTargetQuestionPack(
  parsed: JobTargetParseResult,
  packId: string,
  options?: GenerateQuestionPackOptions,
): JobTargetQuestionPack {
  const snapshot = buildJobSnapshot(parsed);
  const retrievedDocs = options?.retrievedDocs ?? [];
  const topics = parsed.practiceTopics.length > 0 ? parsed.practiceTopics : parsed.focusAreas;
  const pool = topics.length > 0 ? topics : ["岗位核心能力"];

  const languageProfile = resolveLanguageBiasProfile(parsed, snapshot.direction);

  const questions: JobTargetQuestion[] = questionTypePlan.map((type, index) => {
    const fallbackTopic = resolveLanguageBiasedTopic(index, pool, languageProfile);
    const matchedDoc = retrievedDocs.length > 0
      ? retrievedDocs[index % retrievedDocs.length]
      : null;

    // 题干 topic:优先用检索文档的 topic(更聚焦),否则用原 pool
    const topic = matchedDoc?.topic || matchedDoc?.title || fallbackTopic;

    const templates = templatesByType[type];
    const template = templates[index % templates.length];

    // expectedAnswerPoints:模板基础点 + 检索文档 keyPoints(前 3 条)
    const baseAnswerPoints = buildLanguageBiasedAnswerPoints(
      template.answerPoints,
      type,
      languageProfile,
    );
    const enrichedAnswerPoints = matchedDoc && matchedDoc.keyPoints.length > 0
      ? [
          ...baseAnswerPoints,
          ...matchedDoc.keyPoints.slice(0, MAX_INJECTED_KEY_POINTS),
        ]
      : baseAnswerPoints;

    // whyThisWillBeAsked:模板 why + 检索文档 commonPitfalls 提示
    const baseWhy = buildLanguageBiasedWhy(
      template.whyTemplate.replace("{topic}", topic),
      languageProfile,
    );
    const enrichedWhy = matchedDoc && matchedDoc.commonPitfalls.length > 0
      ? `${baseWhy} 常见易错点:${matchedDoc.commonPitfalls.slice(0, MAX_INJECTED_PITFALLS).join("; ")}。`
      : baseWhy;

    // tags:题目类型 + topic + 检索文档 tags(去重,限制条数)
    const baseTags = [topic, type];
    const mergedTags = matchedDoc && matchedDoc.tags.length > 0
      ? Array.from(new Set([...baseTags, ...matchedDoc.tags]))
      : baseTags;
    const finalTags = buildLanguageBiasedTags(mergedTags, languageProfile);

    return {
      id: `${packId}-q${index + 1}`,
      question: buildLanguageBiasedQuestion(
        template.questionTemplate.replace("{topic}", topic),
        type,
        languageProfile,
      ),
      type: template.type,
      focusArea: topic,
      whyThisWillBeAsked: enrichedWhy,
      expectedAnswerPoints: enrichedAnswerPoints,
      difficulty: template.difficulty,
      tags: finalTags,
    };
  });

  return {
    id: packId,
    company: snapshot.company,
    roleTitle: snapshot.roleTitle,
    direction: snapshot.direction,
    questions,
    createdAt: new Date().toISOString(),
  };
}

// ============================================================
// 模拟面试上下文
// ============================================================

export function buildInterviewContext(
  parsed: JobTargetParseResult,
  options?: { seedQuestionId?: string; seedQuestionText?: string },
): JobTargetInterviewContext {
  const snapshot = buildJobSnapshot(parsed);
  const scenarioId =
    parsed.suggestedScenarios && parsed.suggestedScenarios.length > 0
      ? parsed.suggestedScenarios[0]
      : "general-interview";

  const preferredOpeningTopics = buildPreferredOpeningTopics(parsed);

  const expectedDepth = resolveExpectedDepth(parsed);

  const focusAreasText = parsed.focusAreas.length > 0 ? parsed.focusAreas.join("、") : "岗位核心能力";
  const topicsText = preferredOpeningTopics.join("、");

  const contextSummary = [
    `本轮面试围绕岗位:${parsed.roleTitle}(${parsed.company ?? "未提及"}),方向 ${snapshot.direction}。`,
    `重点考察方向:${focusAreasText}。`,
    `优先开场话题:${topicsText}。`,
    parsed.interviewStyle ? `面试风格:${parsed.interviewStyle}。` : "",
    parsed.difficultyLevel ? `难度定位:${parsed.difficultyLevel}。` : "",
    parsed.primaryLanguage
      ? `主语言:${parsed.primaryLanguage}(${parsed.languageSource === "manual" ? "用户指定" : "JD 推断"})。`
      : "主语言:未指定,按通用方向出题。",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    scenarioId,
    roleTitle: parsed.roleTitle,
    company: parsed.company,
    direction: snapshot.direction,
    focusAreas: parsed.focusAreas,
    preferredOpeningTopics,
    expectedDepth,
    contextSummary,
    seedQuestionId: options?.seedQuestionId,
    seedQuestionText: options?.seedQuestionText,
    primaryLanguage: parsed.primaryLanguage ?? null,
    matchedLanguages: parsed.matchedLanguages ?? [],
  };
}

function resolveExpectedDepth(parsed: JobTargetParseResult): string {
  if (parsed.interviewStyle?.includes("项目")) return "项目落地深度,要讲清取舍和量化";
  if (parsed.interviewStyle?.includes("基础") || parsed.interviewStyle?.includes("原理")) {
    return "基础原理深度,要讲清底层实现";
  }
  if (parsed.interviewStyle?.includes("系统设计")) return "系统设计深度,要讲清方案和容量";
  if (parsed.interviewStyle?.includes("工程")) return "工程落地深度,要讲清线上排查";
  return "项目落地深度,要讲清取舍和量化";
}

// ============================================================
// 压力追问上下文
// ============================================================

interface PressureProfile {
  pressureTargets: string[];
  followupDirections: string[];
  escalationStyle: string;
}

const pressureProfileByDirection: Record<string, PressureProfile> = {
  后端: {
    pressureTargets: ["项目深度", "技术取舍", "指标与结果", "故障排查", "工程化细节"],
    followupDirections: ["缓存方案与一致性", "数据库优化与慢查询", "高并发下的稳定性", "线上排查链路"],
    escalationStyle: "先肯定再追问,逐步逼出量化指标和排查细节",
  },
  前端: {
    pressureTargets: ["项目深度", "性能数据", "工程化取舍", "兼容性方案"],
    followupDirections: ["渲染优化与重渲染排查", "性能指标与首屏", "工程化构建与构建产物", "跨端兼容方案"],
    escalationStyle: "直接逼细节,重点追性能数据和优化路径",
  },
  "AI 应用": {
    pressureTargets: ["项目深度", "技术取舍", "评测指标", "落地难点"],
    followupDirections: ["RAG 召回与评测", "Agent 工具调用设计", "Prompt 工程与稳定性", "线上效果与降级"],
    escalationStyle: "先问方案再追评测,逼出真实落地数据",
  },
  测开: {
    pressureTargets: ["测试设计", "自动化方案", "质量保障", "工程化"],
    followupDirections: ["测试用例设计思路", "自动化框架选型", "质量门禁与回归", "CI 集成"],
    escalationStyle: "围绕测试覆盖率和质量保障逐步深挖",
  },
};

const genericPressureProfile: PressureProfile = {
  pressureTargets: ["项目深度", "技术取舍", "指标与结果", "故障排查"],
  followupDirections: ["项目量化指标", "技术选型理由", "线上排查链路", "工程化能力"],
  escalationStyle: "先肯定再追问,逐步逼出细节和数据",
};

export function buildPressureContext(parsed: JobTargetParseResult): JobTargetPressureContext {
  const snapshot = buildJobSnapshot(parsed);
  const profile = pressureProfileByDirection[snapshot.direction] ?? genericPressureProfile;

  // likelyWeaknesses 优先用 LLM 返回的 weakPoints
  const likelyWeaknesses =
    Array.isArray(parsed.weakPoints) && parsed.weakPoints.length > 0
      ? parsed.weakPoints.map((wp) => wp.title)
      : parsed.focusAreas.length > 0
        ? parsed.focusAreas.slice(0, 3)
        : ["项目量化", "技术选型理由"];

  return {
    pressureTargets: profile.pressureTargets,
    likelyWeaknesses,
    followupDirections: profile.followupDirections,
    escalationStyle: profile.escalationStyle,
    primaryLanguage: parsed.primaryLanguage ?? null,
    matchedLanguages: parsed.matchedLanguages ?? [],
  };
}
