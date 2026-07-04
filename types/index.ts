// ============================================================
// 多语言能力 v1:岗位方向 × 主语言 双维度
// ============================================================

/** 主语言:用于 JD 解析 + 岗位定制 + 题库筛选 */
export type ProgrammingLanguage =
  | "java"
  | "python"
  | "go"
  | "typescript"
  | "javascript"
  | "cpp"
  | "generic";

/** 语言偏好:auto 表示自动推断,否则为用户手动选择 */
export type LanguagePreference = "auto" | ProgrammingLanguage;

/** 主语言来源:manual=手动覆盖 / inferred=JD 推断 / unknown=未知 */
export type LanguageSource = "manual" | "inferred" | "unknown";

export type ScenarioId =
  | "backend-intern"
  | "frontend-intern"
  | "test-development"
  | "ai-application"
  | "resume-simulation"
  | "general-interview";

export type QuestionType =
  | "self-introduction"
  | "project"
  | "foundation"
  | "scenario"
  | "reflection";

export type InterviewSessionStatus =
  | "waiting"
  | "ai-thinking"
  | "answering"
  | "followup-ready"
  | "completed";

export interface InterviewScenario {
  id: ScenarioId;
  name: string;
  description: string;
  durationMinutes: number;
  tags: string[];
  highlight: string;
  focus: string[];
}

export interface InterviewMessage {
  id: string;
  role: "assistant" | "user";
  content: string;
  questionType: QuestionType;
  timestamp: string;
}

export interface InterviewSession {
  id: string;
  scenarioId: ScenarioId;
  status: InterviewSessionStatus;
  currentQuestionIndex: number;
  messages: InterviewMessage[];
  startedAt: string;
}

export type JobTargetGeneratedFrom = "jd-text" | "ocr-image" | "mock";

export interface JobTargetWeakPoint {
  title: string;
  detail: string;
}

export interface JobTargetSourceMeta {
  ocrConfidence?: number;
  originalTextLength?: number;
}

export interface JobTargetParseResult {
  company: string;
  roleTitle: string;
  keywords: string[];
  focusAreas: string[];
  suggestedScenarios: ScenarioId[];
  practiceTopics: string[];
  isMockFallback?: boolean;

  // 新增字段(可选,旧缓存兼容)
  /** 硬技能关键词,如 Redis / MySQL / Spring Boot */
  technicalKeywords?: string[];
  /** 业务/工程化关键词,如 高并发 / 微服务 / 性能优化 */
  engineeringKeywords?: string[];
  /** 岗位方向,如 "AI 应用" / "后端" / "前端" */
  direction?: string;
  /** 难度提示,如 "项目要求高" / "基础要求高" */
  difficultyLevel?: string;
  /** 面试风格,如 "偏项目深挖" / "偏基础原理" */
  interviewStyle?: string;
  /** 最容易挂的点(结构化),没填则用 battle-plan 推断 */
  weakPoints?: JobTargetWeakPoint[];
  /** 解析来源 */
  generatedFrom?: JobTargetGeneratedFrom;
  /** 来源元信息(如 OCR 置信度) */
  sourceMeta?: JobTargetSourceMeta;

  // 多语言能力 v1 新增字段
  /** 主语言:JD 解析推断或用户手动覆盖,未识别时为 null */
  primaryLanguage?: ProgrammingLanguage | null;
  /** 命中的所有候选语言(按优先级排序),未识别时为空数组 */
  matchedLanguages?: ProgrammingLanguage[];
  /** 主语言来源:manual=手动 / inferred=推断 / unknown=未知 */
  languageSource?: LanguageSource;
}

// ============================================================
// 岗位定制引擎 - 结构化训练生成结果
// ============================================================

/** 岗位训练计划:热身 / 模拟 / 压力追问三段 */
export interface JobTargetTrainingPlan {
  warmupPlan: {
    title: string;
    duration: string;
    description: string;
    href: string;
  };
  mockInterviewPlan: {
    title: string;
    duration: string;
    description: string;
    href: string;
  };
  pressureInterviewPlan: {
    title: string;
    duration: string;
    description: string;
    href: string;
  };
}

/** 岗位专项题类型 */
export type JobTargetQuestionType = "基础" | "项目" | "追问" | "场景" | "压力";

/** 岗位专项题难度 */
export type JobTargetQuestionDifficulty = "基础" | "进阶" | "高频";

/** 岗位定制专项题 */
export interface JobTargetQuestion {
  id: string;
  question: string;
  type: JobTargetQuestionType;
  focusArea: string;
  /** 为什么会被问这道题 */
  whyThisWillBeAsked: string;
  /** 高分回答需要覆盖的点 */
  expectedAnswerPoints: string[];
  difficulty: JobTargetQuestionDifficulty;
  tags: string[];
}

/** 岗位定制题单 */
export interface JobTargetQuestionPack {
  id: string;
  company: string;
  roleTitle: string;
  direction: string;
  questions: JobTargetQuestion[];
  createdAt: string;
}

/** 岗位模拟面试上下文:传给 AI 让首题/后续题吃到岗位信息 */
export interface JobTargetInterviewContext {
  scenarioId: ScenarioId;
  roleTitle: string;
  company: string;
  direction: string;
  focusAreas: string[];
  /** 优先开场话题 */
  preferredOpeningTopics: string[];
  /** 期望深度,如 "项目落地深度" / "基础原理深度" */
  expectedDepth: string;
  /** 一段话总结上下文,直接拼进 prompt */
  contextSummary: string;
  /** 可选:从某道岗位专项题进入模拟,围绕该题继续追问 */
  seedQuestionId?: string;
  seedQuestionText?: string;

  // 多语言能力 v1 新增字段
  /** 主语言:null 表示未指定,LLM 走通用行为 */
  primaryLanguage?: ProgrammingLanguage | null;
  /** 命中的所有候选语言 */
  matchedLanguages?: ProgrammingLanguage[];
}

/** 岗位压力追问上下文 */
export interface JobTargetPressureContext {
  /** 压力追问重点目标(项目深度 / 技术取舍 / 指标 / 排查 / 工程化) */
  pressureTargets: string[];
  /** 可能的薄弱点 */
  likelyWeaknesses: string[];
  /** 追问方向,如 ["项目量化", "技术选型理由", "线上排查"] */
  followupDirections: string[];
  /** 升级风格,如 "先肯定再追问" / "直接逼细节" */
  escalationStyle: string;

  // 多语言能力 v1 新增字段
  /** 主语言:null 表示未指定 */
  primaryLanguage?: ProgrammingLanguage | null;
  matchedLanguages?: ProgrammingLanguage[];
}

// ============================================================
// RAG 检索增强 - 知识库文档 + 检索结果
// ============================================================

/** 知识库文档难度分级 */
export type KnowledgeDifficulty = "high-frequency" | "advanced" | "common";

/** 知识库文档来源类型 */
export type KnowledgeSourceType = "curated" | "imported" | "generated";

/** 本地知识库文档:对应 data/knowledge 下的 JSON 文件结构 */
export interface KnowledgeDoc {
  id: string;
  title: string;
  /** 方向:backend / frontend / ai-application / testdev / common */
  direction: string;
  topic: string;
  tags: string[];
  /** 匹配关键词,小写,用于检索打分 */
  keywords: string[];
  summary: string;
  /** 核心知识点:每条是要掌握的一个点 */
  keyPoints: string[];
  /** 常见易错点:面试者常犯的错 */
  commonPitfalls: string[];
  /** 这个知识点常被问到的面试题 */
  interviewQuestions: string[];
  difficulty: KnowledgeDifficulty;
  sourceType: KnowledgeSourceType;
}

/** 检索命中的字段类型,用于 matchedBy */
export type KnowledgeMatchField =
  | "direction"
  | "title"
  | "tags"
  | "keywords"
  | "summary"
  | "keyPoints"
  | "commonPitfalls"
  | "interviewQuestions"
  | "language";

/** 检索结果:KnowledgeDoc + 打分细节 */
export interface RetrievedKnowledgeDoc {
  id: string;
  title: string;
  direction: string;
  topic: string;
  tags: string[];
  summary: string;
  keyPoints: string[];
  commonPitfalls: string[];
  interviewQuestions: string[];
  difficulty: KnowledgeDifficulty;
  /** 总分,用于排序 */
  score: number;
  /** 命中字段列表,用于解释'为什么这条被召回' */
  matchedBy: KnowledgeMatchField[];
}

/** RAG 检索提示项:岗位建议重点掌握的知识点(UI 展示用,精简版) */
export interface JobTargetKnowledgeHint {
  id: string;
  title: string;
  topic: string;
  /** 为什么这个知识点对这个岗位相关 */
  whyRelevant: string;
  tags: string[];
  /** 检索 query,下一轮接真实 RAG 时用 */
  retrievalQuery: string;
}

/** RAG 检索上下文:挂到岗位结果上,UI + prompt 都消费 */
export interface JobTargetRagContext {
  /** UI 展示用的知识提示块(精简版,3-8 条) */
  knowledgeHints: JobTargetKnowledgeHint[];
  /** 完整检索结果(含 keyPoints/pitfalls/interviewQuestions,prompt 消费) */
  retrievedDocs: RetrievedKnowledgeDoc[];
  /** 候选检索 query */
  retrievalQueries: string[];
  /** 候选来源(知识库文档 ID) */
  sourceCandidates: string[];
  /** 相关概念,用于扩展检索 */
  relatedConcepts: string[];
}

/** 岗位工作台统一结果:把解析 + 训练 + RAG 全部整合 */
export interface JobTargetWorkbenchResult {
  jobTargetId: string;
  packId: string;
  sourceType: JobTargetGeneratedFrom;
  rawInput: string;
  ocrText?: string;
  normalizedText: string;
  parsed: JobTargetParseResult;
  trainingPlan: JobTargetTrainingPlan;
  questionPack: JobTargetQuestionPack;
  interviewContext: JobTargetInterviewContext;
  pressureContext: JobTargetPressureContext;
  ragContext: JobTargetRagContext;
  createdAt: string;
}

export interface DimensionScore {
  label: string;
  score: number;
  insight: string;
}

export interface ReviewIssue {
  title: string;
  detail: string;
  suggestion: string;
}

export interface ReviewReport {
  id: string;
  overallScore: number;
  scenarioName: string;
  summary: string;
  dimensionScores: DimensionScore[];
  weaknesses: string[];
  suggestedAnswers: {
    question: string;
    answer: string;
  }[];
  nextFocus: string[];
  issues: ReviewIssue[];
}

/** 练习题方向:与 InterviewScenario 5 个实习方向对齐 + 计算机基础 */
export type PracticeRole =
  | "backend"
  | "frontend"
  | "ai-application"
  | "test-development"
  | "computer-fundamentals";

/** 练习题题型:与面试主流程 questionType 对齐(去掉 self-introduction / reflection) */
export type PracticeQuestionType =
  | "foundation"
  | "project"
  | "scenario"
  | "troubleshooting"
  | "design";

/** 练习题难度:统一英文字面量,UI 展示时再做中文映射 */
export type PracticeDifficulty = "basic" | "advanced" | "high-frequency";

export interface PracticeQuestion {
  id: string;
  title: string;
  /** 保留中文文案,兼容现有 UI(如 "后端高频") */
  category: string;
  tags: string[];
  /** 难度统一英文字面量,UI 展示时映射成中文 */
  difficulty: PracticeDifficulty;
  answer: string;
  followups: string[];
  summary: string;
  /** 新增:方向,用于精确筛选 */
  role: PracticeRole;
  /** 新增:题型,用于结构化分布 */
  questionType: PracticeQuestionType;
  /** 新增:适用主语言(用于按方向+语言双维度筛选) */
  languages: ProgrammingLanguage[];
}

export interface ReviewHistoryEntry {
  id: string;
  scenarioName: string;
  score: number;
  completedAt: string;
  focus: string[];
}

export interface InterviewAnswerResponse {
  status: InterviewSessionStatus;
  nextQuestion?: string;
  nextQuestionType?: QuestionType;
  statusHint?: string;
}

export interface FollowupResponse {
  sessionId: string;
  followup: string;
  pressureLevel: string;
  previousAnswer: string;
  statusHint?: string;
}
