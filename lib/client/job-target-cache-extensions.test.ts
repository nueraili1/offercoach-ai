import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parsedJDExample } from "@/lib/mocks/data";
import type { JobTargetParseResult } from "@/types";

import {
  clearJobTargetAnalysis,
  clearJobTargetDraft,
  loadJobTargetAnalysis,
  loadJobTargetDraft,
  saveJobTargetAnalysis,
  saveJobTargetDraft,
} from "./job-target-cache";

describe("job-target-cache 新增字段", () => {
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
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("PersistedJobTargetAnalysis 新增 inputSource / ocrText", () => {
    it("保存 inputSource=ocr-image 后能加载回来", () => {
      const result: JobTargetParseResult = { ...parsedJDExample, isMockFallback: false };
      saveJobTargetAnalysis({
        jobTargetId: "jt-1",
        packId: "pack-1",
        jdText: "OCR 出来的文本",
        result,
        createdAt: "2026-06-29T10:00:00.000Z",
        inputSource: "ocr-image",
        ocrText: "OCR 出来的文本",
      });

      const loaded = loadJobTargetAnalysis();
      expect(loaded?.inputSource).toBe("ocr-image");
      expect(loaded?.ocrText).toBe("OCR 出来的文本");
    });

    it("旧缓存(无新字段)加载时 inputSource 默认为 jd-text", () => {
      // 模拟旧版本写入的数据,不含新字段
      const store = localStorage as unknown as { setItem: (k: string, v: string) => void };
      store.setItem(
        "offercoach:job-target-analysis",
        JSON.stringify({
          jobTargetId: "jt-old",
          packId: "pack-old",
          jdText: "旧 JD",
          result: { ...parsedJDExample },
          createdAt: "2026-06-01T00:00:00.000Z",
        }),
      );

      const loaded = loadJobTargetAnalysis();
      expect(loaded).not.toBeNull();
      expect(loaded?.inputSource).toBe("jd-text");
      expect(loaded?.ocrText).toBeUndefined();
    });
  });

  describe("JobTargetDraft 输入草稿缓存", () => {
    it("saveJobTargetDraft + loadJobTargetDraft round-trip", () => {
      saveJobTargetDraft({
        inputSource: "ocr-image",
        jdText: "草稿文本",
        ocrText: "OCR 文本",
        savedAt: "2026-06-29T10:00:00.000Z",
      });

      const draft = loadJobTargetDraft();
      expect(draft).not.toBeNull();
      expect(draft?.inputSource).toBe("ocr-image");
      expect(draft?.jdText).toBe("草稿文本");
      expect(draft?.ocrText).toBe("OCR 文本");
    });

    it("没保存过时 loadJobTargetDraft 返回 null", () => {
      expect(loadJobTargetDraft()).toBeNull();
    });

    it("clearJobTargetDraft 后加载返回 null", () => {
      saveJobTargetDraft({
        inputSource: "jd-text",
        jdText: "x",
        savedAt: "2026-06-29T10:00:00.000Z",
      });
      expect(loadJobTargetDraft()).not.toBeNull();
      clearJobTargetDraft();
      expect(loadJobTargetDraft()).toBeNull();
    });

    it("clearJobTargetAnalysis 不影响 draft", () => {
      saveJobTargetDraft({
        inputSource: "jd-text",
        jdText: "x",
        savedAt: "2026-06-29T10:00:00.000Z",
      });
      clearJobTargetAnalysis();
      expect(loadJobTargetDraft()).not.toBeNull();
    });
  });
});
