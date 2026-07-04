import { InterviewMessage, ReviewReport, ScenarioId } from "@/types";

interface CachedInterviewSession {
  sessionId: string;
  scenarioId: ScenarioId;
  currentQuestionIndex: number;
  messages: InterviewMessage[];
  updatedAt: string;
}

interface CachedReviewEntry {
  report: ReviewReport;
  savedAt: string;
}

const SESSION_PREFIX = "offercoach:session:";
const REVIEW_PREFIX = "offercoach:review:";

function sessionKey(sessionId: string) {
  return `${SESSION_PREFIX}${sessionId}`;
}

function reviewKey(reviewId: string) {
  return `${REVIEW_PREFIX}${reviewId}`;
}

function getLocal(): Storage | null {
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

function getSession(): Storage | null {
  try {
    const storage =
      typeof globalThis !== "undefined"
        ? (globalThis as unknown as { sessionStorage?: Storage }).sessionStorage
        : undefined;
    return storage ?? null;
  } catch {
    return null;
  }
}

export function readCachedSession(sessionId: string): CachedInterviewSession | null {
  const storage = getSession();
  if (!storage) {
    return null;
  }

  try {
    const raw = storage.getItem(sessionKey(sessionId));
    if (!raw) {
      return null;
    }

    return JSON.parse(raw) as CachedInterviewSession;
  } catch {
    return null;
  }
}

export function saveCachedSession(session: CachedInterviewSession) {
  const storage = getSession();
  if (!storage) {
    return;
  }

  try {
    storage.setItem(sessionKey(session.sessionId), JSON.stringify(session));
  } catch {
    // 存储满或被禁用，静默忽略
  }
}

export function readCachedReview(reviewId: string): ReviewReport | null {
  const storage = getLocal();
  if (!storage) {
    return null;
  }

  try {
    const raw = storage.getItem(reviewKey(reviewId));
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as CachedReviewEntry | ReviewReport;
    // 兼容旧格式：直接存的 ReviewReport
    if (parsed && typeof (parsed as CachedReviewEntry).report === "object") {
      return (parsed as CachedReviewEntry).report;
    }
    return parsed as ReviewReport;
  } catch {
    return null;
  }
}

export function saveCachedReview(report: ReviewReport) {
  const storage = getLocal();
  if (!storage) {
    return;
  }

  const entry: CachedReviewEntry = {
    report,
    savedAt: new Date().toISOString(),
  };

  try {
    storage.setItem(reviewKey(report.id), JSON.stringify(entry));
  } catch {
    // 存储满或被禁用，静默忽略
  }
}

export function listCachedReviews(): ReviewReport[] {
  const storage = getLocal();
  if (!storage) {
    return [];
  }

  const entries: Array<{ report: ReviewReport; savedAt: string }> = [];

  try {
    const count = storage.length;
    for (let i = 0; i < count; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(REVIEW_PREFIX)) {
        continue;
      }
      try {
        const raw = storage.getItem(key);
        if (!raw) {
          continue;
        }
        const parsed = JSON.parse(raw) as CachedReviewEntry | ReviewReport;
        if (parsed && typeof (parsed as CachedReviewEntry).report === "object") {
          const entry = parsed as CachedReviewEntry;
          if (entry.report && typeof entry.report.id === "string") {
            entries.push(entry);
          }
        } else if (parsed && typeof (parsed as ReviewReport).id === "string") {
          // 兼容旧格式
          entries.push({ report: parsed as ReviewReport, savedAt: "" });
        }
      } catch {
        // 单条损坏跳过
      }
    }
  } catch {
    return [];
  }

  // 按 savedAt 倒序（最新在前），无 savedAt 的排最后
  entries.sort((a, b) => {
    if (!a.savedAt && !b.savedAt) return 0;
    if (!a.savedAt) return 1;
    if (!b.savedAt) return -1;
    return b.savedAt.localeCompare(a.savedAt);
  });

  return entries.map((e) => e.report);
}
