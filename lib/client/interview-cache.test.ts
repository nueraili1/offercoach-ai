import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReviewReport } from "@/types";

import { listCachedReviews, readCachedReview, saveCachedReview } from "./interview-cache";

const baseReport: ReviewReport = {
  id: "review-base",
  overallScore: 80,
  scenarioName: "综合面试",
  summary: "示例复盘",
  dimensionScores: [{ label: "知识准确性", score: 80, insight: "ok" }],
  weaknesses: ["项目量化"],
  suggestedAnswers: [],
  nextFocus: ["补量化指标"],
  issues: [],
};

describe("interview-cache", () => {
  let store: Record<string, string>;

  beforeEach(() => {
    store = {};
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => (key in store ? store[key] : null),
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
      removeItem: (key: string) => {
        delete store[key];
      },
      key: (index: number) => Object.keys(store)[index] ?? null,
      get length() {
        return Object.keys(store).length;
      },
    });
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => (key in store ? store[key] : null),
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
      removeItem: (key: string) => {
        delete store[key];
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe("saveCachedReview + readCachedReview round-trip", () => {
    it("保存后能读回完整 ReviewReport", () => {
      saveCachedReview(baseReport);
      const loaded = readCachedReview(baseReport.id);
      expect(loaded).not.toBeNull();
      expect(loaded?.id).toBe(baseReport.id);
      expect(loaded?.overallScore).toBe(80);
      expect(loaded?.weaknesses).toEqual(["项目量化"]);
    });

    it("未保存时 readCachedReview 返回 null", () => {
      expect(readCachedReview("missing-id")).toBeNull();
    });
  });

  describe("listCachedReviews", () => {
    it("没有缓存时返回空数组", () => {
      expect(listCachedReviews()).toEqual([]);
    });

    it("返回所有缓存的 review", () => {
      saveCachedReview({ ...baseReport, id: "review-a" });
      saveCachedReview({ ...baseReport, id: "review-b" });

      const list = listCachedReviews();
      expect(list).toHaveLength(2);
      const ids = list.map((r) => r.id).sort();
      expect(ids).toEqual(["review-a", "review-b"]);
    });

    it("按保存时间倒序排列(最新的在前)", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-28T10:00:00.000Z"));
      saveCachedReview({ ...baseReport, id: "review-old" });

      vi.setSystemTime(new Date("2026-06-28T20:00:00.000Z"));
      saveCachedReview({ ...baseReport, id: "review-new" });

      const list = listCachedReviews();
      expect(list).toHaveLength(2);
      expect(list[0].id).toBe("review-new");
      expect(list[1].id).toBe("review-old");
    });

    it("同一 id 多次保存只保留最新一条", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-28T10:00:00.000Z"));
      saveCachedReview({ ...baseReport, id: "review-dup", overallScore: 60 });

      vi.setSystemTime(new Date("2026-06-28T20:00:00.000Z"));
      saveCachedReview({ ...baseReport, id: "review-dup", overallScore: 90 });

      const list = listCachedReviews();
      expect(list).toHaveLength(1);
      expect(list[0].overallScore).toBe(90);
    });

    it("跳过损坏的存储条目", () => {
      store["offercoach:review:bad"] = "{not valid json";
      saveCachedReview({ ...baseReport, id: "review-good" });

      const list = listCachedReviews();
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe("review-good");
    });

    it("忽略非 review 前缀的 key", () => {
      store["offercoach:session:s1"] = JSON.stringify({ foo: 1 });
      store["other-key"] = "random";
      saveCachedReview({ ...baseReport, id: "review-only" });

      const list = listCachedReviews();
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe("review-only");
    });

    it("返回的是 ReviewReport 数组(包含 weaknesses/nextFocus 等字段)", () => {
      saveCachedReview(baseReport);
      const list = listCachedReviews();
      expect(list[0].weaknesses).toEqual(["项目量化"]);
      expect(list[0].nextFocus).toEqual(["补量化指标"]);
    });
  });
});
