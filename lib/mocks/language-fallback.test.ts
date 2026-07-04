import { describe, expect, it } from "vitest";

import {
  getLanguageFallback,
  getLanguageFallbackQuestion,
  getMockFallbackQuestion,
} from "./language-fallback";
import type { PracticeRole, ProgrammingLanguage } from "@/types";

describe("language-fallback", () => {
  describe("getLanguageFallback", () => {
    it("backend + java 返回 5 道题", () => {
      const list = getLanguageFallback("backend", "java");
      expect(list).not.toBeNull();
      expect(list).toHaveLength(5);
      // 第 1 题提到 Java
      expect(list![0]).toContain("Java");
      // 第 3 题应该提到 JVM(基础题)
      expect(list![2]).toContain("JVM");
    });

    it("backend + python 题干提到 Python / GIL / FastAPI", () => {
      const list = getLanguageFallback("backend", "python");
      expect(list).not.toBeNull();
      const joined = list!.join("\n");
      expect(joined).toContain("Python");
      expect(joined).toContain("GIL");
      expect(joined).toContain("FastAPI");
    });

    it("backend + go 题干提到 goroutine / channel", () => {
      const list = getLanguageFallback("backend", "go");
      expect(list).not.toBeNull();
      const joined = list!.join("\n");
      expect(joined).toContain("goroutine");
      expect(joined).toContain("channel");
    });

    it("frontend + typescript 题干提到 TypeScript / 类型", () => {
      const list = getLanguageFallback("frontend", "typescript");
      expect(list).not.toBeNull();
      expect(list!.join("\n")).toContain("TypeScript");
    });

    it("frontend + javascript 题干提到事件循环 / JavaScript", () => {
      const list = getLanguageFallback("frontend", "javascript");
      expect(list).not.toBeNull();
      const joined = list!.join("\n");
      expect(joined).toContain("事件循环");
    });

    it("ai-application + python 题干提到 RAG / FastAPI", () => {
      const list = getLanguageFallback("ai-application", "python");
      expect(list).not.toBeNull();
      const joined = list!.join("\n");
      expect(joined).toContain("RAG");
      expect(joined).toContain("FastAPI");
    });

    it("ai-application + typescript 题干提到 TypeScript / Next.js / AI SDK", () => {
      const list = getLanguageFallback("ai-application", "typescript");
      expect(list).not.toBeNull();
      const joined = list!.join("\n");
      expect(joined).toContain("TypeScript");
    });

    it("ai-application + go 题干提到 Go / goroutine / channel", () => {
      const list = getLanguageFallback("ai-application", "go");
      expect(list).not.toBeNull();
      const joined = list!.join("\n");
      expect(joined).toContain("Go");
      expect(joined).toContain("goroutine");
      expect(joined).toContain("channel");
    });

    it("test-development + python 题干提到 pytest", () => {
      const list = getLanguageFallback("test-development", "python");
      expect(list).not.toBeNull();
      expect(list!.join("\n")).toContain("pytest");
    });

    it("test-development + java 题干提到 JUnit", () => {
      const list = getLanguageFallback("test-development", "java");
      expect(list).not.toBeNull();
      expect(list!.join("\n")).toContain("JUnit");
    });

    it("test-development + go 题干提到 testing / testify / httptest", () => {
      const list = getLanguageFallback("test-development", "go");
      expect(list).not.toBeNull();
      const joined = list!.join("\n");
      expect(joined).toContain("testing");
      expect(joined).toContain("testify");
      expect(joined).toContain("httptest");
    });

    it("frontend + generic 题干保持 Web 通用语境,不强绑具体框架", () => {
      const list = getLanguageFallback("frontend", "generic");
      expect(list).not.toBeNull();
      const joined = list!.join("\n");
      expect(joined).toContain("Web 前端");
      expect(joined).toContain("浏览器");
    });

    it("12 个组合都能取到 5 道题(覆盖矩阵完整)", () => {
      const matrix: Array<{ role: PracticeRole; lang: ProgrammingLanguage }> = [
        { role: "backend", lang: "java" },
        { role: "backend", lang: "python" },
        { role: "backend", lang: "go" },
        { role: "frontend", lang: "typescript" },
        { role: "frontend", lang: "javascript" },
        { role: "frontend", lang: "generic" },
        { role: "ai-application", lang: "python" },
        { role: "ai-application", lang: "typescript" },
        { role: "ai-application", lang: "go" },
        { role: "test-development", lang: "python" },
        { role: "test-development", lang: "java" },
        { role: "test-development", lang: "go" },
      ];
      for (const { role, lang } of matrix) {
        const list = getLanguageFallback(role, lang);
        expect(list, `${role}+${lang} 应有 fallback`).not.toBeNull();
        expect(list, `${role}+${lang} 应有 5 题`).toHaveLength(5);
      }
    });

    it("未覆盖组合返回 null(回退到通用 scenario)", () => {
      // computer-fundamentals 没有语言专属 fallback
      expect(getLanguageFallback("computer-fundamentals", "java")).toBeNull();
      // backend + javascript 未覆盖
      expect(getLanguageFallback("backend", "javascript")).toBeNull();
    });

    it("language 为 null 返回 null", () => {
      expect(getLanguageFallback("backend", null)).toBeNull();
    });

    it("未定义 generic 专属 fallback 的 role,language 为 generic 仍返回 null", () => {
      expect(getLanguageFallback("backend", "generic")).toBeNull();
    });
  });

  describe("getLanguageFallbackQuestion", () => {
    it("按 round index 取单题", () => {
      const q0 = getLanguageFallbackQuestion("backend", "java", 0);
      const q2 = getLanguageFallbackQuestion("backend", "java", 2);
      expect(q0).toContain("Java");
      expect(q2).toContain("JVM");
    });

    it("round 越界返回 null", () => {
      // round 5 不存在(只有 0-4)
      expect(getLanguageFallbackQuestion("backend", "java", 5 as 0)).toBeNull();
    });

    it("未覆盖组合返回 null", () => {
      expect(getLanguageFallbackQuestion("computer-fundamentals", "java", 0)).toBeNull();
    });
  });

  describe("getMockFallbackQuestion", () => {
    it("优先返回 role + language 专属题", () => {
      const q = getMockFallbackQuestion("backend", "python", 2);
      // round 2 是基础题,应该提到 GIL
      expect(q).toContain("GIL");
    });

    it("未覆盖语言时回退到 role 通用 scenarioQuestions", () => {
      // computer-fundamentals 没有 language fallback,应回退到 general-interview
      const q = getMockFallbackQuestion("computer-fundamentals", "java", 0);
      // 来自 scenarioQuestions["general-interview"][0],应该是字符串
      expect(typeof q).toBe("string");
      expect(q.length).toBeGreaterThan(0);
    });

    it("language 为 null 也回退到 role 通用 fallback", () => {
      const q = getMockFallbackQuestion("backend", null, 0);
      expect(typeof q).toBe("string");
      // 来自 scenarioQuestions["backend-intern"][0]
      expect(q.length).toBeGreaterThan(0);
    });

    it("5 轮全覆盖,不越界", () => {
      for (let round = 0; round < 5; round++) {
        const q = getMockFallbackQuestion("backend", "java", round as 0);
        expect(q.length, `round ${round} 应有题`).toBeGreaterThan(0);
      }
    });

    it("所有 12 个组合 5 轮都能取到非空题", () => {
      const matrix: Array<{ role: PracticeRole; lang: ProgrammingLanguage }> = [
        { role: "backend", lang: "java" },
        { role: "backend", lang: "python" },
        { role: "backend", lang: "go" },
        { role: "frontend", lang: "typescript" },
        { role: "frontend", lang: "javascript" },
        { role: "frontend", lang: "generic" },
        { role: "ai-application", lang: "python" },
        { role: "ai-application", lang: "typescript" },
        { role: "ai-application", lang: "go" },
        { role: "test-development", lang: "python" },
        { role: "test-development", lang: "java" },
        { role: "test-development", lang: "go" },
      ];
      for (const { role, lang } of matrix) {
        for (let round = 0; round < 5; round++) {
          const q = getMockFallbackQuestion(role, lang, round as 0);
          expect(q.length, `${role}+${lang} round ${round} 应有题`).toBeGreaterThan(0);
        }
      }
    });
  });
});
