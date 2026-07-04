import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parsedJDExample } from "@/lib/mocks/data";
import type { JobTargetWorkbenchResult } from "@/types";

import {
  clearAllJobTargetCache,
  clearJobTargetWorkbench,
  loadJobTargetWorkbench,
  saveJobTargetWorkbench,
} from "./job-target-cache";

function buildWorkbench(overrides: Partial<JobTargetWorkbenchResult> = {}): JobTargetWorkbenchResult {
  return {
    jobTargetId: "jt-1",
    packId: "pack-1",
    sourceType: "jd-text",
    rawInput: "示例 JD",
    ocrText: undefined,
    normalizedText: "示例 JD",
    parsed: { ...parsedJDExample, isMockFallback: false },
    trainingPlan: {
      warmupPlan: { title: "warmup", duration: "15 分钟", description: "x", href: "/a" },
      mockInterviewPlan: { title: "mock", duration: "25 分钟", description: "x", href: "/b" },
      pressureInterviewPlan: { title: "pressure", duration: "10 分钟", description: "x", href: "/c" },
    },
    questionPack: {
      id: "pack-1",
      company: "某公司",
      roleTitle: "后端开发实习生",
      direction: "后端",
      questions: [],
      createdAt: "2026-06-29T10:00:00.000Z",
    },
    interviewContext: {
      scenarioId: "backend-intern",
      roleTitle: "后端开发实习生",
      company: "某公司",
      direction: "后端",
      focusAreas: ["Redis"],
      preferredOpeningTopics: ["Redis"],
      expectedDepth: "项目落地",
      contextSummary: "x",
    },
    pressureContext: {
      pressureTargets: ["项目深度"],
      likelyWeaknesses: ["量化"],
      followupDirections: ["缓存方案"],
      escalationStyle: "先肯定再追问",
    },
    ragContext: {
      knowledgeHints: [],
      retrievedDocs: [],
      retrievalQueries: [],
      sourceCandidates: [],
      relatedConcepts: [],
    },
    createdAt: "2026-06-29T10:00:00.000Z",
    ...overrides,
  };
}

describe("job-target-workbench 缓存", () => {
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

  it("saveJobTargetWorkbench + loadJobTargetWorkbench round-trip 保留完整结构", () => {
    const wb = buildWorkbench();
    saveJobTargetWorkbench(wb);
    const loaded = loadJobTargetWorkbench();
    expect(loaded).not.toBeNull();
    expect(loaded?.jobTargetId).toBe("jt-1");
    expect(loaded?.trainingPlan.mockInterviewPlan.title).toBe("mock");
    expect(loaded?.questionPack.roleTitle).toBe("后端开发实习生");
    expect(loaded?.interviewContext.focusAreas).toEqual(["Redis"]);
    expect(loaded?.pressureContext.pressureTargets).toEqual(["项目深度"]);
    expect(loaded?.ragContext.knowledgeHints).toEqual([]);
  });

  it("RAG v1:retrievedDocs 在缓存 round-trip 后完整保留(刷新不丢)", () => {
    const wb = buildWorkbench({
      ragContext: {
        knowledgeHints: [],
        retrievedDocs: [
          {
            id: "backend-redis-cache-001",
            title: "Redis 缓存穿透、击穿、雪崩",
            direction: "backend",
            topic: "缓存",
            tags: ["Redis", "缓存"],
            summary: "后端面试高频知识点。",
            keyPoints: ["穿透的定义与解决方案", "击穿的定义与解决方案"],
            commonPitfalls: ["只能背定义,讲不出业务场景"],
            interviewQuestions: ["Redis 缓存穿透、击穿、雪崩分别是什么?"],
            difficulty: "high-frequency",
            score: 20,
            matchedBy: ["direction", "title", "tags", "keywords"],
          },
        ],
        retrievalQueries: ["Redis"],
        sourceCandidates: ["backend-redis-cache-001"],
        relatedConcepts: ["Redis"],
      },
    });
    saveJobTargetWorkbench(wb);
    const loaded = loadJobTargetWorkbench();
    expect(loaded).not.toBeNull();
    expect(loaded?.ragContext.retrievedDocs.length).toBe(1);
    expect(loaded?.ragContext.retrievedDocs[0].id).toBe("backend-redis-cache-001");
    expect(loaded?.ragContext.retrievedDocs[0].title).toContain("Redis 缓存");
    expect(loaded?.ragContext.retrievedDocs[0].keyPoints).toContain("穿透的定义与解决方案");
    expect(loaded?.ragContext.retrievedDocs[0].commonPitfalls).toContain("只能背定义,讲不出业务场景");
    expect(loaded?.ragContext.retrievedDocs[0].score).toBe(20);
    expect(loaded?.ragContext.retrievedDocs[0].matchedBy).toContain("direction");
    expect(loaded?.ragContext.sourceCandidates).toEqual(["backend-redis-cache-001"]);
  });

  it("RAG v1:旧缓存无 retrievedDocs 字段时,load 仍兼容(返回 undefined)", () => {
    // 模拟旧版本缓存:ragContext 没有 retrievedDocs
    vi.stubGlobal("localStorage", {
      getItem: () =>
        JSON.stringify({
          jobTargetId: "jt-old",
          packId: "pack-old",
          sourceType: "jd-text",
          rawInput: "x",
          normalizedText: "x",
          parsed: { ...parsedJDExample, isMockFallback: false },
          trainingPlan: {
            warmupPlan: { title: "warmup", duration: "15 分钟", description: "x", href: "/a" },
            mockInterviewPlan: { title: "mock", duration: "25 分钟", description: "x", href: "/b" },
            pressureInterviewPlan: { title: "pressure", duration: "10 分钟", description: "x", href: "/c" },
          },
          questionPack: {
            id: "pack-old",
            company: "x",
            roleTitle: "x",
            direction: "后端",
            questions: [],
            createdAt: "2026-06-29T10:00:00.000Z",
          },
          interviewContext: {
            scenarioId: "backend-intern",
            roleTitle: "x",
            company: "x",
            direction: "后端",
            focusAreas: [],
            preferredOpeningTopics: [],
            expectedDepth: "x",
            contextSummary: "x",
          },
          pressureContext: {
            pressureTargets: [],
            likelyWeaknesses: [],
            followupDirections: [],
            escalationStyle: "x",
          },
          ragContext: {
            // 旧缓存没有 retrievedDocs
            knowledgeHints: [],
            retrievalQueries: [],
            sourceCandidates: [],
            relatedConcepts: [],
          },
          createdAt: "2026-06-29T10:00:00.000Z",
        }),
      setItem: () => {},
      removeItem: () => {},
    });
    const loaded = loadJobTargetWorkbench();
    expect(loaded).not.toBeNull();
    // 旧缓存没有 retrievedDocs,load 后该字段为 undefined(消费方需 ?? [] 兜底)
    expect(loaded?.ragContext.retrievedDocs).toBeUndefined();
  });

  it("没保存过时 loadJobTargetWorkbench 返回 null", () => {
    expect(loadJobTargetWorkbench()).toBeNull();
  });

  it("clearJobTargetWorkbench 后加载返回 null", () => {
    saveJobTargetWorkbench(buildWorkbench());
    expect(loadJobTargetWorkbench()).not.toBeNull();
    clearJobTargetWorkbench();
    expect(loadJobTargetWorkbench()).toBeNull();
  });

  it("localStorage 抛错时 save 不抛出,load 返回 null", () => {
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

    expect(() => saveJobTargetWorkbench(buildWorkbench())).not.toThrow();
    expect(loadJobTargetWorkbench()).toBeNull();
  });

  it("localStorage 数据损坏时 load 返回 null", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => "not-json",
      setItem: () => {},
      removeItem: () => {},
    });
    expect(loadJobTargetWorkbench()).toBeNull();
  });

  it("缺少关键字段时 load 返回 null(避免脏数据)", () => {
    vi.stubGlobal("localStorage", {
      getItem: () =>
        JSON.stringify({
          jobTargetId: "jt-1",
          packId: "pack-1",
          // 缺少 trainingPlan / questionPack 等
        }),
      setItem: () => {},
      removeItem: () => {},
    });
    expect(loadJobTargetWorkbench()).toBeNull();
  });

  it("clearAllJobTargetCache 同时清空 workbench", () => {
    saveJobTargetWorkbench(buildWorkbench());
    expect(loadJobTargetWorkbench()).not.toBeNull();
    clearAllJobTargetCache();
    expect(loadJobTargetWorkbench()).toBeNull();
  });
});
