import {
  FollowupResponse,
  InterviewAnswerResponse,
  InterviewMessage,
  InterviewScenario,
  InterviewSession,
  JobTargetGeneratedFrom,
  JobTargetInterviewContext,
  JobTargetKnowledgeHint,
  JobTargetParseResult,
  JobTargetPressureContext,
  JobTargetWorkbenchResult,
  PracticeQuestion,
  ProgrammingLanguage,
  ReviewHistoryEntry,
  ReviewReport,
  RetrievedKnowledgeDoc,
  ScenarioId,
} from "@/types";
import type { OcrServiceResult } from "@/lib/ocr/service";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(data.message ?? "请求失败");
  }

  return response.json() as Promise<T>;
}

/**
 * 轻量内存缓存(带 TTL + 并发去重)。
 * 用于几乎不变的数据(scenarios / reviewHistory),避免短时间内重复打 API。
 * - 同一会话内重复调用命中缓存,不发请求
 * - TTL 过期后下次调用重新请求
 * - 并发请求只发一次(共用同一个 promise)
 * - 失败不缓存,下次仍会重试
 */
interface CacheEntry<T> {
  value: T;
  expireAt: number;
}
const cacheStore = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

function cached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const hit = cacheStore.get(key);
  if (hit && hit.expireAt > now) {
    return Promise.resolve(hit.value as T);
  }
  // 命中过期或未命中,但已有 inflight -> 复用
  const existing = inflight.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const p = loader()
    .then((value) => {
      cacheStore.set(key, { value, expireAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

export interface CreateSessionPayload {
  scenarioId: ScenarioId;
  /** 岗位定制上下文(结构化对象,服务端真正消费 roleTitle/focusAreas/preferredOpeningTopics 等) */
  jobContext?: JobTargetInterviewContext | string;
  /** RAG 知识提示块(为后续真实 RAG 预埋) */
  knowledgeHints?: JobTargetKnowledgeHint[];
  /** RAG v1:从知识库检索到的完整文档,注入 system prompt */
  retrievedDocs?: RetrievedKnowledgeDoc[];
}

export const apiClient = {
  getScenarios: () =>
    cached<InterviewScenario[]>("scenarios", 60_000, () =>
      request<InterviewScenario[]>("/api/scenarios"),
    ),
  createSession: (payload: CreateSessionPayload) =>
    request<InterviewSession>("/api/interview/session", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  answerSession: (payload: {
    sessionId: string;
    scenarioId: ScenarioId;
    answer: string;
    currentQuestionIndex: number;
    messages: InterviewMessage[];
    /** 岗位定制上下文,透传到服务端让后续题围绕岗位 focusAreas 走 */
    jobContext?: JobTargetInterviewContext | string;
    /** RAG 知识提示块 */
    knowledgeHints?: JobTargetKnowledgeHint[];
    /** RAG v1:从知识库检索到的完整文档,注入 system prompt */
    retrievedDocs?: RetrievedKnowledgeDoc[];
  }) =>
    request<InterviewAnswerResponse>(`/api/interview/session/${payload.sessionId}/answer`, {
      method: "POST",
      body: JSON.stringify({
        scenarioId: payload.scenarioId,
        answer: payload.answer,
        currentQuestionIndex: payload.currentQuestionIndex,
        messages: payload.messages,
        jobContext: payload.jobContext,
        knowledgeHints: payload.knowledgeHints,
        retrievedDocs: payload.retrievedDocs,
      }),
    }),
  generateFollowup: (payload: {
    sessionId: string;
    scenarioId: ScenarioId;
    answer: string;
    messages: InterviewMessage[];
    /** 岗位定制压力追问上下文 */
    pressureContext?: JobTargetPressureContext;
    /** RAG v1:从知识库检索到的完整文档,注入追问 prompt */
    retrievedDocs?: RetrievedKnowledgeDoc[];
  }) =>
    request<FollowupResponse>(`/api/interview/session/${payload.sessionId}/followup`, {
      method: "POST",
      body: JSON.stringify({
        scenarioId: payload.scenarioId,
        answer: payload.answer,
        messages: payload.messages,
        pressureContext: payload.pressureContext,
        retrievedDocs: payload.retrievedDocs,
      }),
    }),
  parseJobTarget: (
    input: string,
    generatedFrom?: JobTargetGeneratedFrom,
    manualLanguage?: ProgrammingLanguage | "auto" | null,
  ) =>
    request<JobTargetParseResult>("/api/job-target/parse", {
      method: "POST",
      body: JSON.stringify({
        input,
        generatedFrom,
        manualLanguage: manualLanguage && manualLanguage !== "auto" ? manualLanguage : undefined,
      }),
    }),
  /**
   * 服务端组装岗位工作台结果(含 RAG 检索)。
   *
   * 必须走服务端的原因:lib/rag/knowledge-loader.ts 通过 node:fs 读取本地知识库,
   * 客户端组件无法 import node:fs。
   */
  buildWorkbench: (payload: {
    parsed: JobTargetParseResult;
    jobTargetId: string;
    packId: string;
    sourceType: JobTargetGeneratedFrom;
    rawInput: string;
    ocrText?: string;
    seedQuestionId?: string;
    seedQuestionText?: string;
    normalizedText?: string;
  }) =>
    request<JobTargetWorkbenchResult>("/api/job-target/workbench", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  ocrImage: async (file: File): Promise<OcrServiceResult> => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch("/api/job-target/ocr", {
      method: "POST",
      body: formData,
      cache: "no-store",
    });
    return (await response.json()) as OcrServiceResult;
  },
  generateReview: (payload: {
    reviewId: string;
    sessionId: string;
    scenarioId: ScenarioId;
    messages: InterviewMessage[];
    /** RAG v1:从知识库检索到的完整文档,注入复盘 prompt */
    retrievedDocs?: RetrievedKnowledgeDoc[];
  }) =>
    request<ReviewReport>("/api/review", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getReview: (id: string) => request<ReviewReport>(`/api/review/${id}`),
  getPracticeQuestions: (category = "all", language: ProgrammingLanguage | "all" = "all") =>
    request<PracticeQuestion[]>(
      `/api/practice/questions?category=${encodeURIComponent(category)}&language=${encodeURIComponent(language)}`,
    ),
  getPracticeQuestion: (id: string) => request<PracticeQuestion>(`/api/practice/questions/${id}`),
  getReviewHistory: () =>
    cached<ReviewHistoryEntry[]>("review-history", 60_000, () =>
      request<ReviewHistoryEntry[]>("/api/me/reviews"),
    ),
};
