import { describe, expect, it } from "vitest";

import type { RetrievedKnowledgeDoc, ReviewReport } from "@/types";

import { linkWeaknessesToKnowledge, topMissingKnowledgeDocs } from "./review-rag-linking";

function buildDoc(overrides: Partial<RetrievedKnowledgeDoc> = {}): RetrievedKnowledgeDoc {
  return {
    id: "backend-redis-cache-001",
    title: "Redis 缓存穿透、击穿、雪崩",
    direction: "backend",
    topic: "缓存",
    tags: ["Redis", "缓存", "高并发"],
    summary: "后端面试高频知识点。",
    keyPoints: ["穿透的定义与解决方案", "击穿的定义与解决方案", "布隆过滤器拦截"],
    commonPitfalls: ["只能背定义,讲不出业务场景", "分不清布隆过滤器和互斥锁"],
    interviewQuestions: ["Redis 缓存穿透怎么解决?"],
    difficulty: "high-frequency",
    score: 20,
    matchedBy: ["direction", "title", "tags", "keywords"],
    ...overrides,
  };
}

function buildReport(overrides: Partial<ReviewReport> = {}): ReviewReport {
  return {
    id: "review-1",
    overallScore: 70,
    scenarioName: "后端实习",
    summary: "整体基础不错,但缓存部分讲得不够深。",
    dimensionScores: [],
    weaknesses: ["缓存穿透讲不出业务场景", "Redis 布隆过滤器原理不清楚"],
    suggestedAnswers: [],
    nextFocus: ["补强 Redis 缓存一致性", "深入理解布隆过滤器"],
    issues: [
      {
        title: "缓存击穿方案不完整",
        detail: "只讲了互斥锁,没讲热点 key 永不过期方案",
        suggestion: "结合业务场景讲两种方案的取舍",
      },
    ],
    ...overrides,
  };
}

describe("review-rag-linking", () => {
  describe("linkWeaknessesToKnowledge", () => {
    it("weakness 文本命中 doc.title 时返回该 doc", () => {
      const docs = [buildDoc()];
      const report = buildReport({
        weaknesses: ["Redis 缓存穿透、击穿、雪崩这块讲得不好"],
      });
      const result = linkWeaknessesToKnowledge(report, docs);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("backend-redis-cache-001");
    });

    it("weakness 文本命中 doc.topic 时返回该 doc", () => {
      const docs = [buildDoc()];
      const report = buildReport({
        weaknesses: ["缓存这块讲得不够深"],
      });
      const result = linkWeaknessesToKnowledge(report, docs);
      expect(result).toHaveLength(1);
      expect(result[0].topic).toBe("缓存");
    });

    it("weakness 文本命中 doc.tags 时返回该 doc", () => {
      const docs = [buildDoc()];
      const report = buildReport({
        weaknesses: ["Redis 相关问题答得不好"],
      });
      const result = linkWeaknessesToKnowledge(report, docs);
      expect(result).toHaveLength(1);
      expect(result[0].tags).toContain("Redis");
    });

    it("issues.title 和 issues.detail 也参与匹配", () => {
      const docs = [buildDoc()];
      const report = buildReport({
        weaknesses: [],
        issues: [
          {
            title: "缓存击穿方案不完整",
            detail: "只讲了互斥锁,没讲热点 key 永不过期方案",
            suggestion: "结合业务场景讲两种方案的取舍",
          },
        ],
      });
      const result = linkWeaknessesToKnowledge(report, docs);
      expect(result).toHaveLength(1);
      expect(result[0].topic).toBe("缓存");
    });

    it("nextFocus 也参与匹配", () => {
      const docs = [buildDoc()];
      const report = buildReport({
        weaknesses: [],
        nextFocus: ["补强 Redis 缓存一致性"],
      });
      const result = linkWeaknessesToKnowledge(report, docs);
      expect(result).toHaveLength(1);
      expect(result[0].tags).toContain("Redis");
    });

    it("多个 weakness 命中同一 doc 时去重", () => {
      const docs = [buildDoc()];
      const report = buildReport({
        weaknesses: ["Redis 缓存穿透不会", "布隆过滤器不懂", "缓存雪崩讲不出"],
      });
      const result = linkWeaknessesToKnowledge(report, docs);
      expect(result).toHaveLength(1);
    });

    it("无任何命中时返回空数组(由上层兜底)", () => {
      const docs = [buildDoc()];
      const report = buildReport({
        weaknesses: ["前端 React 问题"],
        nextFocus: ["补强前端"],
        issues: [],
      });
      const result = linkWeaknessesToKnowledge(report, docs);
      expect(result).toEqual([]);
    });

    it("docs 为空数组时返回空数组", () => {
      const report = buildReport();
      const result = linkWeaknessesToKnowledge(report, []);
      expect(result).toEqual([]);
    });
  });

  describe("topMissingKnowledgeDocs", () => {
    it("有命中时返回命中的 docs(top N)", () => {
      const docs = [
        buildDoc({ id: "doc-1", title: "Redis 缓存" }),
        buildDoc({
          id: "doc-2",
          title: "MySQL 索引设计",
          topic: "数据库索引",
          tags: ["MySQL", "索引"],
        }),
      ];
      const report = buildReport({
        weaknesses: ["Redis 缓存不会"],
        nextFocus: [],
        issues: [],
      });
      const result = topMissingKnowledgeDocs(report, docs, 3);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("doc-1");
    });

    it("无命中时兜底返回前 2 条 retrievedDocs", () => {
      const docs = [
        buildDoc({ id: "doc-1", title: "Redis 缓存", topic: "缓存", tags: ["Redis"] }),
        buildDoc({
          id: "doc-2",
          title: "MySQL 索引",
          topic: "数据库索引",
          tags: ["MySQL"],
        }),
        buildDoc({
          id: "doc-3",
          title: "React Hooks",
          topic: "前端框架",
          tags: ["React"],
        }),
      ];
      const report = buildReport({
        weaknesses: ["完全无关的内容"],
        nextFocus: [],
        issues: [],
      });
      const result = topMissingKnowledgeDocs(report, docs, 3);
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("doc-1");
      expect(result[1].id).toBe("doc-2");
    });

    it("docs 不足 2 条时兜底返回全部", () => {
      const docs = [buildDoc({ id: "only" })];
      const report = buildReport({
        weaknesses: ["无关内容"],
        nextFocus: [],
        issues: [],
      });
      const result = topMissingKnowledgeDocs(report, docs, 3);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("only");
    });

    it("docs 为空时返回空数组", () => {
      const report = buildReport();
      const result = topMissingKnowledgeDocs(report, [], 3);
      expect(result).toEqual([]);
    });

    it("命中数超过 topN 时截断", () => {
      const docs = [
        buildDoc({ id: "d1", title: "Redis 缓存穿透" }),
        buildDoc({ id: "d2", title: "Redis 缓存击穿" }),
        buildDoc({ id: "d3", title: "Redis 缓存雪崩" }),
        buildDoc({ id: "d4", title: "Redis 分布式锁" }),
      ];
      const report = buildReport({
        weaknesses: ["Redis 缓存穿透", "Redis 缓存击穿", "Redis 缓存雪崩", "Redis 分布式锁"],
      });
      const result = topMissingKnowledgeDocs(report, docs, 2);
      expect(result).toHaveLength(2);
    });
  });
});
