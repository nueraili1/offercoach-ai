import { describe, expect, it } from "vitest";

import { parsedJDExample } from "@/lib/mocks/data";
import type { JobTargetParseResult, ScenarioId } from "@/types";

import { buildRagContext, retrieveKnowledgeHints } from "./retrieval";

function makeJD(overrides: Partial<JobTargetParseResult> = {}): JobTargetParseResult {
  return { ...parsedJDExample, isMockFallback: false, ...overrides };
}

describe("retrieveKnowledgeHints(真实检索)", () => {
  it("后端岗位召回 Redis/MySQL 相关知识文档", async () => {
    const result = await retrieveKnowledgeHints({
      keywords: ["Redis", "MySQL", "Spring Boot"],
      practiceTopics: ["Redis 缓存", "MySQL 慢查询"],
      direction: "后端",
      focusAreas: ["缓存", "数据库"],
    });
    expect(result.retrievedDocs.length).toBeGreaterThan(0);
    const titles = result.retrievedDocs.map((d) => d.title + d.topic).join("");
    expect(titles.includes("Redis") || titles.includes("缓存")).toBe(true);
    expect(titles.includes("MySQL") || titles.includes("数据库")).toBe(true);
  });

  it("前端岗位召回 React/渲染相关知识文档", async () => {
    const result = await retrieveKnowledgeHints({
      keywords: ["React", "TypeScript", "性能优化"],
      practiceTopics: ["React 重渲染", "浏览器渲染"],
      direction: "前端",
      focusAreas: ["渲染", "性能"],
    });
    expect(result.retrievedDocs.length).toBeGreaterThan(0);
    const titles = result.retrievedDocs.map((d) => d.title + d.topic).join("");
    expect(titles.includes("React") || titles.includes("渲染")).toBe(true);
  });

  it("AI 应用岗位召回 RAG/Agent 相关知识文档", async () => {
    const result = await retrieveKnowledgeHints({
      keywords: ["RAG", "Agent", "LangChain"],
      practiceTopics: ["RAG 检索评测", "Agent 工具调用"],
      direction: "AI 应用",
      focusAreas: ["RAG", "Agent"],
    });
    expect(result.retrievedDocs.length).toBeGreaterThan(0);
    const titles = result.retrievedDocs.map((d) => d.title + d.topic).join("");
    expect(titles.includes("RAG") || titles.includes("Agent")).toBe(true);
  });

  it("retrievedDocs 每条包含 score 和 matchedBy", async () => {
    const result = await retrieveKnowledgeHints({
      keywords: ["Redis"],
      practiceTopics: [],
      direction: "后端",
      focusAreas: ["缓存"],
    });
    for (const doc of result.retrievedDocs) {
      expect(typeof doc.score).toBe("number");
      expect(doc.score).toBeGreaterThan(0);
      expect(Array.isArray(doc.matchedBy)).toBe(true);
      expect(doc.matchedBy.length).toBeGreaterThan(0);
    }
  });

  it("hints 和 retrievedDocs 数量一致(hints 是 retrievedDocs 的精简版)", async () => {
    const result = await retrieveKnowledgeHints({
      keywords: ["Redis", "MySQL"],
      practiceTopics: ["缓存"],
      direction: "后端",
      focusAreas: ["缓存"],
    });
    expect(result.hints.length).toBe(result.retrievedDocs.length);
  });

  it("queries 包含关键词和 practiceTopics", async () => {
    const result = await retrieveKnowledgeHints({
      keywords: ["Redis", "MySQL"],
      practiceTopics: ["缓存三件套"],
      direction: "后端",
      focusAreas: [],
    });
    expect(result.queries.some((q) => q.includes("Redis"))).toBe(true);
    expect(result.queries.some((q) => q.includes("MySQL"))).toBe(true);
    expect(result.queries.some((q) => q.includes("缓存"))).toBe(true);
  });
});

describe("buildRagContext", () => {
  it("返回完整 ragContext:knowledgeHints + retrievedDocs + queries + sourceCandidates + relatedConcepts", async () => {
    const ctx = await buildRagContext(
      makeJD({
        direction: "后端",
        keywords: ["Redis", "MySQL"],
        practiceTopics: ["Redis 缓存"],
        focusAreas: ["缓存", "数据库"],
        suggestedScenarios: ["backend-intern" as ScenarioId],
      }),
    );
    expect(ctx.knowledgeHints.length).toBeGreaterThan(0);
    expect(ctx.retrievedDocs.length).toBeGreaterThan(0);
    expect(ctx.retrievalQueries.length).toBeGreaterThan(0);
    expect(ctx.sourceCandidates.length).toBeGreaterThan(0);
    expect(ctx.relatedConcepts.length).toBeGreaterThan(0);
  });

  it("sourceCandidates 是 retrievedDocs 的 id 列表", async () => {
    const ctx = await buildRagContext(
      makeJD({
        direction: "后端",
        keywords: ["Redis"],
        practiceTopics: [],
        focusAreas: ["缓存"],
      }),
    );
    expect(ctx.sourceCandidates).toEqual(ctx.retrievedDocs.map((d) => d.id));
  });

  it("retrievedDocs 按 score 降序", async () => {
    const ctx = await buildRagContext(
      makeJD({
        direction: "后端",
        keywords: ["Redis", "MySQL", "Spring Boot", "高并发"],
        practiceTopics: ["Redis 缓存", "MySQL 慢查询", "高并发系统"],
        focusAreas: ["缓存", "数据库", "高并发"],
      }),
    );
    for (let i = 1; i < ctx.retrievedDocs.length; i++) {
      expect(ctx.retrievedDocs[i - 1].score).toBeGreaterThanOrEqual(ctx.retrievedDocs[i].score);
    }
  });
});

// ============================================================
// RAG 检索吃语言维度 v1:同 direction 换 language,排序结果真的不同
// ============================================================
describe("RAG 检索吃语言维度 v1 - 透传 + 排序差异", () => {
  it("buildRagContext 把 parsed.primaryLanguage 透传进检索链路", async () => {
    const ctx = await buildRagContext(
      makeJD({
        direction: "后端",
        keywords: ["Redis", "MySQL", "Spring Boot"],
        practiceTopics: ["Redis 缓存", "MySQL 慢查询"],
        focusAreas: ["缓存", "数据库"],
        primaryLanguage: "java",
      }),
    );
    expect(ctx.retrievedDocs.length).toBeGreaterThan(0);
    // 至少有一条 doc 的 matchedBy 包含 language(language affinity 命中)
    const hasLangMatch = ctx.retrievedDocs.some((d) => d.matchedBy.includes("language"));
    expect(hasLangMatch).toBe(true);
  });

  it("primaryLanguage=null 不崩,走稳定通用检索", async () => {
    const ctx = await buildRagContext(
      makeJD({
        direction: "后端",
        keywords: ["Redis", "MySQL"],
        practiceTopics: ["Redis 缓存"],
        focusAreas: ["缓存"],
        primaryLanguage: null,
      }),
    );
    expect(ctx.retrievedDocs.length).toBeGreaterThan(0);
    // null 时不应有 language matchedBy
    for (const doc of ctx.retrievedDocs) {
      expect(doc.matchedBy).not.toContain("language");
    }
  });

  it("primaryLanguage=generic 不崩,走稳定通用检索", async () => {
    const ctx = await buildRagContext(
      makeJD({
        direction: "前端",
        keywords: ["React", "TypeScript"],
        practiceTopics: ["React 重渲染"],
        focusAreas: ["渲染"],
        primaryLanguage: "generic",
      }),
    );
    expect(ctx.retrievedDocs.length).toBeGreaterThan(0);
    // generic 时不应有 language matchedBy
    for (const doc of ctx.retrievedDocs) {
      expect(doc.matchedBy).not.toContain("language");
    }
  });

  it("backend + java:retrievalQueries 里包含 Java 生态词", async () => {
    const result = await retrieveKnowledgeHints({
      keywords: ["Redis", "MySQL"],
      practiceTopics: ["Redis 缓存"],
      direction: "后端",
      focusAreas: ["缓存"],
      primaryLanguage: "java",
    });
    // queries 里至少有一个是 java 生态词(spring/jvm/mybatis...)
    const javaEcoWords = ["spring", "jvm", "mybatis", "maven"];
    const hasJavaEco = result.queries.some((q) =>
      javaEcoWords.some((w) => q.toLowerCase().includes(w)),
    );
    expect(hasJavaEco).toBe(true);
  });

  it("同 direction 下 java 和 python 的 retrievedDocs 排序结果不同", async () => {
    const baseRequest = {
      keywords: ["Redis", "MySQL", "Spring Boot", "FastAPI"],
      practiceTopics: ["Redis 缓存", "MySQL 慢查询"],
      direction: "后端",
      focusAreas: ["缓存", "数据库"],
    };

    const javaResult = await retrieveKnowledgeHints({
      ...baseRequest,
      primaryLanguage: "java",
    });
    const pythonResult = await retrieveKnowledgeHints({
      ...baseRequest,
      primaryLanguage: "python",
    });

    expect(javaResult.retrievedDocs.length).toBeGreaterThan(0);
    expect(pythonResult.retrievedDocs.length).toBeGreaterThan(0);

    // java 结果里至少有一条命中 language affinity
    const javaHasLang = javaResult.retrievedDocs.some((d) => d.matchedBy.includes("language"));
    expect(javaHasLang).toBe(true);

    // 两份结果的 top-1 id 可能不同(java 会把 Spring Boot / JVM doc 推上去)
    // 关键断言:排序结果"真的不同"(至少 top-1 不同 OR top-3 集合不同)
    const javaTopIds = javaResult.retrievedDocs.slice(0, 3).map((d) => d.id);
    const pythonTopIds = pythonResult.retrievedDocs.slice(0, 3).map((d) => d.id);
    const top1Different = javaResult.retrievedDocs[0].id !== pythonResult.retrievedDocs[0].id;
    const top3Different = JSON.stringify(javaTopIds) !== JSON.stringify(pythonTopIds);
    expect(top1Different || top3Different).toBe(true);
  });

  it("同 direction 下 python 和 go 的 retrievedDocs 排序结果不同", async () => {
    const baseRequest = {
      keywords: ["Redis", "MySQL", "Spring Boot", "goroutine"],
      practiceTopics: ["Redis 缓存"],
      direction: "后端",
      focusAreas: ["缓存"],
    };

    const pythonResult = await retrieveKnowledgeHints({
      ...baseRequest,
      primaryLanguage: "python",
    });
    const goResult = await retrieveKnowledgeHints({
      ...baseRequest,
      primaryLanguage: "go",
    });

    expect(pythonResult.retrievedDocs.length).toBeGreaterThan(0);
    expect(goResult.retrievedDocs.length).toBeGreaterThan(0);

    // 排序结果不同
    const pythonTopIds = pythonResult.retrievedDocs.slice(0, 3).map((d) => d.id);
    const goTopIds = goResult.retrievedDocs.slice(0, 3).map((d) => d.id);
    const top1Different = pythonResult.retrievedDocs[0].id !== goResult.retrievedDocs[0].id;
    const top3Different = JSON.stringify(pythonTopIds) !== JSON.stringify(goTopIds);
    expect(top1Different || top3Different).toBe(true);
  });

  it("generic/null 时仍有稳定结果,不报错", async () => {
    const baseRequest = {
      keywords: ["Redis", "MySQL"],
      practiceTopics: ["Redis 缓存"],
      direction: "后端",
      focusAreas: ["缓存"],
    };

    const genericResult = await retrieveKnowledgeHints({
      ...baseRequest,
      primaryLanguage: "generic",
    });
    const nullResult = await retrieveKnowledgeHints({
      ...baseRequest,
      primaryLanguage: null,
    });

    expect(genericResult.retrievedDocs.length).toBeGreaterThan(0);
    expect(nullResult.retrievedDocs.length).toBeGreaterThan(0);
    // generic 和 null 结果应一致(都不走 language affinity)
    expect(genericResult.retrievedDocs.map((d) => d.id)).toEqual(
      nullResult.retrievedDocs.map((d) => d.id),
    );
  });

  it("whyRelevant 在 language 命中时包含主语言提示", async () => {
    const result = await retrieveKnowledgeHints({
      keywords: ["Redis", "MySQL", "Spring Boot"],
      practiceTopics: ["Redis 缓存"],
      direction: "后端",
      focusAreas: ["缓存"],
      primaryLanguage: "java",
    });
    // 至少有一条 hint 的 whyRelevant 提到主语言
    const hasLangHint = result.hints.some((h) => h.whyRelevant.includes("主语言"));
    expect(hasLangHint).toBe(true);
  });
});
