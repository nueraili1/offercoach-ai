import type {
  JobTargetParseResult,
  JobTargetWorkbenchResult,
  LanguagePreference,
} from "@/types";

const STORAGE_KEY = "offercoach:job-target-analysis";
const DRAFT_KEY = "offercoach:job-target-draft";
const WORKBENCH_KEY = "offercoach:job-target-workbench";

export type JobTargetInputSource = "jd-text" | "ocr-image";

export interface PersistedJobTargetAnalysis {
  jobTargetId: string;
  packId: string;
  jdText: string;
  result: JobTargetParseResult;
  createdAt: string;
  /** 输入来源,旧缓存无此字段时默认 jd-text */
  inputSource?: JobTargetInputSource;
  /** 如果来自 OCR,保留 OCR 原文以便恢复 */
  ocrText?: string;
  /** 多语言能力 v1:用户手动选择的主语言偏好(auto 表示自动推断) */
  manualLanguage?: LanguagePreference;
}

export interface JobTargetDraft {
  inputSource: JobTargetInputSource;
  jdText: string;
  /** OCR 模式下保存的识别文本 */
  ocrText?: string;
  savedAt: string;
  /** 多语言能力 v1:用户手动选择的主语言偏好(auto 表示自动推断) */
  manualLanguage?: LanguagePreference;
}

function getStorage(): Storage | null {
  try {
    const storage = typeof globalThis !== "undefined" ? (globalThis as unknown as { localStorage?: Storage }).localStorage : undefined;
    return storage ?? null;
  } catch {
    return null;
  }
}

export function createJobTargetId(): string {
  return `jt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function saveJobTargetAnalysis(analysis: PersistedJobTargetAnalysis) {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(analysis));
  } catch {
    // 存储满或被禁用，静默忽略
  }
}

export function loadJobTargetAnalysis(): PersistedJobTargetAnalysis | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as PersistedJobTargetAnalysis;
    if (
      typeof parsed?.jobTargetId === "string" &&
      typeof parsed?.packId === "string" &&
      typeof parsed?.jdText === "string" &&
      parsed?.result &&
      typeof parsed?.createdAt === "string"
    ) {
      // 旧缓存无 inputSource 时默认 jd-text,保证向后兼容
      return {
        ...parsed,
        inputSource: parsed.inputSource ?? "jd-text",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearJobTargetAnalysis() {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // 静默忽略
  }
}

// ============================================================
// 输入草稿缓存:保存当前输入内容、来源、OCR 文本,刷新后能恢复
// ============================================================

export function saveJobTargetDraft(draft: JobTargetDraft) {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // 静默忽略
  }
}

export function loadJobTargetDraft(): JobTargetDraft | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(DRAFT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as JobTargetDraft;
    if (
      (parsed?.inputSource === "jd-text" || parsed?.inputSource === "ocr-image") &&
      typeof parsed?.jdText === "string" &&
      typeof parsed?.savedAt === "string"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearJobTargetDraft() {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(DRAFT_KEY);
  } catch {
    // 静默忽略
  }
}

// ============================================================
// 工作台完整结果缓存:保存 trainingPlan / questionPack / ragContext 等
// 用户返回页面后能恢复完整状态,不只恢复 analysis
// ============================================================

export function saveJobTargetWorkbench(result: JobTargetWorkbenchResult) {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(WORKBENCH_KEY, JSON.stringify(result));
  } catch {
    // 存储满或被禁用，静默忽略
  }
}

export function loadJobTargetWorkbench(): JobTargetWorkbenchResult | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(WORKBENCH_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as JobTargetWorkbenchResult;
    if (
      typeof parsed?.jobTargetId === "string" &&
      typeof parsed?.packId === "string" &&
      parsed?.parsed &&
      parsed?.trainingPlan &&
      parsed?.questionPack &&
      parsed?.interviewContext &&
      parsed?.pressureContext &&
      parsed?.ragContext &&
      typeof parsed?.createdAt === "string"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearJobTargetWorkbench() {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(WORKBENCH_KEY);
  } catch {
    // 静默忽略
  }
}

/** 清空所有岗位相关缓存(分析 + 草稿 + 工作台) */
export function clearAllJobTargetCache() {
  clearJobTargetAnalysis();
  clearJobTargetDraft();
  clearJobTargetWorkbench();
}
