import type { JobTargetParseResult, ScenarioId } from "@/types";

export interface JobSnapshot {
  company: string;
  roleTitle: string;
  direction: string;
  style: string;
  difficulty: string;
}

const directionByScenario: Record<ScenarioId, string> = {
  "backend-intern": "后端",
  "frontend-intern": "前端",
  "test-development": "测开",
  "ai-application": "AI 应用",
  "resume-simulation": "综合",
  "general-interview": "综合",
};

function inferDirectionFromKeywords(keywords: string[]): string {
  const text = keywords.join(" ");
  if (/(rag|agent|大模型|llm|prompt)/i.test(text)) {
    return "AI 应用";
  }
  if (/(react|vue|前端|css|typescript|js|javascript)/i.test(text)) {
    return "前端";
  }
  if (/(java|mysql|redis|后端|服务端|spring|go|python)/i.test(text)) {
    return "后端";
  }
  if (/(测试|自动化|qa|test)/i.test(text)) {
    return "测开";
  }
  return "综合";
}

function inferStyle(focusAreas: string[]): string {
  const text = focusAreas.join("");
  if (text.includes("项目")) {
    return "偏项目深挖";
  }
  if (text.includes("线上") || text.includes("排查") || text.includes("工程") || text.includes("优化")) {
    return "偏工程落地";
  }
  if (text.includes("系统设计") || text.includes("高并发") || text.includes("架构")) {
    return "偏系统设计";
  }
  if (text.includes("基础") || text.includes("原理")) {
    return "偏基础原理";
  }
  return "偏项目深挖";
}

function inferDifficulty(focusAreas: string[]): string {
  const text = focusAreas.join("");
  if (text.includes("项目")) {
    return "项目要求高";
  }
  if (text.includes("基础") || text.includes("原理")) {
    return "基础要求高";
  }
  return "表达要求高";
}

export function buildJobSnapshot(parsed: JobTargetParseResult): JobSnapshot {
  // 显式字段优先,缺省时走推断
  const direction =
    parsed.direction && parsed.direction.trim().length > 0
      ? parsed.direction.trim()
      : parsed.suggestedScenarios && parsed.suggestedScenarios.length > 0
        ? directionByScenario[parsed.suggestedScenarios[0]] ?? "综合"
        : inferDirectionFromKeywords(parsed.keywords);

  const style =
    parsed.interviewStyle && parsed.interviewStyle.trim().length > 0
      ? parsed.interviewStyle.trim()
      : inferStyle(parsed.focusAreas);

  const difficulty =
    parsed.difficultyLevel && parsed.difficultyLevel.trim().length > 0
      ? parsed.difficultyLevel.trim()
      : inferDifficulty(parsed.focusAreas);

  return {
    company: parsed.company,
    roleTitle: parsed.roleTitle,
    direction,
    style,
    difficulty,
  };
}

/** 技术栈关键词分组,用于"技术栈与关键词"卡片 */
export interface KeywordGroup {
  technical: string[];
  engineering: string[];
}

// 工程/业务能力词典:命中则归到工程化关键词,否则归到硬技能
const engineeringDictionary = [
  "高并发",
  "微服务",
  "性能优化",
  "链路追踪",
  "监控",
  "稳定性",
  "可用性",
  "架构",
  "分布式",
  "工程化",
  "CI/CD",
  "灰度",
  "压测",
  "排查",
  "调优",
  "容量",
  "治理",
  "降级",
  "熔断",
  "限流",
];

function isEngineeringKeyword(keyword: string): boolean {
  const lower = keyword.toLowerCase();
  return engineeringDictionary.some((dict) => lower.includes(dict.toLowerCase()));
}

/**
 * 把岗位关键词拆成"硬技能"和"工程/工程化关键词"两组。
 * 优先用 LLM 返回的 technicalKeywords / engineeringKeywords,
 * 缺省时从 keywords 按词典启发式拆分。
 */
export function buildKeywordGroups(parsed: JobTargetParseResult): KeywordGroup {
  const explicitTech = Array.isArray(parsed.technicalKeywords)
    ? parsed.technicalKeywords.filter((k) => typeof k === "string" && k.trim().length > 0).map((k) => k.trim())
    : [];
  const explicitEng = Array.isArray(parsed.engineeringKeywords)
    ? parsed.engineeringKeywords.filter((k) => typeof k === "string" && k.trim().length > 0).map((k) => k.trim())
    : [];

  if (explicitTech.length > 0 || explicitEng.length > 0) {
    return { technical: explicitTech, engineering: explicitEng };
  }

  // 启发式拆分 keywords
  const technical: string[] = [];
  const engineering: string[] = [];
  for (const keyword of parsed.keywords ?? []) {
    if (typeof keyword !== "string") continue;
    const trimmed = keyword.trim();
    if (!trimmed) continue;
    if (isEngineeringKeyword(trimmed)) {
      engineering.push(trimmed);
    } else {
      technical.push(trimmed);
    }
  }
  return { technical, engineering };
}

export interface HeatmapItem {
  title: string;
  note: string;
  intensity: "高" | "中高" | "中";
}

function countKeywordMatches(topic: string, keywords: string[]): number {
  const lower = topic.toLowerCase();
  return keywords.filter((keyword) => lower.includes(keyword.toLowerCase())).length;
}

function noteForIntensity(intensity: HeatmapItem["intensity"]): string {
  switch (intensity) {
    case "高":
      return "岗位重点考察方向，会被反复追问细节和取舍。";
    case "中高":
      return "岗位会问到，需要能讲清思路和关键点。";
    case "中":
      return "辅助了解，能说清概念和应用场景即可。";
  }
}

export function buildHeatmap(parsed: JobTargetParseResult): HeatmapItem[] {
  const sources = parsed.practiceTopics.length > 0 ? parsed.practiceTopics : parsed.focusAreas;
  if (sources.length === 0) {
    return [];
  }

  return sources.map((title) => {
    const matches = countKeywordMatches(title, parsed.keywords);
    const intensity: HeatmapItem["intensity"] = matches >= 2 ? "高" : matches === 1 ? "中高" : "中";
    return { title, note: noteForIntensity(intensity), intensity };
  });
}

export interface PredictedQuestion {
  type: "专项" | "项目" | "追问";
  question: string;
}

const questionTypePlan: PredictedQuestion["type"][] = ["专项", "项目", "专项", "追问", "项目"];

const questionTemplates: Record<PredictedQuestion["type"], string[]> = {
  专项: [
    "{topic} 里你踩过最深的坑是什么？怎么解决的？",
    "为什么选 {topic} 这个方案，而不是其他做法？",
  ],
  项目: [
    "你项目里 {topic} 是怎么落地的？结果指标是多少？",
    "讲一个你做过 {topic} 最有代表性的例子。",
  ],
  追问: ["如果 {topic} 线上突然出问题，你会按什么顺序排查？"],
};

const defaultTopics = ["相关项目经验", "岗位核心能力", "技术基础"];

export function buildPredictedQuestions(parsed: JobTargetParseResult): PredictedQuestion[] {
  const topics = parsed.practiceTopics.length > 0 ? parsed.practiceTopics : parsed.focusAreas;
  const pool = topics.length > 0 ? topics : defaultTopics;

  return questionTypePlan.map((type, index) => {
    const topic = pool[index % pool.length];
    const templates = questionTemplates[type];
    const template = templates[index % templates.length];
    return { type, question: template.replace("{topic}", topic) };
  });
}

export interface RiskPoint {
  title: string;
  detail: string;
}

const riskTemplates: Array<{ title: string; detail: string }> = [
  {
    title: "会说{topic}，但讲不清落地链路",
    detail: "能讲是什么，但讲不清为什么这样做、底层怎么实现、线上怎么排查。",
  },
  {
    title: "项目描述偏功能介绍",
    detail: "讲了做了什么，但缺少{topic}的技术取舍、量化结果和遇到的问题。",
  },
  {
    title: "追问{topic}时案例细节偏少",
    detail: "被追问指标和边界时容易卡住，准备的项目例子不够细。",
  },
];

const genericRisks: RiskPoint[] = [
  {
    title: "项目描述偏功能介绍",
    detail: "讲了做了什么，但缺少技术取舍、量化结果和遇到的问题。",
  },
  {
    title: "追问时案例细节偏少",
    detail: "被追问指标和边界时容易卡住，准备的项目例子不够细。",
  },
  {
    title: "技术原理讲不深",
    detail: "能说清是什么，但讲不清为什么这样做、底层怎么实现。",
  },
];

export function buildRiskPoints(parsed: JobTargetParseResult): RiskPoint[] {
  // 优先用 LLM 返回的结构化挂点
  if (Array.isArray(parsed.weakPoints) && parsed.weakPoints.length > 0) {
    const cleaned = parsed.weakPoints
      .filter(
        (wp) =>
          wp &&
          typeof wp.title === "string" &&
          wp.title.trim().length > 0 &&
          typeof wp.detail === "string" &&
          wp.detail.trim().length > 0,
      )
      .map((wp) => ({ title: wp.title.trim(), detail: wp.detail.trim() }));
    if (cleaned.length > 0) {
      return cleaned;
    }
  }

  const topics = parsed.practiceTopics.length > 0 ? parsed.practiceTopics : parsed.focusAreas;
  if (topics.length === 0) {
    return genericRisks;
  }

  return riskTemplates.map((template, index) => {
    const topic = topics[index % topics.length];
    return {
      title: template.title.replace("{topic}", topic),
      detail: template.detail.replace("{topic}", topic),
    };
  });
}

export interface TrainingPlanEntry {
  mode: "warmup" | "mock" | "pressure";
  title: string;
  duration: string;
  description: string;
  href: string;
}

export function buildTrainingPlan(parsed: JobTargetParseResult, packId?: string): TrainingPlanEntry[] {
  const warmupHref = packId ? `/practice/job-pack/${packId}` : `/practice`;
  const mockHref = "/interview/session/job-target";
  const pressureHref = "/interview/followup/pressure";

  return [
    {
      mode: "warmup",
      title: "快速热身",
      duration: "约 15 分钟",
      description: "先练这岗最常问的 10 题，按答题卡学一遍再练。",
      href: warmupHref,
    },
    {
      mode: "mock",
      title: "正式模拟",
      duration: "约 25 分钟",
      description: "走一轮完整岗位面试，覆盖自我介绍、项目、基础和追问。",
      href: mockHref,
    },
    {
      mode: "pressure",
      title: "压力追问",
      duration: "约 10 分钟",
      description: "只练项目深挖和高压追问，逼出细节和量化。",
      href: pressureHref,
    },
  ];
}

export interface JobPackQuestion {
  id: string;
  type: "专项" | "项目" | "追问" | "补弱";
  difficulty: "基础" | "进阶" | "高频";
  question: string;
  whyAsked: string;
  answerStructure: string[];
  sampleAnswer: string;
  followups: string[];
  risks: string[];
}

export interface JobQuestionPack {
  id: string;
  company: string;
  roleTitle: string;
  direction: string;
  questions: JobPackQuestion[];
  createdAt: string;
}

interface QuestionCardContent {
  whyAsked: string;
  answerStructure: string[];
  sampleAnswer: string;
  followups: string[];
  risks: string[];
}

const cardContentByType: Record<JobPackQuestion["type"], (topic: string) => QuestionCardContent> = {
  专项: (topic) => ({
    whyAsked: `这个岗位重点考察 ${topic}，面试官会通过这题判断你是不是真的做过、有没有踩过坑。`,
    answerStructure: [
      "先说业务背景和你负责的部分",
      `再讲 ${topic} 的技术方案和关键取舍`,
      "最后给结果数据和遇到的坑",
    ],
    sampleAnswer: `我们做的是一个内部知识库问答。背景是文档量大、用户提问分散。我负责 ${topic} 这块，方案上选了基于向量检索 + 关键词召回的混合方式，主要权衡是召回率和延迟。上线后召回准确率从 62% 提到 78%，p95 延迟控制在 800ms 内。最大的坑是切分策略对长文档效果差，后来改成按段落 + 重叠切分才稳。`,
    followups: [
      `为什么选这个方案，不用其他做法？`,
      `如果线上效果突然下降，你怎么排查？`,
      `你怎么评估 ${topic} 的结果是否稳定？`,
    ],
    risks: [
      "只讲功能不讲技术取舍，面试官会觉得你没真正负责",
      "没有量化结果，会被追问到说不出数据",
      "讲不清线上排查链路，显得没上线经验",
    ],
  }),
  项目: (topic) => ({
    whyAsked: `面试官想看你项目里 ${topic} 的真实深度，判断你能讲多细。`,
    answerStructure: [
      "先一句话说清项目目标和你的角色",
      `再讲 ${topic} 的具体实现和难点`,
      "最后给量化结果和技术取舍",
    ],
    sampleAnswer: `项目是给业务做智能问答。我负责 ${topic} 的落地。难点是把召回准确率和回答可控性都做上来。我选了检索增强 + Prompt 约束的方案，关键取舍是用更长的 Prompt 换更稳定的输出。上线后日均 3000 次调用，用户满意度从 3.8 涨到 4.4。`,
    followups: [
      `这个项目里你最大的取舍是什么？`,
      `如果重做 ${topic}，你会怎么改？`,
      `团队里其他人是怎么配合的？`,
    ],
    risks: [
      "讲成功能介绍，没有技术取舍和结果数据",
      "被追问指标时答不上来，显得不是你做的",
      "讲不清为什么这样设计，只讲了怎么实现",
    ],
  }),
  追问: (topic) => ({
    whyAsked: `面试官用这题逼你讲 ${topic} 的线上经验和排查能力，区分做过和没做过。`,
    answerStructure: [
      "先说你会先看哪个监控指标",
      `再讲 ${topic} 排查的分层顺序`,
      "最后给一个真实排查过的例子",
    ],
    sampleAnswer: `线上 ${topic} 出问题我会先看错误率和延迟两个监控。错误率涨先看日志定位是哪一层，是检索、模型还是下游服务。延迟涨先看是召回变慢还是模型推理变慢。我会按接入层 → 检索层 → 模型层 → 业务层的顺序逐层排查。上次遇到一次是知识库更新后召回变差，先看召回日志发现是 embedding 服务超时，降级到了旧索引。`,
    followups: [
      `你怎么区分是检索问题还是模型问题？`,
      `排查 ${topic} 时最容易被忽略的环节是什么？`,
      `如果排查不出来你会怎么办？`,
    ],
    risks: [
      "讲不出排查顺序，显得没处理过线上问题",
      "只说概念不说自己做过的事",
      "讲不清监控指标，会被认为没真正上线",
    ],
  }),
  补弱: (topic) => ({
    whyAsked: `这题来自这类岗位最容易挂的点：${topic}。面试官会用它确认你不会在这里翻车。`,
    answerStructure: [
      "先承认这是你的薄弱点，但讲清你的理解",
      `再讲 ${topic} 的关键点和常见误区`,
      "最后说你怎么补这块",
    ],
    sampleAnswer: `${topic} 这块我承认讲得不深。我的理解是它影响结果质量和稳定性，但具体怎么优化我还没真正做过。我现在的做法是先看公开案例和论文，再在 side project 里跑一遍。如果给我时间，我会先补切分策略和评估方法这两块，因为它们对结果影响最大。`,
    followups: [
      `你打算怎么补 ${topic} 这块？`,
      `你觉得 ${topic} 最难的地方是什么？`,
      `如果让你现在设计，你会怎么做？`,
    ],
    risks: [
      "硬装会，被追问两句就露馅",
      "完全不会又不讲怎么补，显得没学习能力",
      "讲不清这块为什么重要，显得没思考",
    ],
  }),
};

function difficultyForType(type: JobPackQuestion["type"]): JobPackQuestion["difficulty"] {
  switch (type) {
    case "专项":
      return "高频";
    case "项目":
      return "进阶";
    case "追问":
      return "进阶";
    case "补弱":
      return "基础";
  }
}

export function buildQuestionPack(
  parsed: JobTargetParseResult,
  packId: string,
): JobQuestionPack {
  const snapshot = buildJobSnapshot(parsed);
  const predicted = buildPredictedQuestions(parsed);
  const heatmap = buildHeatmap(parsed);
  const risks = buildRiskPoints(parsed);

  const questions: JobPackQuestion[] = [];

  predicted.forEach((item, index) => {
    const topic = parsed.practiceTopics[index % Math.max(parsed.practiceTopics.length, 1)] || item.question;
    const content = cardContentByType[item.type](topic);
    questions.push({
      id: `${packId}-q${index + 1}`,
      type: item.type,
      difficulty: difficultyForType(item.type),
      question: item.question,
      ...content,
    });
  });

  const heatmapQuestions = heatmap.slice(0, 3);
  heatmapQuestions.forEach((item, index) => {
    const content = cardContentByType["专项"](item.title);
    questions.push({
      id: `${packId}-h${index + 1}`,
      type: "专项",
      difficulty: "高频",
      question: `这个岗位要求 ${item.title}，你是怎么理解和落地的？`,
      ...content,
    });
  });

  const riskQuestions = risks.slice(0, 2);
  riskQuestions.forEach((risk, index) => {
    const content = cardContentByType["补弱"](risk.title);
    questions.push({
      id: `${packId}-r${index + 1}`,
      type: "补弱",
      difficulty: "基础",
      question: `这类岗位容易在「${risk.title}」上挂，你怎么避免？`,
      ...content,
    });
  });

  while (questions.length < 10) {
    const fallbackIndex = questions.length;
    const topic = parsed.practiceTopics[0] || "岗位核心能力";
    const content = cardContentByType["专项"](topic);
    questions.push({
      id: `${packId}-f${fallbackIndex + 1}`,
      type: "专项",
      difficulty: "高频",
      question: `再讲一个你做过 ${topic} 的具体例子。`,
      ...content,
    });
  }

  return {
    id: packId,
    company: snapshot.company,
    roleTitle: snapshot.roleTitle,
    direction: snapshot.direction,
    questions: questions.slice(0, 10),
    createdAt: new Date().toISOString(),
  };
}

export function getQuestionFromPack(
  pack: JobQuestionPack,
  questionId: string,
): JobPackQuestion | null {
  return pack.questions.find((question) => question.id === questionId) ?? null;
}
