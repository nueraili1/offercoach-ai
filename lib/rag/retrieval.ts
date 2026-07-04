/**
 * RAG 检索通用入口
 *
 * 本轮升级为真实检索:从本地知识库(data/knowledge)召回文档,打分排序。
 * 下一轮接向量检索时,只需调 setRagRetriever 注入新 retriever,类型不变。
 *
 * 所有调用方都通过 retrieveKnowledgeHints / buildRagContext 调用,
 * 不直接依赖具体实现。
 *
 * server-only 标记:本模块 import knowledge-loader(node:fs),只能在服务端运行。
 */
import "server-only";

import type {
  JobTargetKnowledgeHint,
  JobTargetParseResult,
  JobTargetRagContext,
  ProgrammingLanguage,
  RetrievedKnowledgeDoc,
} from "@/types";

import { loadAllKnowledgeDocs, loadKnowledgeDocsByDirection } from "./knowledge-loader";
import { buildLanguageAffinityKeywords } from "./language-affinity";
import { retrieveTopK, type KnowledgeQuery } from "./scoring";
import type { RetrievalRequest, RetrievalResult, RagRetriever } from "./types";

/** top-k 召回数量:5-8 条,够 prompt 消费又不会太长 */
const TOP_K = 6;

/** 把 RetrievedKnowledgeDoc 转成 UI 展示用的 KnowledgeHint */
function toKnowledgeHint(doc: RetrievedKnowledgeDoc, query: RetrievalRequest): JobTargetKnowledgeHint {
  const whyRelevant = buildWhyRelevant(doc, query);
  return {
    id: `hint-${doc.id}`,
    title: doc.title,
    topic: doc.topic,
    whyRelevant,
    tags: doc.tags,
    retrievalQuery: doc.title,
  };
}

/** 基于 matchedBy 生成"为什么这条和岗位相关"的解释 */
function buildWhyRelevant(doc: RetrievedKnowledgeDoc, query: RetrievalRequest): string {
  const parts: string[] = [];
  if (doc.matchedBy.includes("direction")) {
    parts.push(`岗位方向匹配(${query.direction || "综合"})`);
  }
  // RAG 检索吃语言维度 v1:language 命中时说明 doc 贴合主语言生态
  if (doc.matchedBy.includes("language") && query.primaryLanguage) {
    parts.push(`贴合主语言 ${query.primaryLanguage} 生态`);
  }
  const fieldHits = doc.matchedBy.filter((f) => f !== "direction" && f !== "language");
  if (fieldHits.length > 0) {
    parts.push(`命中 ${fieldHits.length} 个字段(${fieldHits.join("、")})`);
  }
  if (doc.matchedBy.includes("commonPitfalls")) {
    parts.push("覆盖常见易错点");
  }
  return parts.length > 0 ? parts.join("；") + "。" : "与岗位关键词相关。";
}

/** 本地知识库 retriever:从 data/knowledge 召回 + 打分 */
class LocalKnowledgeRetriever implements RagRetriever {
  async retrieve(request: RetrievalRequest): Promise<RetrievalResult> {
    const query: KnowledgeQuery = {
      keywords: request.keywords,
      practiceTopics: request.practiceTopics,
      direction: request.direction,
      focusAreas: request.focusAreas,
      primaryLanguage: request.primaryLanguage,
    };

    // 优先从岗位方向目录召回,不足时补充 common 和其他方向
    const directionDocs = request.direction
      ? loadKnowledgeDocsByDirection(request.direction)
      : [];
    const commonDocs = loadKnowledgeDocsByDirection("common");
    const allDocs = loadAllKnowledgeDocs();

    // 先从方向 + common 召回
    let candidates = [...directionDocs, ...commonDocs];
    let retrieved = retrieveTopK(candidates, query, TOP_K);

    // 如果方向召回不足 3 条,从全量知识库补充
    if (retrieved.length < 3) {
      retrieved = retrieveTopK(allDocs, query, TOP_K);
    }

    const hints = retrieved.map((doc) => toKnowledgeHint(doc, request));
    const queries = buildRetrievalQueriesFromRequest(request);

    return { hints, retrievedDocs: retrieved, queries };
  }
}

function buildRetrievalQueriesFromRequest(request: RetrievalRequest): string[] {
  const queries = new Set<string>();
  for (const kw of request.keywords) {
    const trimmed = kw.trim();
    if (trimmed) queries.add(trimmed);
  }
  for (const topic of request.practiceTopics) {
    const trimmed = topic.trim();
    if (trimmed) queries.add(trimmed);
  }
  for (const fa of request.focusAreas) {
    const trimmed = fa.trim();
    if (trimmed) queries.add(trimmed);
  }
  // RAG 检索吃语言维度 v1:有 primaryLanguage 时追加少量语言生态词到 queries,
  // 让检索更可诊断,但不堆砌(只加 2 个代表性词)
  if (request.primaryLanguage && request.primaryLanguage !== "generic") {
    const langKeywords = buildLanguageAffinityKeywords(request.primaryLanguage, request.direction);
    // 只取前 2 个,避免 queries 又长又脏
    for (const kw of langKeywords.slice(0, 2)) {
      queries.add(kw);
    }
  }
  return Array.from(queries);
}

let currentRetriever: RagRetriever = new LocalKnowledgeRetriever();

/** 替换 retriever,下一轮接真实向量检索时调用 */
export function setRagRetriever(retriever: RagRetriever) {
  currentRetriever = retriever;
}

/** 统一检索入口 */
export async function retrieveKnowledgeHints(request: RetrievalRequest): Promise<RetrievalResult> {
  return currentRetriever.retrieve(request);
}

/** 把岗位解析结果转成完整 RAG 上下文(含 hints / retrievedDocs / queries / sourceCandidates / relatedConcepts) */
export async function buildRagContext(parsed: JobTargetParseResult): Promise<JobTargetRagContext> {
  const result = await retrieveKnowledgeHints({
    keywords: parsed.keywords,
    practiceTopics: parsed.practiceTopics,
    direction: parsed.direction ?? "",
    focusAreas: parsed.focusAreas,
    primaryLanguage: parsed.primaryLanguage ?? null,
  });
  return {
    knowledgeHints: result.hints,
    retrievedDocs: result.retrievedDocs,
    retrievalQueries: result.queries,
    sourceCandidates: result.retrievedDocs.map((d) => d.id),
    relatedConcepts: [...parsed.keywords, ...(parsed.technicalKeywords ?? [])].slice(0, 10),
  };
}
