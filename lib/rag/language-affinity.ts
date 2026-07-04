/**
 * RAG 检索吃语言维度 v1 - language affinity 打分
 *
 * 设计原则:
 * - direction 仍是主约束(scoring 里 +5)
 * - language affinity 是 direction 之上的细化排序,不让语言权重压过 direction
 * - generic / null 不给 bonus,保持中性(避免硬推某一边)
 * - 同 direction 下,命中主语言生态词的 doc 获得额外 bonus,排在前面
 *
 * 打分规则(可解释):
 * 1. 命中语言生态词的 doc 字段:title +2 / tags +2 / keywords +2 / summary +1 / keyPoints +1
 * 2. synergy bonus:direction 匹配 + language 命中,额外 +1(奖励方向+语言双命中)
 * 3. 不命中任何生态词:0 分(不影响原排序)
 *
 * 最大 bonus ≈ 2+2+2+1+1+1 = 9,但通常命中 2-3 个字段 = 4-6 分,
 * 不会压过 direction(5 分),但足以在 direction 内重排。
 */

import type { KnowledgeDoc, ProgrammingLanguage } from "@/types";

// ============================================================
// 语言生态关键词表
// ============================================================

/** 每种语言的基础生态词(spring/jvm/fastapi/goroutine 等) */
const LANGUAGE_BASE_KEYWORDS: Record<ProgrammingLanguage, string[]> = {
  java: [
    "spring", "spring boot", "mybatis", "jvm", "gc", "juc",
    "maven", "tomcat", "servlet", "jpa", "hibernate",
  ],
  python: [
    "fastapi", "django", "flask", "asyncio", "celery",
    "sqlalchemy", "pytest", "pandas", "numpy", "gunicorn",
  ],
  go: [
    "goroutine", "channel", "context", "gin", "gorm",
    "sync", "benchmark", "httptest",
  ],
  typescript: [
    "typescript", "ts", "next.js", "nextjs", "schema",
    "generics", "type narrowing", "类型守卫", "泛型", "类型推断",
  ],
  javascript: [
    "javascript", "event loop", "browser api", "node.js",
    "nodejs", "es6", "promise", "事件循环",
  ],
  cpp: [
    "c++", "cpp", "stl", "boost", "raii",
    "template", "lambda", "smart pointer",
  ],
  generic: [],
};

/** role/direction 特定语言 bonus:在 base 之上追加 */
const ROLE_LANGUAGE_BONUS: Record<string, Partial<Record<ProgrammingLanguage, string[]>>> = {
  "ai-application": {
    python: [
      "rag", "embedding", "eval", "langchain", "vector db",
      "retrieval", "fastapi", "llm", "prompt",
    ],
    go: [
      "gateway", "streaming", "concurrency", "rpc", "grpc", "context",
    ],
    typescript: ["langchain.js", "ai sdk", "openai"],
  },
  "testdev": {
    go: ["testing", "testify", "httptest", "benchmark", "mock"],
    python: ["pytest", "unittest", "mock", "fixture"],
    java: ["junit", "mockito", "testng"],
  },
  "backend": {
    java: ["spring", "mybatis", "jvm", "gc", "jpa"],
    python: ["fastapi", "django", "flask", "celery", "sqlalchemy"],
    go: ["gin", "gorm", "goroutine", "channel"],
  },
  "frontend": {
    typescript: ["typescript", "next.js", "schema", "generics", "类型守卫"],
    javascript: ["javascript", "event loop", "browser", "node.js"],
  },
};

/**
 * 构建语言 affinity 关键词列表(base + role bonus 合并)。
 *
 * @param language 主语言,null/generic 返回空数组
 * @param direction 岗位方向(中文或英文),用于追加 role 特定 bonus 词
 */
export function buildLanguageAffinityKeywords(
  language: ProgrammingLanguage | null | undefined,
  direction?: string | null,
): string[] {
  if (!language || language === "generic") {
    return [];
  }

  const base = LANGUAGE_BASE_KEYWORDS[language] ?? [];
  const normalizedDir = direction ? normalizeDirection(direction) : "";
  const bonus = normalizedDir
    ? ROLE_LANGUAGE_BONUS[normalizedDir]?.[language] ?? []
    : [];

  // 合并去重(可能 base 和 bonus 有重叠,如 spring)
  const merged = new Set<string>([...base, ...bonus]);
  return Array.from(merged);
}

// ============================================================
// Language affinity 打分
// ============================================================

export interface LanguageAffinityResult {
  /** language bonus 分数(0 = 不命中任何生态词) */
  score: number;
  /** 哪些字段命中了语言生态词(用于 explainable) */
  hitFields: string[];
}

/** 语言生态词命中不同字段的权重 */
const LANGUAGE_FIELD_WEIGHTS = {
  title: 2,
  tags: 2,
  keywords: 2,
  summary: 1,
  keyPoints: 1,
} as const;

/** synergy bonus:direction 匹配 + language 命中,额外加分 */
const SYNERGY_BONUS = 1;

/**
 * 把中文方向映射到知识库 direction 字段,英文直通。
 * 与 knowledge-loader / scoring 的 directionMap 保持一致。
 */
function normalizeDirection(direction: string): string {
  const map: Record<string, string> = {
    "后端": "backend",
    "前端": "frontend",
    "AI 应用": "ai-application",
    "AI应用": "ai-application",
    "测开": "testdev",
    "测试": "testdev",
    "综合": "common",
    backend: "backend",
    frontend: "frontend",
    "ai-application": "ai-application",
    testdev: "testdev",
    common: "common",
  };
  return map[direction] ?? "common";
}

/** 检查文本(或字符串数组)是否命中任一关键词 */
function containsAnyKeyword(text: string | string[], keywords: string[]): boolean {
  if (keywords.length === 0) return false;
  const haystack = (Array.isArray(text) ? text.join(" ") : text).toLowerCase();
  return keywords.some((kw) => kw && haystack.includes(kw.toLowerCase()));
}

/**
 * 计算 doc 的 language affinity 分数。
 *
 * @param doc 知识库文档
 * @param language 主语言,null/generic 返回 0 分
 * @param direction 岗位方向(中文或英文),用于 synergy bonus 判断
 */
export function scoreLanguageAffinity(
  doc: KnowledgeDoc,
  language: ProgrammingLanguage | null | undefined,
  direction?: string | null,
): LanguageAffinityResult {
  // null / generic 不给 bonus,保持中性
  if (!language || language === "generic") {
    return { score: 0, hitFields: [] };
  }

  const keywords = buildLanguageAffinityKeywords(language, direction);
  if (keywords.length === 0) {
    return { score: 0, hitFields: [] };
  }

  let score = 0;
  const hitFields: string[] = [];

  // 逐字段检查是否命中语言生态词
  if (containsAnyKeyword(doc.title, keywords)) {
    score += LANGUAGE_FIELD_WEIGHTS.title;
    hitFields.push("title");
  }
  if (containsAnyKeyword(doc.tags, keywords)) {
    score += LANGUAGE_FIELD_WEIGHTS.tags;
    hitFields.push("tags");
  }
  if (containsAnyKeyword(doc.keywords, keywords)) {
    score += LANGUAGE_FIELD_WEIGHTS.keywords;
    hitFields.push("keywords");
  }
  if (containsAnyKeyword(doc.summary, keywords)) {
    score += LANGUAGE_FIELD_WEIGHTS.summary;
    hitFields.push("summary");
  }
  if (containsAnyKeyword(doc.keyPoints, keywords)) {
    score += LANGUAGE_FIELD_WEIGHTS.keyPoints;
    hitFields.push("keyPoints");
  }

  // Synergy bonus:direction 匹配 + language 命中,额外 +1
  if (score > 0 && direction) {
    const normalizedDir = normalizeDirection(direction);
    if (doc.direction === normalizedDir) {
      score += SYNERGY_BONUS;
      hitFields.push("synergy");
    }
  }

  return { score, hitFields };
}
