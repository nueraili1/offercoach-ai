import { describe, expect, it } from "vitest";

import type { ReviewHistoryEntry, ReviewReport } from "@/types";

import { computeAverageScore, computeTopWeakness, mergeReviewHistory } from "./merge-history";

const mockHistory: ReviewHistoryEntry[] = [
  {
    id: "review-general-001",
    scenarioName: "综合面试",
    score: 82,
    completedAt: "今天 19:20",
    focus: ["项目量化", "回答结构"],
  },
  {
    id: "review-backend-002",
    scenarioName: "后端实习",
    score: 76,
    completedAt: "昨天 21:05",
    focus: ["缓存一致性", "线上排障"],
  },
];

const cachedReportA: ReviewReport = {
  id: "review-live-001",
  overallScore: 88,
  scenarioName: "后端实习",
  summary: "这一轮表现不错",
  dimensionScores: [],
  weaknesses: ["慢查询排查"],
  suggestedAnswers: [],
  nextFocus: ["复习缓存一致性"],
  issues: [],
};

const cachedReportB: ReviewReport = {
  id: "review-live-002",
  overallScore: 70,
  scenarioName: "前端实习",
  summary: "需要加强",
  dimensionScores: [],
  weaknesses: ["性能优化", "表达节奏"],
  suggestedAnswers: [],
  nextFocus: ["做性能排查练习"],
  issues: [],
};

describe("mergeReviewHistory", () => {
  it("两个空数组合并返回空数组", () => {
    expect(mergeReviewHistory([], [])).toEqual([]);
  });

  it("只有 mock 时原样返回", () => {
    expect(mergeReviewHistory(mockHistory, [])).toEqual(mockHistory);
  });

  it("只有缓存时把 ReviewReport 转成 ReviewHistoryEntry", () => {
    const merged = mergeReviewHistory([], [cachedReportA]);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("review-live-001");
    expect(merged[0].scenarioName).toBe("后端实习");
    expect(merged[0].score).toBe(88);
  });

  it("缓存记录排在 mock 记录前面(用户刚做完的优先展示)", () => {
    const merged = mergeReviewHistory(mockHistory, [cachedReportA]);
    expect(merged).toHaveLength(3);
    expect(merged[0].id).toBe("review-live-001");
    expect(merged[1].id).toBe("review-general-001");
    expect(merged[2].id).toBe("review-backend-002");
  });

  it("按缓存数组的顺序保留(listCachedReviews 已按时间倒序)", () => {
    const merged = mergeReviewHistory([], [cachedReportA, cachedReportB]);
    expect(merged[0].id).toBe("review-live-001");
    expect(merged[1].id).toBe("review-live-002");
  });

  it("按 id 去重: mock 和缓存有相同 id 时只保留缓存版本", () => {
    const dupMock: ReviewHistoryEntry[] = [
      ...mockHistory,
      {
        id: "review-live-001",
        scenarioName: "旧记录",
        score: 50,
        completedAt: "上周",
        focus: ["旧的"],
      },
    ];
    const merged = mergeReviewHistory(dupMock, [cachedReportA]);
    const liveEntry = merged.find((m) => m.id === "review-live-001");
    expect(liveEntry?.score).toBe(88);
    expect(liveEntry?.scenarioName).toBe("后端实习");
  });

  it("缓存的 completedAt 标记为刚刚(表示这是本地新记录)", () => {
    const merged = mergeReviewHistory([], [cachedReportA]);
    expect(merged[0].completedAt).toContain("刚刚");
  });

  it("缓存的 focus 来自 weaknesses 和 nextFocus 前 3 项", () => {
    const merged = mergeReviewHistory([], [cachedReportB]);
    expect(merged[0].focus).toEqual(["性能优化", "表达节奏", "做性能排查练习"]);
  });
});

describe("computeAverageScore", () => {
  it("空数组返回 0", () => {
    expect(computeAverageScore([])).toBe(0);
  });

  it("单条返回这条分数", () => {
    expect(computeAverageScore([{ ...mockHistory[0], score: 80 }])).toBe(80);
  });

  it("多条返回平均分(四舍五入到一位小数)", () => {
    const entries = [
      { ...mockHistory[0], score: 80 },
      { ...mockHistory[1], score: 90 },
    ];
    expect(computeAverageScore(entries)).toBe(85);
  });

  it("平均分有小数时保留一位", () => {
    const entries = [
      { ...mockHistory[0], score: 80 },
      { ...mockHistory[1], score: 81 },
      { ...mockHistory[0], id: "x", score: 82 },
    ];
    expect(computeAverageScore(entries)).toBe(81);
  });
});

describe("computeTopWeakness", () => {
  it("空数组返回空字符串", () => {
    expect(computeTopWeakness([])).toBe("");
  });

  it("单条返回这条的第一个 focus", () => {
    expect(computeTopWeakness([{ ...mockHistory[0], focus: ["项目量化", "回答结构"] }])).toBe(
      "项目量化",
    );
  });

  it("多条返回出现次数最多的 focus", () => {
    const entries = [
      { ...mockHistory[0], focus: ["项目量化", "回答结构"] },
      { ...mockHistory[1], focus: ["项目量化", "缓存一致性"] },
    ];
    expect(computeTopWeakness(entries)).toBe("项目量化");
  });

  it("频次相同时返回最新的第一条(数组首项优先)", () => {
    const entries = [
      { ...mockHistory[0], focus: ["回答结构"] },
      { ...mockHistory[1], focus: ["缓存一致性"] },
    ];
    // 频次都是 1，返回第一个出现的
    expect(computeTopWeakness(entries)).toBe("回答结构");
  });
});
