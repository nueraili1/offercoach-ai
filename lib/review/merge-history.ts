import { ReviewHistoryEntry, ReviewReport } from "@/types";

/**
 * 把缓存的 ReviewReport 转成历史记录条目。
 * completedAt 标记为"刚刚"，表示这是本地新记录。
 * focus 取 weaknesses + nextFocus 前 3 项，保证历史卡片能展示关键弱项。
 */
function cachedReportToEntry(report: ReviewReport): ReviewHistoryEntry {
  const focus = [...report.weaknesses, ...report.nextFocus].slice(0, 3);
  return {
    id: report.id,
    scenarioName: report.scenarioName,
    score: report.overallScore,
    completedAt: "刚刚",
    focus,
  };
}

/**
 * 合并 mock 历史和本地缓存的 live review。
 *
 * - 缓存记录排在前面（用户刚做完的优先看到）
 * - 按 id 去重：如果 mock 和缓存有相同 id，只保留缓存版本
 * - 缓存记录的顺序保持 listCachedReviews 返回的倒序
 */
export function mergeReviewHistory(
  mockHistory: ReviewHistoryEntry[],
  cachedReviews: ReviewReport[],
): ReviewHistoryEntry[] {
  const cachedEntries = cachedReviews.map(cachedReportToEntry);
  const cachedIds = new Set(cachedEntries.map((entry) => entry.id));
  const filteredMock = mockHistory.filter((entry) => !cachedIds.has(entry.id));
  return [...cachedEntries, ...filteredMock];
}

/**
 * 计算平均分，四舍五入到一位小数。
 * 空数组返回 0。
 */
export function computeAverageScore(entries: ReviewHistoryEntry[]): number {
  if (entries.length === 0) {
    return 0;
  }
  const total = entries.reduce((sum, entry) => sum + entry.score, 0);
  return Math.round((total / entries.length) * 10) / 10;
}

/**
 * 找出最常失分项：统计所有 focus 出现频次，返回最高的。
 * 频次相同时返回第一个出现的（数组顺序优先，最新记录的弱项优先）。
 * 空数组返回空字符串。
 */
export function computeTopWeakness(entries: ReviewHistoryEntry[]): string {
  if (entries.length === 0) {
    return "";
  }
  const frequency = new Map<string, number>();
  const firstSeen = new Map<string, number>();
  let order = 0;
  for (const entry of entries) {
    for (const focus of entry.focus) {
      frequency.set(focus, (frequency.get(focus) ?? 0) + 1);
      if (!firstSeen.has(focus)) {
        firstSeen.set(focus, order);
        order++;
      }
    }
  }
  let bestFocus = "";
  let bestCount = 0;
  let bestOrder = Infinity;
  for (const [focus, count] of frequency) {
    const seen = firstSeen.get(focus) ?? Infinity;
    if (count > bestCount || (count === bestCount && seen < bestOrder)) {
      bestFocus = focus;
      bestCount = count;
      bestOrder = seen;
    }
  }
  return bestFocus;
}
