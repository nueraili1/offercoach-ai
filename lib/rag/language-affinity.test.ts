import { describe, expect, it } from "vitest";

import type { KnowledgeDoc, ProgrammingLanguage } from "@/types";

import {
  buildLanguageAffinityKeywords,
  scoreLanguageAffinity,
} from "./language-affinity";

function makeDoc(overrides: Partial<KnowledgeDoc> = {}): KnowledgeDoc {
  return {
    id: "test-001",
    title: "Spring Boot 自动配置原理",
    direction: "backend",
    topic: "框架",
    tags: ["Spring Boot", "Java", "框架"],
    keywords: ["spring", "spring boot", "自动配置", "ioc", "aop"],
    summary: "Java 后端框架核心,要能讲清 Spring Boot 的自动配置原理。",
    keyPoints: ["Spring Boot 自动配置", "IOC 控制反转", "AOP 面向切面"],
    commonPitfalls: ["只会用 Spring Boot"],
    interviewQuestions: ["Spring Boot 的自动配置是怎么实现的?"],
    difficulty: "high-frequency",
    sourceType: "curated",
    ...overrides,
  };
}

describe("buildLanguageAffinityKeywords", () => {
  it("java 返回 spring/jvm/mybatis 等生态词", () => {
    const keywords = buildLanguageAffinityKeywords("java");
    expect(keywords.length).toBeGreaterThan(0);
    // base 关键词必须包含
    expect(keywords.some((k) => k.includes("spring"))).toBe(true);
    expect(keywords.some((k) => k.includes("jvm"))).toBe(true);
    expect(keywords.some((k) => k.includes("mybatis"))).toBe(true);
  });

  it("python 返回 fastapi/django/celery 等生态词", () => {
    const keywords = buildLanguageAffinityKeywords("python");
    expect(keywords.some((k) => k.includes("fastapi"))).toBe(true);
    expect(keywords.some((k) => k.includes("celery"))).toBe(true);
    expect(keywords.some((k) => k.includes("sqlalchemy"))).toBe(true);
  });

  it("go 返回 goroutine/channel/gin 等生态词", () => {
    const keywords = buildLanguageAffinityKeywords("go");
    expect(keywords.some((k) => k.includes("goroutine"))).toBe(true);
    expect(keywords.some((k) => k.includes("channel"))).toBe(true);
    expect(keywords.some((k) => k.includes("gin"))).toBe(true);
  });

  it("typescript 返回 typescript/next.js 等生态词", () => {
    const keywords = buildLanguageAffinityKeywords("typescript");
    expect(keywords.some((k) => k.includes("typescript"))).toBe(true);
    expect(keywords.some((k) => k.includes("next.js") || k.includes("nextjs"))).toBe(true);
  });

  it("generic 返回空数组(不给 bonus)", () => {
    expect(buildLanguageAffinityKeywords("generic")).toEqual([]);
  });

  it("null / undefined 返回空数组", () => {
    expect(buildLanguageAffinityKeywords(null)).toEqual([]);
    expect(buildLanguageAffinityKeywords(undefined)).toEqual([]);
  });

  it("ai-application + python 额外追加 rag/embedding/langchain bonus 词", () => {
    const keywords = buildLanguageAffinityKeywords("python", "ai-application");
    expect(keywords.some((k) => k.includes("rag"))).toBe(true);
    expect(keywords.some((k) => k.includes("embedding"))).toBe(true);
    expect(keywords.some((k) => k.includes("langchain"))).toBe(true);
  });

  it("testdev + go 额外追加 testing/testify/httptest bonus 词", () => {
    const keywords = buildLanguageAffinityKeywords("go", "testdev");
    expect(keywords.some((k) => k.includes("testify"))).toBe(true);
    expect(keywords.some((k) => k.includes("httptest"))).toBe(true);
  });

  it("backend + java 有 base + role bonus 合并", () => {
    const keywords = buildLanguageAffinityKeywords("java", "backend");
    // base 有
    expect(keywords.some((k) => k.includes("jvm"))).toBe(true);
    // role bonus 也有
    expect(keywords.some((k) => k.includes("spring"))).toBe(true);
  });
});

describe("scoreLanguageAffinity", () => {
  it("language=null 返回 0 分,空 hitFields", () => {
    const doc = makeDoc();
    const result = scoreLanguageAffinity(doc, null);
    expect(result.score).toBe(0);
    expect(result.hitFields).toEqual([]);
  });

  it("language=generic 返回 0 分", () => {
    const doc = makeDoc();
    const result = scoreLanguageAffinity(doc, "generic");
    expect(result.score).toBe(0);
    expect(result.hitFields).toEqual([]);
  });

  it("Java doc + java affinity 得分 > 0,且 hitFields 非空", () => {
    const doc = makeDoc({
      title: "Spring Boot 自动配置",
      tags: ["Spring Boot", "Java"],
      keywords: ["spring", "spring boot", "ioc"],
      summary: "Java 后端框架",
      keyPoints: ["Spring Boot 自动配置"],
      direction: "backend",
    });
    const result = scoreLanguageAffinity(doc, "java", "backend");
    expect(result.score).toBeGreaterThan(0);
    expect(result.hitFields.length).toBeGreaterThan(0);
  });

  it("Python doc + python affinity 得分 > 0", () => {
    const doc = makeDoc({
      title: "FastAPI 异步接口",
      tags: ["FastAPI", "Python"],
      keywords: ["fastapi", "asyncio", "celery"],
      summary: "Python 后端框架",
      keyPoints: ["FastAPI 路由", "asyncio 事件循环"],
      direction: "backend",
    });
    const result = scoreLanguageAffinity(doc, "python", "backend");
    expect(result.score).toBeGreaterThan(0);
  });

  it("Java doc + python affinity 得分 = 0(语言不匹配)", () => {
    const doc = makeDoc({
      title: "Spring Boot 自动配置",
      tags: ["Spring Boot", "Java"],
      keywords: ["spring", "ioc", "aop"],
      summary: "Java 后端框架",
      keyPoints: ["Spring Boot"],
      direction: "backend",
    });
    const result = scoreLanguageAffinity(doc, "python", "backend");
    expect(result.score).toBe(0);
  });

  it("synergy bonus:direction 匹配 + language 命中 时额外 +1", () => {
    const javaDoc = makeDoc({
      title: "Spring Boot",
      tags: ["Spring Boot"],
      keywords: ["spring"],
      summary: "Java",
      keyPoints: ["Spring"],
      direction: "backend",
    });
    // direction 匹配
    const withSynergy = scoreLanguageAffinity(javaDoc, "java", "backend");
    // direction 不匹配
    const withoutSynergy = scoreLanguageAffinity(javaDoc, "java", "frontend");
    expect(withSynergy.score).toBeGreaterThan(withoutSynergy.score);
    expect(withSynergy.hitFields).toContain("synergy");
  });

  it("同 direction 下 Java doc 得分 > Python doc(当 language=java 时)", () => {
    const javaDoc = makeDoc({
      id: "java-doc",
      title: "Spring Boot 自动配置",
      tags: ["Spring Boot", "Java"],
      keywords: ["spring", "jvm", "mybatis"],
      summary: "Java 后端",
      keyPoints: ["Spring Boot"],
      direction: "backend",
    });
    const pythonDoc = makeDoc({
      id: "python-doc",
      title: "FastAPI 异步",
      tags: ["FastAPI", "Python"],
      keywords: ["fastapi", "asyncio"],
      summary: "Python 后端",
      keyPoints: ["FastAPI"],
      direction: "backend",
    });
    const javaAffinity = scoreLanguageAffinity(javaDoc, "java", "backend");
    const pythonAffinity = scoreLanguageAffinity(pythonDoc, "java", "backend");
    expect(javaAffinity.score).toBeGreaterThan(pythonAffinity.score);
    expect(pythonAffinity.score).toBe(0);
  });

  it("frontend + typescript:TS doc 得分 > 纯 JS doc", () => {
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
    const tsAffinity = scoreLanguageAffinity(tsDoc, "typescript", "frontend");
    const jsAffinity = scoreLanguageAffinity(jsDoc, "typescript", "frontend");
    expect(tsAffinity.score).toBeGreaterThan(jsAffinity.score);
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
    const ragAffinity = scoreLanguageAffinity(ragDoc, "python", "ai-application");
    const genericAffinity = scoreLanguageAffinity(genericDoc, "python", "ai-application");
    expect(ragAffinity.score).toBeGreaterThan(genericAffinity.score);
  });

  it("testdev + go:testing/testify doc 得分高", () => {
    const goTestDoc = makeDoc({
      id: "go-test-doc",
      title: "Go testing 框架",
      tags: ["testing", "testify", "Go"],
      keywords: ["testing", "testify", "httptest", "benchmark"],
      summary: "Go 测试",
      keyPoints: ["testify", "httptest"],
      direction: "testdev",
    });
    const result = scoreLanguageAffinity(goTestDoc, "go", "testdev");
    expect(result.score).toBeGreaterThan(0);
    expect(result.hitFields.length).toBeGreaterThan(0);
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
    const result = scoreLanguageAffinity(tsDoc, "generic", "frontend");
    expect(result.score).toBe(0);
  });
});
