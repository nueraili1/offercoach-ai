import {
  InterviewSession,
  InterviewSessionStatus,
  JobTargetParseResult,
  PracticeQuestion,
  PracticeRole,
  ProgrammingLanguage,
  ReviewHistoryEntry,
  ReviewReport,
  ScenarioId,
} from "@/types";
import {
  parsedJDExample,
  practiceQuestions,
  reviewHistory,
  reviewReports,
  scenarioQuestions,
  scenarios,
} from "@/lib/mocks/data";

const VALID_ROLES = new Set<PracticeRole>([
  "backend",
  "frontend",
  "ai-application",
  "test-development",
  "computer-fundamentals",
]);

// 中文方向名 -> PracticeRole 映射(兼容旧 URL query)
const ROLE_CATEGORY_MAP: Record<string, PracticeRole> = {
  后端: "backend",
  前端: "frontend",
  "AI 应用": "ai-application",
  AI应用: "ai-application",
  测开: "test-development",
  计算机基础: "computer-fundamentals",
};

const now = () => new Date().toISOString();

export async function getScenarios() {
  return scenarios;
}

export async function createSession(scenarioId: ScenarioId): Promise<InterviewSession> {
  const sessionId = `session-${scenarioId}-${Date.now()}`;

  return {
    id: sessionId,
    scenarioId,
    status: "waiting",
    currentQuestionIndex: 0,
    startedAt: now(),
    messages: [
      {
        id: `${sessionId}-q0`,
        role: "assistant",
        content: scenarioQuestions[scenarioId][0],
        questionType: "self-introduction",
        timestamp: now(),
      },
    ],
  };
}

export async function answerSession(
  sessionId: string,
  answer: string,
  currentQuestionIndex: number,
): Promise<{ status: InterviewSessionStatus; nextQuestion?: string }> {
  const scenarioId = sessionId.replace("session-", "") as ScenarioId;
  const nextQuestion = scenarioQuestions[scenarioId][currentQuestionIndex + 1];

  return {
    status: nextQuestion ? "followup-ready" : "completed",
    nextQuestion,
  };
}

export async function generateFollowup(sessionId: string, answer: string) {
  const followup =
    answer.length < 28
      ? "你这段回答有点短。如果面试官追问，你会怎么补充背景、方案和结果？"
      : "如果线上性能下降，你会结合刚才提到的方案，按什么顺序继续排查？";

  return {
    sessionId,
    followup,
    pressureLevel: "中高",
    previousAnswer: answer,
  };
}

export async function parseJobTarget(input: string): Promise<JobTargetParseResult> {
  if (!input.trim()) {
    throw new Error("请先粘贴岗位描述");
  }

  const normalized = input.toLowerCase();

  // AI 应用方向:命中任一关键词就走 AI 应用 fallback
  // 覆盖:AI / AI 应用 / 大模型 / LLM / RAG / Agent / Prompt / 知识库 / 智能问答 / 向量检索
  if (isAiApplicationInput(normalized)) {
    return {
      company: "某 AI 应用团队",
      roleTitle: "AI 应用开发实习生",
      keywords: ["大模型", "RAG", "Prompt", "Agent", "LLM", "向量检索"],
      focusAreas: ["RAG 链路", "Prompt 工程", "Agent 设计", "效果评测", "落地与稳定性"],
      suggestedScenarios: ["ai-application", "resume-simulation"],
      practiceTopics: ["RAG 切块与检索策略", "Prompt 工程与注入防护", "Agent 工具调用稳定性", "AI 应用效果评测", "大模型落地与成本控制"],
      isMockFallback: true,
      direction: "AI 应用",
    };
  }

  // 前端方向
  if (normalized.includes("前端") || /(react|vue|typescript|css|javascript|js\b)/.test(normalized)) {
    return {
      company: "某消费互联网公司",
      roleTitle: "前端开发实习生",
      keywords: ["React", "TypeScript", "工程化", "性能优化"],
      focusAreas: ["项目表达", "浏览器原理", "性能与工程化"],
      suggestedScenarios: ["frontend-intern", "resume-simulation"],
      practiceTopics: ["React 重渲染排查", "浏览器渲染与事件循环", "前端性能优化", "工程化构建配置"],
      isMockFallback: true,
      direction: "前端",
    };
  }

  // 测开方向:补齐关键词,避免都落到后端
  if (
    normalized.includes("测开") ||
    normalized.includes("测试开发") ||
    normalized.includes("自动化测试") ||
    /(qa|test|quality|selenium|jmeter|postman|pytest|junit)/.test(normalized)
  ) {
    return {
      company: "某互联网平台",
      roleTitle: "测试开发实习生",
      keywords: ["自动化测试", "接口测试", "性能测试", "测试平台"],
      focusAreas: ["测试用例设计", "自动化与 CI", "性能与稳定性", "质量保障"],
      suggestedScenarios: ["test-development", "resume-simulation"],
      practiceTopics: ["接口自动化框架", "性能测试指标与瓶颈", "回归测试策略", "测试平台与工具链"],
      isMockFallback: true,
      direction: "测开",
    };
  }

  // 默认:后端
  return parsedJDExample;
}

/**
 * AI 应用方向关键词识别
 * 命中以下任一关键词即判定为 AI 应用方向
 */
function isAiApplicationInput(normalized: string): boolean {
  // 中英文都已在 normalized(lowercase)中处理
  const aiKeywords = [
    "ai",
    "ai 应用",
    "ai应用",
    "大模型",
    "llm",
    "rag",
    "agent",
    "prompt",
    "知识库",
    "智能问答",
    "向量检索",
    "向量数据库",
    "embedding",
    "chatgpt",
    "gpt",
    "对话系统",
  ];
  return aiKeywords.some((kw) => {
    // 用单词边界避免 "ai" 误命中 "available" 等
    if (kw === "ai") {
      return /\bai\b/.test(normalized);
    }
    if (kw === "gpt") {
      return /\bgpt\b/.test(normalized);
    }
    return normalized.includes(kw);
  });
}

export async function getReview(id: string): Promise<ReviewReport> {
  return reviewReports[id] ?? reviewReports["review-general-001"];
}

export async function getPracticeQuestions(
  category?: string,
  language?: ProgrammingLanguage | "all",
): Promise<PracticeQuestion[]> {
  let list = practiceQuestions;

  // 1. 按 role/category 过滤
  if (category && category !== "all") {
    if (VALID_ROLES.has(category as PracticeRole)) {
      list = list.filter((q) => q.role === category);
    } else {
      const mappedRole = ROLE_CATEGORY_MAP[category];
      if (mappedRole) {
        list = list.filter((q) => q.role === mappedRole);
      } else {
        list = list.filter((q) => q.category.includes(category));
      }
    }
  }

  // 2. 按 language 过滤
  if (language && language !== "all") {
    list = list.filter((q) => q.languages.includes(language));
  }

  return list;
}

export async function getPracticeQuestion(id: string): Promise<PracticeQuestion> {
  const found = practiceQuestions.find((question) => question.id === id);
  if (!found) {
    throw new Error("没有找到这道题");
  }
  return found;
}

export async function getReviewHistory(): Promise<ReviewHistoryEntry[]> {
  return reviewHistory;
}
