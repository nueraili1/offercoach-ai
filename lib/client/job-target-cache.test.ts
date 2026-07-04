import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parsedJDExample } from "@/lib/mocks/data";
import type { JobTargetParseResult } from "@/types";

import {
  clearJobTargetAnalysis,
  createJobTargetId,
  loadJobTargetAnalysis,
  saveJobTargetAnalysis,
} from "./job-target-cache";

describe("job-target-cache", () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => (key in store ? store[key] : null),
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
      removeItem: (key: string) => {
        delete store[key];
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
  });

  describe("createJobTargetId", () => {
    it("生成带前缀的唯一 id", () => {
      const id = createJobTargetId();
      expect(id).toMatch(/^jt-\d+/);
    });

    it("多次调用返回不同 id", () => {
      const a = createJobTargetId();
      const b = createJobTargetId();
      expect(a).not.toBe(b);
    });
  });

  describe("saveJobTargetAnalysis + loadJobTargetAnalysis", () => {
    it("保存后能加载回来，所有字段保留", () => {
      const result: JobTargetParseResult = { ...parsedJDExample, isMockFallback: false };
      const jobTargetId = createJobTargetId();
      const packId = `pack-${jobTargetId}`;

      saveJobTargetAnalysis({
        jobTargetId,
        packId,
        jdText: "示例 JD 文本",
        result,
        createdAt: "2026-06-28T10:00:00.000Z",
      });

      const loaded = loadJobTargetAnalysis();
      expect(loaded).not.toBeNull();
      expect(loaded?.jobTargetId).toBe(jobTargetId);
      expect(loaded?.packId).toBe(packId);
      expect(loaded?.jdText).toBe("示例 JD 文本");
      expect(loaded?.result.company).toBe(result.company);
      expect(loaded?.createdAt).toBe("2026-06-28T10:00:00.000Z");
    });

    it("没保存过时加载返回 null", () => {
      expect(loadJobTargetAnalysis()).toBeNull();
    });

    it("clearJobTargetAnalysis 后加载返回 null", () => {
      const result: JobTargetParseResult = { ...parsedJDExample, isMockFallback: false };
      saveJobTargetAnalysis({
        jobTargetId: createJobTargetId(),
        packId: "pack-x",
        jdText: "示例",
        result,
        createdAt: "2026-06-28T10:00:00.000Z",
      });

      expect(loadJobTargetAnalysis()).not.toBeNull();
      clearJobTargetAnalysis();
      expect(loadJobTargetAnalysis()).toBeNull();
    });

    it("覆盖保存时只保留最新一条", () => {
      const result: JobTargetParseResult = { ...parsedJDExample, isMockFallback: false };
      saveJobTargetAnalysis({
        jobTargetId: "jt-old",
        packId: "pack-old",
        jdText: "旧 JD",
        result,
        createdAt: "2026-06-27T10:00:00.000Z",
      });
      saveJobTargetAnalysis({
        jobTargetId: "jt-new",
        packId: "pack-new",
        jdText: "新 JD",
        result,
        createdAt: "2026-06-28T10:00:00.000Z",
      });

      const loaded = loadJobTargetAnalysis();
      expect(loaded?.jobTargetId).toBe("jt-new");
      expect(loaded?.packId).toBe("pack-new");
      expect(loaded?.jdText).toBe("新 JD");
    });
  });

  describe("存储被禁用或损坏", () => {
    it("localStorage 抛错时 save 不抛出，load 返回 null", () => {
      vi.stubGlobal("localStorage", {
        getItem: () => {
          throw new Error("denied");
        },
        setItem: () => {
          throw new Error("denied");
        },
        removeItem: () => {
          throw new Error("denied");
        },
      });

      expect(() =>
        saveJobTargetAnalysis({
          jobTargetId: "jt-1",
          packId: "pack-1",
          jdText: "x",
          result: { ...parsedJDExample, isMockFallback: false },
          createdAt: "2026-06-28T10:00:00.000Z",
        }),
      ).not.toThrow();
      expect(loadJobTargetAnalysis()).toBeNull();
    });

    it("localStorage 中数据损坏时 load 返回 null", () => {
      vi.stubGlobal("localStorage", {
        getItem: () => "not-json",
        setItem: () => {},
        removeItem: () => {},
      });
      expect(loadJobTargetAnalysis()).toBeNull();
    });
  });
});
