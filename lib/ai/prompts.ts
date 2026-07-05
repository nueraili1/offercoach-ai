/**
 * 面试场景 prompt 模板
 *
 * 针对计算机专业学生实习面试设计,覆盖 6 个场景。
 * 所有 prompt 要求 JSON 输出,减少解析不稳定。
 *
 * 岗位定制链路:
 * - buildInterviewerSystemPrompt / buildFirstQuestionPrompt / buildNextQuestionPrompt
 *   支持 JobTargetInterviewContext 结构化对象,真正消费 roleTitle / focusAreas / preferredOpeningTopics / seedQuestionText
 * - buildFollowupSystemPrompt 支持 JobTargetPressureContext,消费 pressureTargets / followupDirections / escalationStyle
 * - 所有 prompt 支持 knowledgeHints(为 RAG 预埋),下一轮接真实检索时只需替换 hints 内容
 */

import type {
  JobTargetInterviewContext,
  JobTargetKnowledgeHint,
  JobTargetPressureContext,
  ProgrammingLanguage,
  RetrievedKnowledgeDoc,
  ScenarioId,
} from "@/types";

export const scenarioRoleMap: Record<ScenarioId, string> = {
  "backend-intern": "后端开发实习面试官",
  "frontend-intern": "前端开发实习面试官",
  "test-development": "测试开发实习面试官",
  "ai-application": "大模型应用实习面试官",
  "resume-simulation": "围绕简历深挖的面试官",
  "general-interview": "综合技术面试官",
};

export const scenarioFocusMap: Record<ScenarioId, string> = {
  "backend-intern": "项目拷打、数据库、缓存与并发、线上排障。重点考察 Redis、MySQL、微服务。",
  "frontend-intern": "浏览器原理、React/框架、性能优化、工程化。重点考察渲染机制和排查思路。",
  "test-development": "测试设计、自动化、质量保障思路。重点考察测试思维和问题定位。",
  "ai-application": "RAG、Agent、Prompt Engineering、工程落地。重点考察工程化理解,不只是调 prompt。",
  "resume-simulation": "围绕简历项目连续深挖。重点考察方案取舍、效果量化、真实细节。",
  "general-interview": "混合项目、基础题和场景题。重点考察综合表达和基础扎实度。",
};

/** jobContext 兼容三种形态:无 / 字符串(旧调用) / 结构化对象(本轮升级) */
type JobContextParam = JobTargetInterviewContext | string | undefined;

function isStructuredJobContext(ctx: JobContextParam): ctx is JobTargetInterviewContext {
  return typeof ctx === "object" && ctx !== null && typeof ctx.roleTitle === "string";
}

/** 主语言 -> 生态关键词提示,让 LLM 知道该围绕哪些技术栈提问 */
const LANGUAGE_ECOSYSTEM: Record<ProgrammingLanguage, string> = {
  java: "Spring Boot / Spring / MyBatis / JVM / GC / JUC / Maven / Gradle",
  python: "FastAPI / Django / Flask / asyncio / GIL / Celery / pandas / pytest",
  go: "goroutine / channel / context / Gin / Gorm / Go modules / 并发原语",
  typescript: "TypeScript 类型系统 / React + TS / 泛型 / 类型收窄 / Next.js",
  javascript: "React / Vue / Node.js / Express / 事件循环 / ES Module / 浏览器 API",
  cpp: "STL / 内存管理 / RAII / CMake / 指针 / 模板 / 移动语义",
  generic: "通用计算机基础",
};

/** 主语言 -> prompt 约束文案 */
function formatLanguageConstraint(lang: ProgrammingLanguage | null | undefined): string {
  if (!lang) return "";
  const ecosystem = LANGUAGE_ECOSYSTEM[lang];
  if (!ecosystem) return "";
  return `主语言约束:候选人目标主语言是 ${lang},请优先围绕 ${ecosystem} 等生态和项目实践提问。
- 项目追问、框架、并发、工程化、排障题要尽量贴合 ${lang} 生态
- 通用原理题(数据结构、网络、操作系统)可跨语言
- 不要默认偏 Java/Spring,如果主语言不是 Java,不要问 Spring Boot 相关问题
- 如果主语言是 ${lang} 但候选人项目用其他语言,可以追问为什么选 ${lang},但不要强逼换成其他语言`;
}

/** 把结构化 JobTargetInterviewContext 转成 prompt 可读的文本段 */
function formatJobContextSection(ctx: JobTargetInterviewContext): string {
  const lines: string[] = [
    `岗位:${ctx.roleTitle}${ctx.company ? ` · ${ctx.company}` : ""}`,
    `方向:${ctx.direction || "综合"}`,
  ];
  if (ctx.focusAreas.length > 0) {
    lines.push(`重点考察方向:${ctx.focusAreas.join("、")}`);
  }
  if (ctx.preferredOpeningTopics.length > 0) {
    lines.push(`优先开场话题:${ctx.preferredOpeningTopics.join("、")}`);
  }
  if (ctx.expectedDepth) {
    lines.push(`期望深度:${ctx.expectedDepth}`);
  }
  if (ctx.primaryLanguage) {
    lines.push(`主语言:${ctx.primaryLanguage}`);
  }
  if (ctx.contextSummary) {
    lines.push("");
    lines.push(ctx.contextSummary);
  }
  if (ctx.seedQuestionText) {
    lines.push("");
    lines.push(`用户从这道岗位专项题进入模拟,首题要围绕这道题继续追问:`);
    lines.push(ctx.seedQuestionText);
  }
  return lines.join("\n");
}

/** 把 knowledgeHints 转成 prompt 可读的"知识准备清单"段 */
function formatKnowledgeHintsSection(hints: JobTargetKnowledgeHint[]): string {
  if (!hints || hints.length === 0) return "";
  const lines = hints.map((hint, index) => {
    const tags = hint.tags.length > 0 ? ` [${hint.tags.join(", ")}]` : "";
    const topicLine = hint.topic ? `\n   主题:${hint.topic}` : "";
    return `${index + 1}. ${hint.title}${tags}${topicLine}\n   ${hint.whyRelevant}`;
  });
  return lines.join("\n");
}

// ============================================================
// RAG v1:把 retrievedDocs 转成 prompt 可读的"岗位候选知识点"段
// 每条文档注入:title / topic / keyPoints(前 3 条) / commonPitfalls(前 2 条)
// ============================================================

const MAX_KEY_POINTS_PER_DOC = 3;
const MAX_PITFALLS_PER_DOC = 2;

/** 模拟面试 system prompt 用的检索文档段:覆盖 keyPoints + commonPitfalls,
 *  让面试官问题更聚焦岗位重点,而非泛泛发问 */
function formatRetrievedDocsForInterviewer(docs: RetrievedKnowledgeDoc[]): string {
  if (!docs || docs.length === 0) return "";
  const lines = docs.map((doc, index) => {
    const head = `${index + 1}. ${doc.title} [${doc.tags.join(", ")}]`;
    const topic = `   主题:${doc.topic}`;
    const keyPoints = doc.keyPoints.slice(0, MAX_KEY_POINTS_PER_DOC);
    const pitfalls = doc.commonPitfalls.slice(0, MAX_PITFALLS_PER_DOC);
    const kpLine = keyPoints.length > 0
      ? `   应覆盖知识点:\n${keyPoints.map((k) => `     - ${k}`).join("\n")}`
      : "";
    const pitfallLine = pitfalls.length > 0
      ? `   候选人常见易错点(可针对性追问):\n${pitfalls.map((p) => `     - ${p}`).join("\n")}`
      : "";
    return [head, topic, kpLine, pitfallLine].filter(Boolean).join("\n");
  });
  return lines.join("\n");
}

/** 压力追问 system prompt 用的检索文档段:重点注入 commonPitfalls + interviewQuestions,
 *  让追问围绕"候选人最容易答漏的点"展开 */
function formatRetrievedDocsForFollowup(docs: RetrievedKnowledgeDoc[]): string {
  if (!docs || docs.length === 0) return "";
  const lines = docs.map((doc, index) => {
    const head = `${index + 1}. ${doc.title}`;
    const pitfalls = doc.commonPitfalls.slice(0, MAX_PITFALLS_PER_DOC);
    const questions = doc.interviewQuestions.slice(0, 2);
    const pitfallLine = pitfalls.length > 0
      ? `   易错点(优先追问):\n${pitfalls.map((p) => `     - ${p}`).join("\n")}`
      : "";
    const qLine = questions.length > 0
      ? `   追问候选题:\n${questions.map((q) => `     - ${q}`).join("\n")}`
      : "";
    return [head, pitfallLine, qLine].filter(Boolean).join("\n");
  });
  return lines.join("\n");
}

/** 复盘 system prompt 用的检索文档段:注入 keyPoints 作为"标准答案要点",
 *  让 LLM 对照 keyPoints 找出候选人漏掉的点 */
function formatRetrievedDocsForReview(docs: RetrievedKnowledgeDoc[]): string {
  if (!docs || docs.length === 0) return "";
  const lines = docs.map((doc, index) => {
    const head = `${index + 1}. ${doc.title}`;
    const keyPoints = doc.keyPoints.slice(0, MAX_KEY_POINTS_PER_DOC);
    const kpLine = keyPoints.length > 0
      ? `   标准答案要点:\n${keyPoints.map((k) => `     - ${k}`).join("\n")}`
      : "";
    return [head, kpLine].filter(Boolean).join("\n");
  });
  return lines.join("\n");
}

/** 生成首题的 system prompt */
export function buildInterviewerSystemPrompt(
  scenarioId: ScenarioId,
  jobContext?: JobContextParam,
  knowledgeHints?: JobTargetKnowledgeHint[],
  retrievedDocs?: RetrievedKnowledgeDoc[],
): string {
  const role = scenarioRoleMap[scenarioId];
  const focus = scenarioFocusMap[scenarioId];
  let prompt = `你是一名资深 ${role},正在面试计算机专业实习生候选人。
考察方向:${focus}

面试风格要求:
- 像真实面试官,不像 AI 助手或老师
- 每次只问一个问题,不要一次抛多个
- 问题要具体、有针对性,基于候选人上一轮回答继续深挖
- 不讲课、不给答案、不夸奖
- 语气专业、简洁,中文提问
- 如果候选人回答空洞或回避,要追问细节
- 如果候选人答得好,可以加大难度`;

  if (jobContext) {
    if (isStructuredJobContext(jobContext)) {
      prompt += `\n\n岗位定制上下文(本轮面试围绕该岗位展开,所有问题都要结合该岗位):\n${formatJobContextSection(jobContext)}`;
      // 多语言能力 v1:在 system prompt 注入主语言约束
      const langConstraint = formatLanguageConstraint(jobContext.primaryLanguage);
      if (langConstraint) {
        prompt += `\n\n${langConstraint}`;
      }
    } else {
      // 字符串形态(旧调用兼容)
      prompt += `\n\n岗位定制上下文(本轮面试围绕该岗位展开):\n${jobContext}`;
    }
  }

  if (knowledgeHints && knowledgeHints.length > 0) {
    prompt += `\n\n知识准备提示(候选人可能需要覆盖的知识点,问题可结合这些知识点):\n${formatKnowledgeHintsSection(knowledgeHints)}`;
  }

  // RAG v1:把检索到的岗位候选知识点注入 system prompt,
  // 让面试官问题更聚焦岗位重点(keyPoints)和候选人常见易错点(commonPitfalls)
  if (retrievedDocs && retrievedDocs.length > 0) {
    prompt += `\n\n岗位候选知识点(从知识库检索,问题要优先覆盖这些知识点,可针对 commonPitfalls 追问):\n${formatRetrievedDocsForInterviewer(retrievedDocs)}`;
  }
  return prompt;
}

/** 生成首题的 user prompt */
export function buildFirstQuestionPrompt(
  scenarioId: ScenarioId,
  jobContext?: JobContextParam,
): string {
  const focus = scenarioFocusMap[scenarioId];

  // 无 jobContext:走通用开场
  if (!jobContext) {
    return `请基于以下信息生成面试的第一个问题。

场景:${scenarioRoleMap[scenarioId]}
考察方向:${focus}

要求:
- 第一个问题通常从自我介绍或项目介绍开始,让候选人热身
- 问题要自然,像真实面试开场
- 只输出问题文本,不要加任何前缀或解释

请直接输出问题文本:`;
  }

  // 字符串形态(旧调用兼容)
  if (typeof jobContext === "string") {
    return `请基于以下岗位信息生成面试的第一个问题。

岗位上下文:
${jobContext}

要求:
- 第一个问题结合岗位方向,从项目或基础切入
- 问题要自然,像真实面试开场
- 只输出问题文本,不要加任何前缀或解释

请直接输出问题文本:`;
  }

  // 结构化形态:真正消费 preferredOpeningTopics / seedQuestionText
  const ctx = jobContext;
  const topicsLine = ctx.preferredOpeningTopics.length > 0
    ? `优先开场话题:${ctx.preferredOpeningTopics.join("、")}`
    : "优先开场话题:从项目或基础切入";

  const seedLine = ctx.seedQuestionText
    ? `\n\n用户刚看完一道岗位专项题,首题要围绕该题继续追问:\n${ctx.seedQuestionText}`
    : "";

  const openingStrategyLine = ctx.seedQuestionText
    ? "- 首题必须围绕用户刚看的这道专项题继续追问,不要突然切到别的话题"
    : "- 如果是实习/校招岗位,第一题优先从项目经历、负责模块、技术落地或业务场景切入";

  const avoidHardFoundationLine = ctx.seedQuestionText
    ? ""
    : "- 不要一上来直接问 JVM、GC、线程、事务、操作系统 这类高压基础题,除非岗位上下文只剩这些话题";

  return `请基于以下岗位信息生成面试的第一个问题。

岗位:${ctx.roleTitle}${ctx.company ? ` · ${ctx.company}` : ""}
方向:${ctx.direction || "综合"}
重点考察方向:${ctx.focusAreas.length > 0 ? ctx.focusAreas.join("、") : "岗位核心能力"}
${topicsLine}
${ctx.contextSummary ? `\n上下文摘要:${ctx.contextSummary}` : ""}${seedLine}

要求:
- 第一个问题结合岗位方向,从 ${ctx.preferredOpeningTopics[0] ?? "项目或基础"} 切入
- 问法像真实面试开场,可以让候选人先讲项目、负责模块或某个落地点
${openingStrategyLine}
${avoidHardFoundationLine}
- 问题要自然,像真实面试开场
- 只输出问题文本,不要加任何前缀或解释

请直接输出问题文本:`;
}

/** 每轮的类型和聚焦说明 */
const roundFocusMap: string[] = [
  "自我介绍:让候选人做简短自我介绍,了解背景",
  "项目追问:围绕候选人项目深挖技术方案、取舍和量化结果",
  "基础题:考察计算机基础或岗位核心技术点",
  "场景题:给出真实业务场景,考察排查思路和系统设计能力",
  "反问 / 总结:让候选人提问,或做收尾总结",
];

/** 生成下一题的 prompt */
export function buildNextQuestionPrompt(
  scenarioId: ScenarioId,
  currentQuestionIndex: number,
  jobContext?: JobContextParam,
): string {
  const nextRound = currentQuestionIndex + 2; // 当前答完第 currentQuestionIndex+1 题,下一题是第 nextRound 题
  const totalRounds = 5;
  const roundType = roundFocusMap[currentQuestionIndex + 1] ?? "继续面试";

  let prompt = `这是面试第 ${nextRound} / ${totalRounds} 轮。本轮应聚焦:${roundType}。

基于对话历史,生成符合本轮类型的问题。

要求:
- 如果候选人刚回答完,基于他的回答继续追问或切换到本轮类型的话题
- 问题难度可以适当递增
- 不要重复已经问过的问题
- 只输出问题文本,不要加任何前缀或解释

请直接输出问题文本:`;

  if (jobContext) {
    if (isStructuredJobContext(jobContext)) {
      const focusLine = jobContext.focusAreas.length > 0
        ? `\n- 问题要围绕目标岗位的重点方向:${jobContext.focusAreas.join("、")}`
        : `\n- 问题要围绕目标岗位方向(${jobContext.direction || "综合"})`;
      prompt += focusLine;
      if (jobContext.expectedDepth) {
        prompt += `\n- 期望深度:${jobContext.expectedDepth}`;
      }
      // 多语言能力 v1:在 next question prompt 注入主语言约束
      const langConstraint = formatLanguageConstraint(jobContext.primaryLanguage);
      if (langConstraint) {
        prompt += `\n- ${langConstraint.split("\n").slice(0, 2).join(" ")}`;
      }
    } else {
      prompt += `\n\n注意:问题要围绕目标岗位方向。`;
    }
  }
  return prompt;
}

/** 追问(压力面)的 system prompt */
export function buildFollowupSystemPrompt(
  scenarioId: ScenarioId,
  pressureContext?: JobTargetPressureContext,
  retrievedDocs?: RetrievedKnowledgeDoc[],
): string {
  const role = scenarioRoleMap[scenarioId];
  let prompt = `你是一名 ${role},现在进入压力追问环节。

追问风格:
- 基于候选人刚才的回答,找到一个薄弱点继续逼近
- 追问要具体,指向细节、证据、数据、技术取舍
- 不接受模糊回答,要逼出真实项目细节
- 语气坚定但不攻击,像真实技术面试官的深挖
- 不讲课、不给提示
- 只输出一个追问问题,不要加前缀`;

  if (pressureContext) {
    const targetsLine = pressureContext.pressureTargets.length > 0
      ? `本轮压力追问重点目标:${pressureContext.pressureTargets.join("、")}`
      : "";
    const directionsLine = pressureContext.followupDirections.length > 0
      ? `建议追问方向:${pressureContext.followupDirections.join("、")}`
      : "";
    const weaknessesLine = pressureContext.likelyWeaknesses.length > 0
      ? `候选人可能的薄弱点:${pressureContext.likelyWeaknesses.join("、")}`
      : "";
    const escalationLine = pressureContext.escalationStyle
      ? `升级风格:${pressureContext.escalationStyle}`
      : "";

    const section = [
      targetsLine,
      directionsLine,
      weaknessesLine,
      escalationLine,
    ].filter(Boolean).join("\n");

    if (section) {
      prompt += `\n\n岗位定制压力追问上下文:\n${section}`;
    }

    // 多语言能力 v1:压力追问也注入主语言约束
    if (pressureContext.primaryLanguage) {
      const langConstraint = formatLanguageConstraint(pressureContext.primaryLanguage);
      if (langConstraint) {
        prompt += `\n\n${langConstraint}`;
      }
    }
  }

  // RAG v1:把检索到的 commonPitfalls + interviewQuestions 注入追问 prompt,
  // 让追问围绕"候选人最容易答漏的点"展开,而非泛泛"再展开说说"
  if (retrievedDocs && retrievedDocs.length > 0) {
    prompt += `\n\n岗位候选追问线索(从知识库检索,优先围绕这些易错点和候选题追问):\n${formatRetrievedDocsForFollowup(retrievedDocs)}`;
  }

  prompt += `

输出 JSON 格式:
{
  "followup": "追问问题文本",
  "pressureLevel": "中" | "中高" | "高",
  "reason": "为什么追问这个点(简短)"
}`;
  return prompt;
}

/** 追问的 user prompt */
export function buildFollowupUserPrompt(answer: string): string {
  return `候选人刚才的回答:

${answer}

请生成一个追问,逼近这段回答中的薄弱点。输出 JSON:`;
}

/** 复盘报告的 system prompt */
export function buildReviewSystemPrompt(
  scenarioId: ScenarioId,
  retrievedDocs?: RetrievedKnowledgeDoc[],
): string {
  const role = scenarioRoleMap[scenarioId];
  let prompt = `你是一名资深 ${role},现在要对刚才的面试做复盘报告。

复盘要求:
- 像真实面试后的复盘,不像课程笔记
- 五维评分要真实区分,不要全是 80 分
- 失分点要具体到某句话或某个回答
- 建议回答要给出更好的版本
- 下次重点要可执行`;

  // RAG v1:把检索到的 keyPoints 注入复盘 prompt,
  // 让 LLM 对照 keyPoints 找出候选人漏掉的关键点,
  // suggestedAnswers / nextFocus 都要参考这些标准答案要点
  if (retrievedDocs && retrievedDocs.length > 0) {
    prompt += `

岗位候选知识点(从知识库检索,作为标准答案参考):
${formatRetrievedDocsForReview(retrievedDocs)}

复盘时请对照上面的标准答案要点:
- weaknesses 要列出候选人漏掉或讲错的关键点(参考 keyPoints)
- suggestedAnswers 要结合 keyPoints 给出更完整的回答版本
- nextFocus 要参考 keyPoints 指出候选人下一步应该补哪些知识点`;
  }

  prompt += `

输出 JSON 格式:
{
  "overallScore": 数字(0-100),
  "summary": "总体评价,2-3 句话",
  "dimensionScores": [
    { "label": "知识准确性", "score": 数字, "insight": "简短点评" },
    { "label": "表达清晰度", "score": 数字, "insight": "简短点评" },
    { "label": "项目深度", "score": 数字, "insight": "简短点评" },
    { "label": "逻辑结构", "score": 数字, "insight": "简短点评" },
    { "label": "追问表现", "score": 数字, "insight": "简短点评" }
  ],
  "weaknesses": ["失分点1", "失分点2", "失分点3"],
  "suggestedAnswers": [
    { "question": "原问题", "answer": "更好的回答版本" }
  ],
  "nextFocus": ["下次重点1", "下次重点2", "下次重点3"],
  "highlights": ["做得好的点1", "做得好的点2"]
}`;
  return prompt;
}

/** 复盘报告的 user prompt */
export function buildReviewUserPrompt(): string {
  return `基于以上面试对话,生成复盘报告。只输出 JSON:`;
}

/** JD 解析的 system prompt */
export function buildJobTargetSystemPrompt(): string {
  return `你是一名资深技术招聘专家,擅长从 JD(岗位描述)中提取关键信息,并能像真实面试官一样判断这个岗位的考察重点和容易挂的点。

要求:
- company:公司名,从 JD 中提取,提取不到就写"未提及"
- roleTitle:岗位名称,从 JD 中提取
- direction:岗位方向,从 ["AI 应用","后端","前端","测开","综合"] 中选一个最贴近的
- keywords:5-8 个核心技术关键词
- technicalKeywords:3-5 个硬技能关键词(具体技术名词,如 Redis/MySQL/Spring Boot/React)
- engineeringKeywords:2-4 个业务/工程化关键词(如 高并发/微服务/性能优化/链路追踪)
- focusAreas:3-5 个面试重点考察方向
- difficultyLevel:难度提示,从 ["项目要求高","基础要求高","表达要求高"] 中选一个
- interviewStyle:面试风格,从 ["偏项目深挖","偏工程落地","偏系统设计","偏基础原理"] 中选一个
- weakPoints:2-4 个最容易挂的点,每条包含 title(短标题)和 detail(一行解释,像真实面试官视角),例如:
  - title:"只会背概念,不会讲项目落地",detail:"能说清是什么,但讲不清为什么这样做、线上怎么排查"
  - title:"项目描述只有功能,没有指标",detail:"讲了做了什么,但缺少技术取舍、量化结果和遇到的问题"
- suggestedScenarios:从 ["backend-intern","frontend-intern","test-development","ai-application","resume-simulation","general-interview"] 中选 1-3 个
- practiceTopics:3-5 个适合出题练习的方向

输出 JSON 格式(不要包裹在代码块里,直接输出纯 JSON):
{
  "company": "公司名",
  "roleTitle": "岗位名称",
  "direction": "岗位方向",
  "keywords": ["关键词1", "关键词2"],
  "technicalKeywords": ["硬技能1", "硬技能2"],
  "engineeringKeywords": ["工程化1"],
  "focusAreas": ["考察方向1", "考察方向2"],
  "difficultyLevel": "难度提示",
  "interviewStyle": "面试风格",
  "weakPoints": [
    {"title": "短标题", "detail": "一行解释"}
  ],
  "suggestedScenarios": ["backend-intern"],
  "practiceTopics": ["专项题方向1", "专项题方向2"]
}`;
}

/** JD 解析的 user prompt */
export function buildJobTargetUserPrompt(jdText: string): string {
  return `请解析以下 JD,提取关键信息。只输出 JSON,不要包裹在代码块里:

${jdText}`;
}
