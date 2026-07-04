/**
 * 知识库打分与检索
 *
 * 混合检索 v1:
 * 1. direction 完全匹配 +5(方向相关优先)
 * 2. title 命中关键词 +4(标题最相关)
 * 3. tags 命中 +3
 * 4. keywords 命中 +3
 * 5. summary / keyPoints 命中 +2
 * 6. commonPitfalls 命中 +1
 *
 * 设计原则:
 * - 规则打分,可解释,稳定不随机
 * - scoreKnowledgeDoc 纯函数,可单测
 * - retrieveTopK 排序 + 截断,返回 RetrievedKnowledgeDoc
 */

import type {
  KnowledgeDoc,
  KnowledgeMatchField,
  ProgrammingLanguage,
  RetrievedKnowledgeDoc,
} from "@/types";
import { scoreLanguageAffinity } from "./language-affinity";

export interface KnowledgeQuery {
  keywords: string[];
  practiceTopics: string[];
  direction: string;
  focusAreas: string[];
  /** RAG 检索吃语言维度 v1:主语言用于 language affinity 打分 */
  primaryLanguage?: ProgrammingLanguage | null;
}

export interface ScoreResult {
  score: number;
  matchedBy: KnowledgeMatchField[];
}

// 打分权重,显式定义便于解释和调整
const SCORE_WEIGHTS = {
  direction: 5,
  title: 4,
  tags: 3,
  keywords: 3,
  summary: 2,
  keyPoints: 2,
  commonPitfalls: 1,
} as const;

/** 把中文方向映射到知识库 direction 字段,英文直通 */
const directionMap: Record<string, string> = {
  后端: "backend",
  前端: "frontend",
  "AI 应用": "ai-application",
  AI应用: "ai-application",
  测开: "testdev",
  测试: "testdev",
  综合: "common",
  backend: "backend",
  frontend: "frontend",
  "ai-application": "ai-application",
  testdev: "testdev",
  common: "common",
};

/** 把岗位查询关键词归一化成小写集合,用于匹配 */
function buildQueryTerms(query: KnowledgeQuery): Set<string> {
  const terms = new Set<string>();
  const all = [
    ...query.keywords,
    ...query.practiceTopics,
    ...query.focusAreas,
  ];
  for (const term of all) {
    const trimmed = term.trim().toLowerCase();
    if (trimmed) terms.add(trimmed);
  }
  return terms;
}

/** 把 doc 的某个字符串字段拆成小写词,判断是否命中任一 query term */
function matchesAnyTerm(text: string, terms: Set<string>): boolean {
  if (terms.size === 0) return false;
  const lower = text.toLowerCase();
  for (const term of terms) {
    if (term && lower.includes(term)) {
      return true;
    }
  }
  return false;
}

/** 检查数组字段是否有任一元素命中 query term */
function arrayMatchesAny(arr: string[], terms: Set<string>): boolean {
  for (const item of arr) {
    if (matchesAnyTerm(item, terms)) {
      return true;
    }
  }
  return false;
}

/** 对单个知识库文档打分 */
export function scoreKnowledgeDoc(doc: KnowledgeDoc, query: KnowledgeQuery): ScoreResult {
  const terms = buildQueryTerms(query);
  const matchedBy: KnowledgeMatchField[] = [];
  let score = 0;

  // 1. direction 匹配
  const queryDirection = directionMap[query.direction] ?? "";
  if (queryDirection && doc.direction === queryDirection) {
    score += SCORE_WEIGHTS.direction;
    matchedBy.push("direction");
  }

  // 2. title 命中
  if (matchesAnyTerm(doc.title, terms)) {
    score += SCORE_WEIGHTS.title;
    matchedBy.push("title");
  }

  // 3. tags 命中
  if (arrayMatchesAny(doc.tags, terms)) {
    score += SCORE_WEIGHTS.tags;
    matchedBy.push("tags");
  }

  // 4. keywords 命中
  if (arrayMatchesAny(doc.keywords, terms)) {
    score += SCORE_WEIGHTS.keywords;
    matchedBy.push("keywords");
  }

  // 5. summary 命中
  if (matchesAnyTerm(doc.summary, terms)) {
    score += SCORE_WEIGHTS.summary;
    matchedBy.push("summary");
  }

  // 6. keyPoints 命中
  if (arrayMatchesAny(doc.keyPoints, terms)) {
    score += SCORE_WEIGHTS.keyPoints;
    matchedBy.push("keyPoints");
  }

  // 7. commonPitfalls 命中
  if (arrayMatchesAny(doc.commonPitfalls, terms)) {
    score += SCORE_WEIGHTS.commonPitfalls;
    matchedBy.push("commonPitfalls");
  }

  // 8. RAG 检索吃语言维度 v1:language affinity bonus
  // 在 direction 主约束之上,按主语言生态词细化排序
  if (query.primaryLanguage) {
    const affinity = scoreLanguageAffinity(doc, query.primaryLanguage, query.direction);
    if (affinity.score > 0) {
      score += affinity.score;
      matchedBy.push("language");
    }
  }

  return { score, matchedBy };
}

/** 把 KnowledgeDoc 转成 RetrievedKnowledgeDoc(去掉 keywords 字段,加 score/matchedBy) */
function toRetrievedDoc(doc: KnowledgeDoc, score: number, matchedBy: KnowledgeMatchField[]): RetrievedKnowledgeDoc {
  return {
    id: doc.id,
    title: doc.title,
    direction: doc.direction,
    topic: doc.topic,
    tags: doc.tags,
    summary: doc.summary,
    keyPoints: doc.keyPoints,
    commonPitfalls: doc.commonPitfalls,
    interviewQuestions: doc.interviewQuestions,
    difficulty: doc.difficulty,
    score,
    matchedBy,
  };
}

/** 从知识库召回 top-k(分数 > 0,按分数降序) */
export function retrieveTopK(
  docs: KnowledgeDoc[],
  query: KnowledgeQuery,
  k: number,
): RetrievedKnowledgeDoc[] {
  const scored = docs
    .map((doc) => {
      const result = scoreKnowledgeDoc(doc, query);
      return { doc, ...result };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      // 分数降序,分数相同则按 id 升序(保证稳定)
      if (b.score !== a.score) return b.score - a.score;
      return a.doc.id.localeCompare(b.doc.id);
    })
    .slice(0, k);

  return scored.map((item) => toRetrievedDoc(item.doc, item.score, item.matchedBy));
}
