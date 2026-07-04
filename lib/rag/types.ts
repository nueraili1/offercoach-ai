/**
 * RAG 检索类型定义
 *
 * 本轮升级为真实检索:从本地知识库召回 KnowledgeDoc,打分排序后输出。
 * RetrievalResult 同时返回 hints(UI 用)和 retrievedDocs(prompt 用),
 * 下一轮接向量检索时只需替换 retriever 实现,类型不变。
 */

import type {
  RetrievedKnowledgeDoc,
  JobTargetKnowledgeHint,
  ProgrammingLanguage,
} from "@/types";

/** 检索请求:从岗位结果构造 */
export interface RetrievalRequest {
  keywords: string[];
  practiceTopics: string[];
  direction: string;
  focusAreas: string[];
  /** RAG 检索吃语言维度 v1:主语言用于 language affinity 打分 */
  primaryLanguage?: ProgrammingLanguage | null;
}

/** 检索结果:同时返回 hints 和完整 retrievedDocs */
export interface RetrievalResult {
  /** UI 展示用知识提示块 */
  hints: JobTargetKnowledgeHint[];
  /** 完整检索结果(prompt + 复盘消费) */
  retrievedDocs: RetrievedKnowledgeDoc[];
  /** 候选检索 query */
  queries: string[];
}

/** RAG 检索接口:本轮用 LocalKnowledgeRetriever,下一轮接向量检索时替换实现 */
export interface RagRetriever {
  retrieve(request: RetrievalRequest): Promise<RetrievalResult>;
}
