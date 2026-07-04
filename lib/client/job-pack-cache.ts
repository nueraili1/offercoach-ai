import type { JobQuestionPack } from "@/lib/job-target/battle-plan";

const PACK_KEY_PREFIX = "offercoach:job-pack:";

function canUseStorage() {
  return typeof window !== "undefined";
}

export function saveJobPack(pack: JobQuestionPack) {
  if (!canUseStorage()) {
    return;
  }
  try {
    window.localStorage.setItem(PACK_KEY_PREFIX + pack.id, JSON.stringify(pack));
  } catch {
    // 存储满或被禁用，静默忽略
  }
}

export function loadJobPack(packId: string): JobQuestionPack | null {
  if (!canUseStorage()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(PACK_KEY_PREFIX + packId);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as JobQuestionPack;
  } catch {
    return null;
  }
}
