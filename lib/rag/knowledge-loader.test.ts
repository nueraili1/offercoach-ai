import { describe, expect, it } from "vitest";

import {
  loadAllKnowledgeDocs,
  loadKnowledgeDocsByDirection,
} from "./knowledge-loader";

describe("knowledge-loader", () => {
  it("加载全部知识库文档,数量大于 30", () => {
    const docs = loadAllKnowledgeDocs();
    expect(docs.length).toBeGreaterThan(30);
  });

  it("每条文档结构完整:id/title/direction/keywords/keyPoints 都有值", () => {
    const docs = loadAllKnowledgeDocs();
    for (const doc of docs) {
      expect(typeof doc.id).toBe("string");
      expect(doc.id.length).toBeGreaterThan(0);
      expect(typeof doc.title).toBe("string");
      expect(doc.title.length).toBeGreaterThan(0);
      expect(typeof doc.direction).toBe("string");
      expect(doc.direction.length).toBeGreaterThan(0);
      expect(Array.isArray(doc.keywords)).toBe(true);
      expect(doc.keywords.length).toBeGreaterThan(0);
      expect(Array.isArray(doc.keyPoints)).toBe(true);
      expect(doc.keyPoints.length).toBeGreaterThan(0);
      expect(Array.isArray(doc.commonPitfalls)).toBe(true);
      expect(Array.isArray(doc.interviewQuestions)).toBe(true);
      expect(Array.isArray(doc.tags)).toBe(true);
    }
  });

  it("按方向加载:backend 至少 8 条", () => {
    const docs = loadKnowledgeDocsByDirection("backend");
    expect(docs.length).toBeGreaterThanOrEqual(8);
    for (const doc of docs) {
      expect(doc.direction).toBe("backend");
    }
  });

  it("按方向加载:frontend 至少 8 条", () => {
    const docs = loadKnowledgeDocsByDirection("frontend");
    expect(docs.length).toBeGreaterThanOrEqual(8);
  });

  it("按方向加载:ai-application 至少 8 条", () => {
    const docs = loadKnowledgeDocsByDirection("ai-application");
    expect(docs.length).toBeGreaterThanOrEqual(8);
  });

  it("按方向加载:common 至少 3 条", () => {
    const docs = loadKnowledgeDocsByDirection("common");
    expect(docs.length).toBeGreaterThanOrEqual(3);
  });

  it("按方向加载:testdev 至少 3 条", () => {
    const docs = loadKnowledgeDocsByDirection("testdev");
    expect(docs.length).toBeGreaterThanOrEqual(3);
  });

  it("id 全局唯一", () => {
    const docs = loadAllKnowledgeDocs();
    const ids = docs.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keywords 都是小写(检索时统一小写匹配)", () => {
    const docs = loadAllKnowledgeDocs();
    for (const doc of docs) {
      for (const kw of doc.keywords) {
        // 允许中文,但英文字母必须小写
        if (/[A-Z]/.test(kw)) {
          throw new Error(`doc ${doc.id} 的 keyword 含大写: ${kw}`);
        }
      }
    }
  });
});
