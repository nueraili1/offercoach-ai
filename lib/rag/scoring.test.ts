import { describe, expect, it } from "vitest";

import type { KnowledgeDoc } from "@/types";

import { scoreKnowledgeDoc, retrieveTopK } from "./scoring";

function makeDoc(overrides: Partial<KnowledgeDoc> = {}): KnowledgeDoc {
  return {
    id: "test-001",
    title: "Redis 缓存穿透、击穿、雪崩",
    direction: "backend",
    topic: "缓存",
    tags: ["Redis", "缓存", "高并发"],
    keywords: ["redis", "缓存", "缓存穿透", "缓存击穿", "缓存雪崩"],
    summary: "后端面试高频,重点区分三类缓存问题。",
    keyPoints: ["穿透的定义", "击穿的定义", "雪崩的定义"],
    commonPitfalls: ["只能背定义", "分不清布隆过滤器和互斥锁"],
    interviewQuestions: ["缓存三件套是什么?"],
    difficulty: "high-frequency",
    sourceType: "curated",
    ...overrides,
  };
}

const query = {
  keywords: ["redis", "缓存", "mysql"],
  practiceTopics: ["Redis 缓存", "MySQL 慢查询"],
  direction: "backend",
  focusAreas: ["缓存", "数据库"],
};

describe("scoreKnowledgeDoc", () => {
  it("direction 完全匹配 +5 分", () => {
    const doc = makeDoc({ direction: "backend" });
    const result = scoreKnowledgeDoc(doc, query);
    expect(result.score).toBeGreaterThanOrEqual(5);
    expect(result.matchedBy).toContain("direction");
  });

  it("direction 不匹配不得 direction 分", () => {
    const doc = makeDoc({ direction: "frontend" });
    const result = scoreKnowledgeDoc(doc, query);
    expect(result.matchedBy).not.toContain("direction");
  });

  it("title 命中关键词 +4 分", () => {
    const doc = makeDoc({ title: "Redis 缓存三件套" });
    const result = scoreKnowledgeDoc(doc, query);
    expect(result.matchedBy).toContain("title");
    expect(result.score).toBeGreaterThan(0);
  });

  it("tags 命中 +3 分", () => {
    const doc = makeDoc({ tags: ["Redis", "缓存", "其他"] });
    const result = scoreKnowledgeDoc(doc, query);
    expect(result.matchedBy).toContain("tags");
  });

  it("keywords 命中 +3 分", () => {
    const doc = makeDoc({ keywords: ["redis", "缓存", "其他"] });
    const result = scoreKnowledgeDoc(doc, query);
    expect(result.matchedBy).toContain("keywords");
  });

  it("summary 命中 +2 分", () => {
    const doc = makeDoc({ summary: "讲 Redis 缓存问题" });
    const result = scoreKnowledgeDoc(doc, query);
    expect(result.matchedBy).toContain("summary");
  });

  it("keyPoints 命中 +2 分", () => {
    const doc = makeDoc({ keyPoints: ["Redis 穿透的解决"] });
    const result = scoreKnowledgeDoc(doc, query);
    expect(result.matchedBy).toContain("keyPoints");
  });

  it("commonPitfalls 命中 +1 分", () => {
    const doc = makeDoc({ commonPitfalls: ["讲不清 Redis 缓存"] });
    const result = scoreKnowledgeDoc(doc, query);
    expect(result.matchedBy).toContain("commonPitfalls");
  });

  it("完全无命中得 0 分,matchedBy 为空", () => {
    const doc = makeDoc({
      direction: "frontend",
      title: "无关主题",
      tags: ["其他"],
      keywords: ["其他"],
      summary: "无关内容",
      keyPoints: ["无关点"],
      commonPitfalls: ["无关陷阱"],
      interviewQuestions: ["无关问题"],
    });
    const result = scoreKnowledgeDoc(doc, {
      keywords: ["redis"],
      practiceTopics: [],
      direction: "backend",
      focusAreas: [],
    });
    expect(result.score).toBe(0);
    expect(result.matchedBy).toEqual([]);
  });

  it("多字段同时命中分数累加", () => {
    const doc = makeDoc({
      direction: "backend",
      title: "Redis 缓存",
      tags: ["Redis"],
      keywords: ["redis", "缓存"],
      summary: "Redis 缓存",
      keyPoints: ["Redis"],
      commonPitfalls: ["Redis"],
    });
    const result = scoreKnowledgeDoc(doc, query);
    // direction(5) + title(4) + tags(3) + keywords(3) + summary(2) + keyPoints(2) + commonPitfalls(1) = 20
    expect(result.score).toBe(20);
    expect(result.matchedBy.length).toBe(7);
  });
});

describe("retrieveTopK", () => {
  it("返回 top-k 按分数降序", () => {
    const docs = [
      makeDoc({ id: "a", title: "无关", direction: "frontend", keywords: ["x"] }),
      makeDoc({ id: "b", title: "Redis", direction: "backend", keywords: ["redis"], tags: ["其他"] }),
      makeDoc({ id: "c", title: "Redis 缓存", direction: "backend", keywords: ["redis", "缓存"], tags: ["Redis", "缓存"] }),
    ];
    const result = retrieveTopK(docs, query, 2);
    expect(result.length).toBe(2);
    expect(result[0].id).toBe("c");
    expect(result[1].id).toBe("b");
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it("分数为 0 的文档不返回", () => {
    const docs = [
      makeDoc({ id: "a", title: "无关", direction: "frontend", keywords: ["x"], tags: ["y"], summary: "z", keyPoints: [], commonPitfalls: [], interviewQuestions: [] }),
    ];
    const result = retrieveTopK(docs, query, 5);
    expect(result.length).toBe(0);
  });

  it("k 大于文档数时返回所有非零分文档", () => {
    const docs = [
      makeDoc({ id: "a", title: "Redis", direction: "backend", keywords: ["redis"] }),
      makeDoc({ id: "b", title: "MySQL", direction: "backend", keywords: ["mysql"] }),
    ];
    const result = retrieveTopK(docs, query, 10);
    expect(result.length).toBe(2);
  });

  it("返回的 RetrievedKnowledgeDoc 字段完整", () => {
    const docs = [makeDoc({ id: "a", title: "Redis", direction: "backend", keywords: ["redis"] })];
    const result = retrieveTopK(docs, query, 5);
    expect(result.length).toBe(1);
    const r = result[0];
    expect(typeof r.id).toBe("string");
    expect(typeof r.title).toBe("string");
    expect(typeof r.direction).toBe("string");
    expect(typeof r.topic).toBe("string");
    expect(Array.isArray(r.tags)).toBe(true);
    expect(typeof r.summary).toBe("string");
    expect(Array.isArray(r.keyPoints)).toBe(true);
    expect(Array.isArray(r.commonPitfalls)).toBe(true);
    expect(Array.isArray(r.interviewQuestions)).toBe(true);
    expect(typeof r.difficulty).toBe("string");
    expect(typeof r.score).toBe("number");
    expect(Array.isArray(r.matchedBy)).toBe(true);
  });
});

// ============================================================
// RAG 检索吃语言维度 v1:language affinity 打分集成测试
// ============================================================
describe("scoreKnowledgeDoc - language affinity 集成", () => {
  it("query 无 primaryLanguage 时,不影响原打分(向后兼容)", () => {
    const doc = makeDoc({
      title: "Spring Boot 自动配置",
      tags: ["Spring Boot", "Java"],
      keywords: ["spring", "jvm"],
      direction: "backend",
    });
    // 不带 primaryLanguage
    const withoutLang = scoreKnowledgeDoc(doc, {
      keywords: ["spring"],
      practiceTopics: [],
      direction: "backend",
      focusAreas: [],
    });
    // 带 null
    const withNull = scoreKnowledgeDoc(doc, {
      keywords: ["spring"],
      practiceTopics: [],
      direction: "backend",
      focusAreas: [],
      primaryLanguage: null,
    });
    expect(withoutLang.score).toBe(withNull.score);
    expect(withoutLang.matchedBy).not.toContain("language");
  });

  it("backend + java:Spring/JVM doc 分数 > Python doc", () => {
    const javaDoc = makeDoc({
      id: "java-doc",
      title: "Spring Boot 自动配置",
      tags: ["Spring Boot", "Java"],
      keywords: ["spring", "jvm", "mybatis"],
      summary: "Java 后端框架",
      keyPoints: ["Spring Boot"],
      direction: "backend",
    });
    const pythonDoc = makeDoc({
      id: "python-doc",
      title: "FastAPI 异步接口",
      tags: ["FastAPI", "Python"],
      keywords: ["fastapi", "asyncio", "celery"],
      summary: "Python 后端框架",
      keyPoints: ["FastAPI"],
      direction: "backend",
    });
    const queryWithJava = {
      ...query,
      primaryLanguage: "java" as const,
    };
    const javaScore = scoreKnowledgeDoc(javaDoc, queryWithJava);
    const pythonScore = scoreKnowledgeDoc(pythonDoc, queryWithJava);
    expect(javaScore.score).toBeGreaterThan(pythonScore.score);
    expect(javaScore.matchedBy).toContain("language");
    expect(pythonScore.matchedBy).not.toContain("language");
  });

  it("backend + python:FastAPI doc 分数 > Java doc", () => {
    const javaDoc = makeDoc({
      id: "java-doc",
      title: "Spring Boot 自动配置",
      tags: ["Spring Boot", "Java"],
      keywords: ["spring", "jvm"],
      summary: "Java 后端",
      keyPoints: ["Spring"],
      direction: "backend",
    });
    const pythonDoc = makeDoc({
      id: "python-doc",
      title: "FastAPI 异步接口",
      tags: ["FastAPI", "Python"],
      keywords: ["fastapi", "asyncio", "sqlalchemy"],
      summary: "Python 后端",
      keyPoints: ["FastAPI"],
      direction: "backend",
    });
    const queryWithPython = {
      ...query,
      primaryLanguage: "python" as const,
    };
    const javaScore = scoreKnowledgeDoc(javaDoc, queryWithPython);
    const pythonScore = scoreKnowledgeDoc(pythonDoc, queryWithPython);
    expect(pythonScore.score).toBeGreaterThan(javaScore.score);
    expect(pythonScore.matchedBy).toContain("language");
    expect(javaScore.matchedBy).not.toContain("language");
  });

  it("backend + go:goroutine/channel doc 分数 > Java doc", () => {
    const goDoc = makeDoc({
      id: "go-doc",
      title: "Go 并发:goroutine 与 channel",
      tags: ["Go", "goroutine", "channel"],
      keywords: ["goroutine", "channel", "context", "gin"],
      summary: "Go 并发",
      keyPoints: ["goroutine", "channel"],
      direction: "backend",
    });
    const javaDoc = makeDoc({
      id: "java-doc",
      title: "Spring Boot",
      tags: ["Spring Boot", "Java"],
      keywords: ["spring", "jvm"],
      summary: "Java 后端",
      keyPoints: ["Spring"],
      direction: "backend",
    });
    const queryWithGo = {
      ...query,
      primaryLanguage: "go" as const,
    };
    const goScore = scoreKnowledgeDoc(goDoc, queryWithGo);
    const javaScore = scoreKnowledgeDoc(javaDoc, queryWithGo);
    expect(goScore.score).toBeGreaterThan(javaScore.score);
    expect(goScore.matchedBy).toContain("language");
  });

  it("frontend + typescript:TS doc 分数 > 纯 JS doc", () => {
    const tsDoc = makeDoc({
      id: "ts-doc",
      title: "TypeScript 类型系统",
      tags: ["TypeScript", "泛型"],
      keywords: ["typescript", "ts", "泛型", "类型守卫"],
      summary: "TypeScript 进阶",
      keyPoints: ["泛型", "类型守卫"],
      direction: "frontend",
    });
    const jsDoc = makeDoc({
      id: "js-doc",
      title: "JavaScript 事件循环",
      tags: ["JavaScript", "事件循环"],
      keywords: ["javascript", "event loop"],
      summary: "JS 基础",
      keyPoints: ["事件循环"],
      direction: "frontend",
    });
    const queryWithTS = {
      keywords: ["typescript", "javascript"],
      practiceTopics: [],
      direction: "frontend",
      focusAreas: [],
      primaryLanguage: "typescript" as const,
    };
    const tsScore = scoreKnowledgeDoc(tsDoc, queryWithTS);
    const jsScore = scoreKnowledgeDoc(jsDoc, queryWithTS);
    expect(tsScore.score).toBeGreaterThan(jsScore.score);
    expect(tsScore.matchedBy).toContain("language");
  });

  it("frontend + generic:不给 TS 或 JS bonus,保持中性", () => {
    const tsDoc = makeDoc({
      id: "ts-doc",
      title: "TypeScript 类型",
      tags: ["TypeScript"],
      keywords: ["typescript"],
      summary: "TS",
      keyPoints: ["泛型"],
      direction: "frontend",
    });
    const queryWithGeneric = {
      keywords: ["typescript"],
      practiceTopics: [],
      direction: "frontend",
      focusAreas: [],
      primaryLanguage: "generic" as const,
    };
    const result = scoreKnowledgeDoc(tsDoc, queryWithGeneric);
    expect(result.matchedBy).not.toContain("language");
  });

  it("ai-application + python:embedding/rag doc 得分 > 无 Python 生态词 doc", () => {
    const ragDoc = makeDoc({
      id: "rag-doc",
      title: "Embedding 模型选型",
      tags: ["Embedding", "RAG"],
      keywords: ["embedding", "rag", "向量"],
      summary: "RAG 系统",
      keyPoints: ["Embedding", "RAG 检索"],
      direction: "ai-application",
    });
    const genericDoc = makeDoc({
      id: "generic-doc",
      title: "通用系统设计",
      tags: ["系统设计"],
      keywords: ["系统设计", "架构"],
      summary: "通用",
      keyPoints: ["设计"],
      direction: "ai-application",
    });
    const queryWithPython = {
      keywords: ["rag", "embedding"],
      practiceTopics: [],
      direction: "ai-application",
      focusAreas: [],
      primaryLanguage: "python" as const,
    };
    const ragScore = scoreKnowledgeDoc(ragDoc, queryWithPython);
    const genericScore = scoreKnowledgeDoc(genericDoc, queryWithPython);
    expect(ragScore.score).toBeGreaterThan(genericScore.score);
    expect(ragScore.matchedBy).toContain("language");
  });

  it("testdev + go:testing/testify doc 得分 > 无 Go 生态词 doc", () => {
    const goTestDoc = makeDoc({
      id: "go-test-doc",
      title: "Go testing 框架",
      tags: ["testing", "testify", "Go"],
      keywords: ["testing", "testify", "httptest", "benchmark"],
      summary: "Go 测试",
      keyPoints: ["testify", "httptest"],
      direction: "testdev",
    });
    const genericDoc = makeDoc({
      id: "generic-doc",
      title: "测试用例设计",
      tags: ["测试设计"],
      keywords: ["用例", "边界值"],
      summary: "通用测试",
      keyPoints: ["边界值"],
      direction: "testdev",
    });
    const queryWithGo = {
      keywords: ["testing"],
      practiceTopics: [],
      direction: "testdev",
      focusAreas: [],
      primaryLanguage: "go" as const,
    };
    const goScore = scoreKnowledgeDoc(goTestDoc, queryWithGo);
    const genericScore = scoreKnowledgeDoc(genericDoc, queryWithGo);
    expect(goScore.score).toBeGreaterThan(genericScore.score);
    expect(goScore.matchedBy).toContain("language");
  });
});

// ============================================================
// retrieveTopK 排序差异测试:同 direction 换 language,top 结果真的不同
// ============================================================
describe("retrieveTopK - 同 direction 换 language 排序不同", () => {
  const docs = [
    makeDoc({
      id: "java-doc",
      title: "Spring Boot 自动配置",
      tags: ["Spring Boot", "Java"],
      keywords: ["spring", "jvm", "mybatis"],
      summary: "Java 后端",
      keyPoints: ["Spring"],
      direction: "backend",
    }),
    makeDoc({
      id: "python-doc",
      title: "FastAPI 异步",
      tags: ["FastAPI", "Python"],
      keywords: ["fastapi", "asyncio", "celery"],
      summary: "Python 后端",
      keyPoints: ["FastAPI"],
      direction: "backend",
    }),
    makeDoc({
      id: "go-doc",
      title: "Go 并发 goroutine",
      tags: ["Go", "goroutine"],
      keywords: ["goroutine", "channel", "gin"],
      summary: "Go 后端",
      keyPoints: ["goroutine"],
      direction: "backend",
    }),
  ];

  it("language=java 时 Java doc 排第一", () => {
    const result = retrieveTopK(docs, {
      keywords: ["spring", "fastapi", "goroutine"],
      practiceTopics: [],
      direction: "backend",
      focusAreas: [],
      primaryLanguage: "java",
    }, 3);
    expect(result.length).toBe(3);
    expect(result[0].id).toBe("java-doc");
  });

  it("language=python 时 Python doc 排第一", () => {
    const result = retrieveTopK(docs, {
      keywords: ["spring", "fastapi", "goroutine"],
      practiceTopics: [],
      direction: "backend",
      focusAreas: [],
      primaryLanguage: "python",
    }, 3);
    expect(result.length).toBe(3);
    expect(result[0].id).toBe("python-doc");
  });

  it("language=go 时 Go doc 排第一", () => {
    const result = retrieveTopK(docs, {
      keywords: ["spring", "fastapi", "goroutine"],
      practiceTopics: [],
      direction: "backend",
      focusAreas: [],
      primaryLanguage: "go",
    }, 3);
    expect(result.length).toBe(3);
    expect(result[0].id).toBe("go-doc");
  });

  it("language=null 时排序稳定(不倾斜),三个 doc 都出现", () => {
    const result = retrieveTopK(docs, {
      keywords: ["spring", "fastapi", "goroutine"],
      practiceTopics: [],
      direction: "backend",
      focusAreas: [],
      primaryLanguage: null,
    }, 3);
    expect(result.length).toBe(3);
    // 不带 language 时排序由 keyword 命中决定,稳定
    expect(result.map((d) => d.id).sort()).toEqual(["go-doc", "java-doc", "python-doc"]);
  });
});
