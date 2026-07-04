import { describe, expect, it } from "vitest";

import { parsedJDExample } from "@/lib/mocks/data";
import type { JobTargetParseResult, ScenarioId } from "@/types";

import { buildRetrievalQueries, mockRetrieveKnowledgeHints } from "./job-target-retrieval";

function makeJD(overrides: Partial<JobTargetParseResult> = {}): JobTargetParseResult {
  return { ...parsedJDExample, isMockFallback: false, ...overrides };
}

describe("buildRetrievalQueries", () => {
  it("基于 keywords 生成检索 query", () => {
    const queries = buildRetrievalQueries(
      makeJD({ keywords: ["Redis", "MySQL", "微服务"] }),
    );
    expect(queries.length).toBeGreaterThan(0);
    expect(queries.some((q) => q.includes("Redis"))).toBe(true);
    expect(queries.some((q) => q.includes("MySQL"))).toBe(true);
  });

  it("基于 practiceTopics 生成检索 query", () => {
    const queries = buildRetrievalQueries(
      makeJD({
        keywords: [],
        practiceTopics: ["Redis 缓存三大问题", "MySQL 慢查询排查"],
      }),
    );
    expect(queries.some((q) => q.includes("Redis 缓存"))).toBe(true);
    expect(queries.some((q) => q.includes("MySQL 慢查询"))).toBe(true);
  });

  it("keywords 和 practiceTopics 都为空时返回空数组", () => {
    const queries = buildRetrievalQueries(makeJD({ keywords: [], practiceTopics: [] }));
    expect(queries).toEqual([]);
  });

  it("去重相同的 query", () => {
    const queries = buildRetrievalQueries(
      makeJD({
        keywords: ["Redis"],
        practiceTopics: ["Redis"],
      }),
    );
    const redisQueries = queries.filter((q) => q === "Redis");
    expect(redisQueries.length).toBe(1);
  });
});

describe("mockRetrieveKnowledgeHints", () => {
  it("返回的知识提示块包含 title / topic / whyRelevant / tags / retrievalQuery", () => {
    const hints = mockRetrieveKnowledgeHints(
      makeJD({ keywords: ["Redis", "MySQL"], practiceTopics: ["Redis 缓存"] }),
    );
    expect(hints.length).toBeGreaterThan(0);
    for (const hint of hints) {
      expect(typeof hint.id).toBe("string");
      expect(hint.id.length).toBeGreaterThan(0);
      expect(typeof hint.title).toBe("string");
      expect(hint.title.length).toBeGreaterThan(0);
      expect(typeof hint.topic).toBe("string");
      expect(typeof hint.whyRelevant).toBe("string");
      expect(Array.isArray(hint.tags)).toBe(true);
      expect(typeof hint.retrievalQuery).toBe("string");
    }
  });

  it("后端方向返回缓存/数据库/并发相关提示", () => {
    const hints = mockRetrieveKnowledgeHints(
      makeJD({
        direction: "后端",
        suggestedScenarios: ["backend-intern" as ScenarioId],
        keywords: ["Redis", "MySQL", "Spring Boot"],
        practiceTopics: ["Redis 缓存三大问题", "MySQL 慢查询排查"],
      }),
    );
    const titles = hints.map((h) => h.title + h.topic);
    expect(titles.some((t) => t.includes("Redis") || t.includes("缓存"))).toBe(true);
    expect(titles.some((t) => t.includes("MySQL") || t.includes("数据库"))).toBe(true);
  });

  it("前端方向返回渲染/性能相关提示", () => {
    const hints = mockRetrieveKnowledgeHints(
      makeJD({
        direction: "前端",
        suggestedScenarios: ["frontend-intern" as ScenarioId],
        keywords: ["React", "TypeScript", "性能优化"],
        practiceTopics: ["React 重渲染排查", "浏览器渲染"],
      }),
    );
    const titles = hints.map((h) => h.title + h.topic);
    expect(titles.some((t) => t.includes("React") || t.includes("渲染"))).toBe(true);
  });

  it("AI 应用方向返回 RAG/Agent 相关提示", () => {
    const hints = mockRetrieveKnowledgeHints(
      makeJD({
        direction: "AI 应用",
        suggestedScenarios: ["ai-application" as ScenarioId],
        keywords: ["RAG", "Agent", "LangChain"],
        practiceTopics: ["RAG 检索评测", "Agent 工具调用"],
      }),
    );
    const titles = hints.map((h) => h.title + h.topic);
    expect(titles.some((t) => t.includes("RAG") || t.includes("Agent"))).toBe(true);
  });

  it("返回数量在 3-8 之间", () => {
    const hints = mockRetrieveKnowledgeHints(
      makeJD({ keywords: ["Redis", "MySQL", "微服务", "高并发"] }),
    );
    expect(hints.length).toBeGreaterThanOrEqual(3);
    expect(hints.length).toBeLessThanOrEqual(8);
  });

  it("id 唯一", () => {
    const hints = mockRetrieveKnowledgeHints(
      makeJD({ keywords: ["Redis", "MySQL", "微服务"] }),
    );
    const ids = hints.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
