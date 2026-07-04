import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearInterviewDraft,
  readInterviewDraft,
  saveInterviewDraft,
  type InterviewDraftParams,
} from "./interview-draft-cache";

const interviewParams: InterviewDraftParams = {
  kind: "interview",
  sessionId: "session-001",
  scenarioId: "backend-intern",
};

const pressureParams: InterviewDraftParams = {
  kind: "pressure",
  sessionId: "pressure-job-target",
};

describe("interview-draft-cache", () => {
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
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe("save + read round-trip", () => {
    it("save 后 read 能读回完整内容", () => {
      saveInterviewDraft({ ...interviewParams, input: "我做过一个 Spring Boot 项目" });
      const loaded = readInterviewDraft(interviewParams);
      expect(loaded).not.toBeNull();
      expect(loaded?.input).toBe("我做过一个 Spring Boot 项目");
      expect(loaded?.sessionId).toBe("session-001");
      expect(loaded?.scenarioId).toBe("backend-intern");
      expect(loaded?.kind).toBe("interview");
      expect(loaded?.updatedAt).toBeTruthy();
    });

    it("未保存时 read 返回 null", () => {
      expect(readInterviewDraft(interviewParams)).toBeNull();
    });

    it("保存空白内容时自动等价于 clear(不保留脏缓存)", () => {
      saveInterviewDraft({ ...interviewParams, input: "有内容" });
      expect(readInterviewDraft(interviewParams)?.input).toBe("有内容");

      saveInterviewDraft({ ...interviewParams, input: "   " });
      expect(readInterviewDraft(interviewParams)).toBeNull();
    });

    it("空字符串也会触发 clear", () => {
      saveInterviewDraft({ ...interviewParams, input: "有内容" });
      saveInterviewDraft({ ...interviewParams, input: "" });
      expect(readInterviewDraft(interviewParams)).toBeNull();
    });
  });

  describe("clear", () => {
    it("clear 后 read 为空", () => {
      saveInterviewDraft({ ...interviewParams, input: "草稿内容" });
      expect(readInterviewDraft(interviewParams)).not.toBeNull();

      clearInterviewDraft(interviewParams);
      expect(readInterviewDraft(interviewParams)).toBeNull();
    });

    it("clear 不存在的草稿不报错", () => {
      expect(() => clearInterviewDraft(interviewParams)).not.toThrow();
    });
  });

  describe("sessionId 隔离", () => {
    it("不同 sessionId 草稿不串", () => {
      saveInterviewDraft({
        kind: "interview",
        sessionId: "session-A",
        scenarioId: "backend-intern",
        input: "A 场景的回答",
      });
      saveInterviewDraft({
        kind: "interview",
        sessionId: "session-B",
        scenarioId: "backend-intern",
        input: "B 场景的回答",
      });

      expect(readInterviewDraft({ kind: "interview", sessionId: "session-A", scenarioId: "backend-intern" })?.input).toBe("A 场景的回答");
      expect(readInterviewDraft({ kind: "interview", sessionId: "session-B", scenarioId: "backend-intern" })?.input).toBe("B 场景的回答");
    });
  });

  describe("scenarioId 隔离", () => {
    it("同一 session 不同 scenario 草稿不串", () => {
      saveInterviewDraft({
        kind: "interview",
        sessionId: "session-001",
        scenarioId: "backend-intern",
        input: "后端回答",
      });
      saveInterviewDraft({
        kind: "interview",
        sessionId: "session-001",
        scenarioId: "ai-application",
        input: "AI 应用回答",
      });

      expect(readInterviewDraft({ kind: "interview", sessionId: "session-001", scenarioId: "backend-intern" })?.input).toBe("后端回答");
      expect(readInterviewDraft({ kind: "interview", sessionId: "session-001", scenarioId: "ai-application" })?.input).toBe("AI 应用回答");
    });

    it("scenarioId 缺省时用 default 兜底,不和其他 scenario 串", () => {
      saveInterviewDraft({
        kind: "interview",
        sessionId: "session-001",
        input: "无 scenario",
      });
      saveInterviewDraft({
        kind: "interview",
        sessionId: "session-001",
        scenarioId: "backend-intern",
        input: "有 scenario",
      });

      expect(readInterviewDraft({ kind: "interview", sessionId: "session-001" })?.input).toBe("无 scenario");
      expect(readInterviewDraft({ kind: "interview", sessionId: "session-001", scenarioId: "backend-intern" })?.input).toBe("有 scenario");
    });
  });

  describe("pressure 和 interview key 隔离", () => {
    it("pressure 草稿和 interview 草稿使用不同 key", () => {
      saveInterviewDraft({ ...interviewParams, input: "面试草稿" });
      saveInterviewDraft({ ...pressureParams, input: "压力追问草稿" });

      expect(readInterviewDraft(interviewParams)?.input).toBe("面试草稿");
      expect(readInterviewDraft(pressureParams)?.input).toBe("压力追问草稿");

      // 清掉一个不影响另一个
      clearInterviewDraft(interviewParams);
      expect(readInterviewDraft(interviewParams)).toBeNull();
      expect(readInterviewDraft(pressureParams)?.input).toBe("压力追问草稿");
    });

    it("pressure 不需要 scenarioId 也能正常工作", () => {
      saveInterviewDraft({ ...pressureParams, input: "压力回答" });
      const loaded = readInterviewDraft(pressureParams);
      expect(loaded?.input).toBe("压力回答");
      expect(loaded?.kind).toBe("pressure");
    });
  });

  describe("localStorage 不可用时不抛错", () => {
    it("localStorage 完全不可用时静默降级", () => {
      vi.unstubAllGlobals();

      expect(() => saveInterviewDraft({ ...interviewParams, input: "内容" })).not.toThrow();
      expect(readInterviewDraft(interviewParams)).toBeNull();
      expect(() => clearInterviewDraft(interviewParams)).not.toThrow();
    });

    it("localStorage 抛异常时不影响调用方", () => {
      vi.stubGlobal("localStorage", {
        getItem: () => {
          throw new Error("storage disabled");
        },
        setItem: () => {
          throw new Error("storage disabled");
        },
        removeItem: () => {
          throw new Error("storage disabled");
        },
      });

      expect(() => saveInterviewDraft({ ...interviewParams, input: "内容" })).not.toThrow();
      expect(() => readInterviewDraft(interviewParams)).not.toThrow();
      expect(() => clearInterviewDraft(interviewParams)).not.toThrow();
    });
  });

  describe("损坏 JSON 容错", () => {
    it("损坏 JSON 时返回 null 并清理坏数据", () => {
      const key = "offercoach:draft:interview:session:session-001:scenario:backend-intern";
      store[key] = "{not valid json";

      expect(readInterviewDraft(interviewParams)).toBeNull();
      // 坏数据已被清理
      expect(store[key]).toBeUndefined();
    });

    it("input 字段类型错误时返回 null 并清理", () => {
      const key = "offercoach:draft:interview:session:session-001:scenario:backend-intern";
      store[key] = JSON.stringify({ input: 123, updatedAt: "x" });

      expect(readInterviewDraft(interviewParams)).toBeNull();
      expect(store[key]).toBeUndefined();
    });

    it("null 值的 JSON 时返回 null 并清理", () => {
      const key = "offercoach:draft:interview:session:session-001:scenario:backend-intern";
      store[key] = "null";

      expect(readInterviewDraft(interviewParams)).toBeNull();
      expect(store[key]).toBeUndefined();
    });

    it("pressure 损坏数据也能被清理", () => {
      const key = "offercoach:draft:pressure:session:pressure-job-target";
      store[key] = "broken{";

      expect(readInterviewDraft(pressureParams)).toBeNull();
      expect(store[key]).toBeUndefined();
    });
  });

  describe("updatedAt 记录", () => {
    it("不同时间保存的草稿 updatedAt 不同", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-07-03T10:00:00.000Z"));
      saveInterviewDraft({ ...interviewParams, input: "第一次" });
      const first = readInterviewDraft(interviewParams);

      vi.setSystemTime(new Date("2026-07-03T20:00:00.000Z"));
      saveInterviewDraft({ ...interviewParams, input: "第二次" });
      const second = readInterviewDraft(interviewParams);

      expect(first?.updatedAt).toBe("2026-07-03T10:00:00.000Z");
      expect(second?.updatedAt).toBe("2026-07-03T20:00:00.000Z");
      expect(second?.input).toBe("第二次");
    });
  });
});
