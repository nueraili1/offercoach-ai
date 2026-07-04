/**
 * 面试草稿自动保存 / 恢复(v1)
 *
 * 纯 client-side localStorage 缓存,用于保存用户尚未提交的回答草稿。
 * 避免刷新页面、误关页面、切到别的页面回来后输入丢失。
 *
 * 多页面隔离:
 *  - 模拟面试页(kind=interview):按 sessionId + scenarioId 隔离
 *  - 压力追问页(kind=pressure):按 pressureSessionId 隔离
 *
 * 数据结构轻量,只存未提交的输入内容,不存 message 全量、语音 blob 等复杂对象。
 * 所有 localStorage 操作均 try/catch,存储不可用时静默降级。
 */

export type InterviewDraftKind = "interview" | "pressure";

/**
 * 定位草稿的 key 参数。
 * - interview:需要 sessionId + scenarioId
 * - pressure:只需要 sessionId(即 pressureSessionId)
 */
export interface InterviewDraftParams {
  kind: InterviewDraftKind;
  sessionId: string;
  /** 仅 interview kind 需要;pressure kind 忽略此字段 */
  scenarioId?: string;
}

/**
 * 草稿存储结构。
 * 保留 updatedAt 字段方便未来做过期策略(v1 先不做)。
 */
export interface InterviewDraftEntry {
  input: string;
  updatedAt: string;
  sessionId: string;
  scenarioId?: string;
  kind: InterviewDraftKind;
}

const DRAFT_PREFIX = "offercoach:draft:";

function draftKey(params: InterviewDraftParams): string {
  if (params.kind === "pressure") {
    return `${DRAFT_PREFIX}pressure:session:${params.sessionId}`;
  }
  return `${DRAFT_PREFIX}interview:session:${params.sessionId}:scenario:${params.scenarioId ?? "default"}`;
}

function getStorage(): Storage | null {
  try {
    const storage =
      typeof globalThis !== "undefined"
        ? (globalThis as unknown as { localStorage?: Storage }).localStorage
        : undefined;
    return storage ?? null;
  } catch {
    return null;
  }
}

/**
 * 保存草稿到 localStorage。
 * 如果 input 为空白字符,等价于 clearInterviewDraft(不保留脏缓存)。
 */
export function saveInterviewDraft(
  params: InterviewDraftParams & { input: string },
): void {
  const storage = getStorage();
  if (!storage) return;

  const { input } = params;
  if (!input.trim()) {
    clearInterviewDraft(params);
    return;
  }

  const entry: InterviewDraftEntry = {
    input,
    updatedAt: new Date().toISOString(),
    sessionId: params.sessionId,
    scenarioId: params.scenarioId,
    kind: params.kind,
  };

  try {
    storage.setItem(draftKey(params), JSON.stringify(entry));
  } catch {
    // 存储满或被禁用,静默忽略
  }
}

/**
 * 读取草稿。
 * - 无草稿时返回 null
 * - JSON parse 失败或数据损坏时返回 null 并自动清理坏数据
 * - localStorage 不可用时返回 null,不抛错
 */
export function readInterviewDraft(
  params: InterviewDraftParams,
): InterviewDraftEntry | null {
  const storage = getStorage();
  if (!storage) return null;

  const key = draftKey(params);
  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return null;
  }

  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<InterviewDraftEntry>;
    if (!parsed || typeof parsed.input !== "string") {
      // 数据损坏,清理
      try {
        storage.removeItem(key);
      } catch {
        // 忽略
      }
      return null;
    }
    return parsed as InterviewDraftEntry;
  } catch {
    // JSON parse 失败,清理坏数据
    try {
      storage.removeItem(key);
    } catch {
      // 忽略
    }
    return null;
  }
}

/**
 * 清除草稿缓存。
 * 提交成功、用户手动清空 textarea 时调用。
 */
export function clearInterviewDraft(params: InterviewDraftParams): void {
  const storage = getStorage();
  if (!storage) return;

  try {
    storage.removeItem(draftKey(params));
  } catch {
    // 忽略
  }
}
