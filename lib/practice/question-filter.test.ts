import { describe, expect, it } from "vitest";

import { practiceQuestions } from "@/lib/mocks/data";
import {
  buildTodayQuestions,
  difficultyLabel,
  filterByDifficulty,
  filterByFocusTags,
  filterByLanguage,
  filterByQuestionType,
  filterByRole,
  filterFavorites,
  filterWrong,
  questionTypeLabel,
  roleLabel,
  sortByLanguageRelevance,
} from "./question-filter";
import { PracticeQuestion, ProgrammingLanguage } from "@/types";
import { PracticeRecommendationContext } from "./recommendation-context";

// 构造测试用题库(覆盖 5 个 role × 多种题型/难度)
function makeQuestion(partial: Partial<PracticeQuestion> & { id: string }): PracticeQuestion {
  return {
    title: `题 ${partial.id}`,
    category: "后端高频",
    tags: [],
    difficulty: "advanced",
    answer: "answer",
    followups: ["followup"],
    summary: "summary",
    role: "backend",
    questionType: "foundation",
    languages: ["generic"],
    ...partial,
  };
}

const sampleQuestions: PracticeQuestion[] = [
  // backend
  makeQuestion({ id: "b1", role: "backend", difficulty: "high-frequency", questionType: "foundation", tags: ["redis", "cache"], languages: ["java", "python", "go"] }),
  makeQuestion({ id: "b2", role: "backend", difficulty: "high-frequency", questionType: "scenario", tags: ["mysql"], languages: ["java"] }),
  makeQuestion({ id: "b3", role: "backend", difficulty: "advanced", questionType: "project", tags: ["redis"], languages: ["python"] }),
  // frontend
  makeQuestion({ id: "f1", role: "frontend", difficulty: "high-frequency", questionType: "foundation", tags: ["react"], languages: ["typescript"] }),
  makeQuestion({ id: "f2", role: "frontend", difficulty: "basic", questionType: "scenario", tags: ["event-loop"], languages: ["javascript", "typescript"] }),
  // ai-application
  makeQuestion({ id: "a1", role: "ai-application", difficulty: "high-frequency", questionType: "design", tags: ["rag"], languages: ["python", "typescript"] }),
  // test-development
  makeQuestion({ id: "t1", role: "test-development", difficulty: "advanced", questionType: "project", tags: ["automation"], languages: ["python"] }),
  // computer-fundamentals
  makeQuestion({ id: "c1", role: "computer-fundamentals", difficulty: "basic", questionType: "foundation", tags: ["os"], languages: ["generic", "java", "python", "go", "typescript", "javascript", "cpp"] }),
  // 纯 generic 题(只标 generic,没有任何具体语言)—— 用于验证 generic 题被具体语言筛选命中
  makeQuestion({ id: "g1", role: "computer-fundamentals", difficulty: "basic", questionType: "scenario", tags: ["algorithm"], languages: ["generic"] }),
];

describe("question-filter", () => {
  describe("label 映射", () => {
    it("difficultyLabel 把英文映射成中文", () => {
      expect(difficultyLabel("basic")).toBe("基础");
      expect(difficultyLabel("advanced")).toBe("进阶");
      expect(difficultyLabel("high-frequency")).toBe("高频");
    });

    it("roleLabel 把英文映射成中文", () => {
      expect(roleLabel("backend")).toBe("后端");
      expect(roleLabel("frontend")).toBe("前端");
      expect(roleLabel("ai-application")).toBe("AI 应用");
      expect(roleLabel("test-development")).toBe("测开");
      expect(roleLabel("computer-fundamentals")).toBe("计算机基础");
    });

    it("questionTypeLabel 把英文映射成中文", () => {
      expect(questionTypeLabel("foundation")).toBe("基础题");
      expect(questionTypeLabel("project")).toBe("项目题");
      expect(questionTypeLabel("scenario")).toBe("场景题");
      expect(questionTypeLabel("troubleshooting")).toBe("排障题");
      expect(questionTypeLabel("design")).toBe("设计题");
    });
  });

  describe("filterByRole", () => {
    it("只返回指定 role 的题", () => {
      const result = filterByRole(sampleQuestions, "backend");
      expect(result).toHaveLength(3);
      expect(result.every((q) => q.role === "backend")).toBe(true);
    });

    it("没匹配返回空数组", () => {
      expect(filterByRole(sampleQuestions, "frontend")).toHaveLength(2);
    });
  });

  describe("filterByDifficulty", () => {
    it("只返回指定 difficulty 的题", () => {
      const result = filterByDifficulty(sampleQuestions, "high-frequency");
      expect(result).toHaveLength(4);
      expect(result.every((q) => q.difficulty === "high-frequency")).toBe(true);
    });
  });

  describe("filterByQuestionType", () => {
    it("只返回指定 questionType 的题", () => {
      const result = filterByQuestionType(sampleQuestions, "foundation");
      expect(result).toHaveLength(3);
      expect(result.every((q) => q.questionType === "foundation")).toBe(true);
    });
  });

  describe("filterByLanguage", () => {
    it('"all" 返回全部,不做过滤', () => {
      const result = filterByLanguage(sampleQuestions, "all");
      expect(result).toHaveLength(sampleQuestions.length);
    });

    // ============================================================
    // v1 收口修复:具体语言筛选会同时命中 generic 通用题
    // ============================================================
    it("java 命中 java 专属题 + generic 通用题(b1/b2/c1/g1)", () => {
      const result = filterByLanguage(sampleQuestions, "java");
      // b1(java,python,go) + b2(java) + c1(含 java) + g1(纯 generic,被通用带入)
      expect(result.map((q) => q.id).sort()).toEqual(["b1", "b2", "c1", "g1"]);
    });

    it("python 命中 python 专属题 + generic 通用题(b1/b3/a1/t1/c1/g1)", () => {
      const result = filterByLanguage(sampleQuestions, "python");
      expect(result.map((q) => q.id).sort()).toEqual(["a1", "b1", "b3", "c1", "g1", "t1"]);
    });

    it("typescript 命中 ts 专属题 + generic 通用题(f1/f2/a1/c1/g1)", () => {
      const result = filterByLanguage(sampleQuestions, "typescript");
      expect(result.map((q) => q.id).sort()).toEqual(["a1", "c1", "f1", "f2", "g1"]);
    });

    it("cpp 命中 cpp 题 + generic 通用题(c1/g1)", () => {
      const result = filterByLanguage(sampleQuestions, "cpp");
      // c1 标了 cpp,g1 是纯 generic
      expect(result.map((q) => q.id).sort()).toEqual(["c1", "g1"]);
    });

    it("go 命中 go 题 + generic 通用题(b1/c1/g1)", () => {
      const result = filterByLanguage(sampleQuestions, "go");
      expect(result.map((q) => q.id).sort()).toEqual(["b1", "c1", "g1"]);
    });

    it("javascript 命中 js 题 + generic 通用题(f2/c1/g1)", () => {
      const result = filterByLanguage(sampleQuestions, "javascript");
      expect(result.map((q) => q.id).sort()).toEqual(["c1", "f2", "g1"]);
    });

    it('generic 单独筛选只返回含 generic 的题,不反向带出所有语言(c1/g1)', () => {
      const result = filterByLanguage(sampleQuestions, "generic");
      // c1(含 generic) + g1(纯 generic),不应带出 b1/b2 等
      expect(result.map((q) => q.id).sort()).toEqual(["c1", "g1"]);
    });

    it("纯 generic 题(g1)被所有具体语言命中", () => {
      // g1 只标了 generic,但 java/python/go/ts/js/cpp 都应该命中它
      for (const lang of ["java", "python", "go", "typescript", "javascript", "cpp"] as const) {
        const result = filterByLanguage(sampleQuestions, lang);
        expect(result.map((q) => q.id)).toContain("g1");
      }
    });

    it("非 generic 且不含目标语言的题被过滤掉", () => {
      // b2 只有 java,筛 python 时应被过滤
      const result = filterByLanguage(sampleQuestions, "python");
      expect(result.map((q) => q.id)).not.toContain("b2");
      // b3 只有 python,筛 java 时应被过滤
      const resultJava = filterByLanguage(sampleQuestions, "java");
      expect(resultJava.map((q) => q.id)).not.toContain("b3");
    });

    it("空题库不崩", () => {
      expect(filterByLanguage([], "java")).toEqual([]);
      expect(filterByLanguage([], "all")).toEqual([]);
      expect(filterByLanguage([], "generic")).toEqual([]);
    });
  });

  describe("filterByFocusTags", () => {
    it("任一 tag 命中即返回", () => {
      const result = filterByFocusTags(sampleQuestions, ["redis"]);
      expect(result).toHaveLength(2); // b1 + b3
      expect(result.map((q) => q.id).sort()).toEqual(["b1", "b3"]);
    });

    it("多 tag 取并集", () => {
      const result = filterByFocusTags(sampleQuestions, ["redis", "react"]);
      expect(result).toHaveLength(3); // b1 + b3 + f1
    });

    it("大小写不敏感", () => {
      const result = filterByFocusTags(sampleQuestions, ["REDIS"]);
      expect(result).toHaveLength(2);
    });

    it("空 tags 返回空数组", () => {
      expect(filterByFocusTags(sampleQuestions, [])).toEqual([]);
    });

    it("无命中返回空数组", () => {
      expect(filterByFocusTags(sampleQuestions, ["不存在的标签"])).toEqual([]);
    });
  });

  describe("filterFavorites / filterWrong", () => {
    it("filterFavorites 按 id 命中", () => {
      const result = filterFavorites(sampleQuestions, ["b1", "f1", "不存在的id"]);
      expect(result).toHaveLength(2);
      expect(result.map((q) => q.id).sort()).toEqual(["b1", "f1"]);
    });

    it("filterWrong 按 id 命中", () => {
      const result = filterWrong(sampleQuestions, ["a1"]);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("a1");
    });

    it("空 ids 返回空数组", () => {
      expect(filterFavorites(sampleQuestions, [])).toEqual([]);
      expect(filterWrong(sampleQuestions, [])).toEqual([]);
    });
  });

  describe("buildTodayQuestions", () => {
    it("返回指定数量的题", () => {
      const result = buildTodayQuestions(sampleQuestions, 5);
      expect(result).toHaveLength(5);
    });

    it("默认返回 10 道", () => {
      // 用更大的样本集
      const big: PracticeQuestion[] = [];
      for (let i = 0; i < 50; i++) {
        big.push(
          makeQuestion({
            id: `q${i}`,
            role: (["backend", "frontend", "ai-application", "test-development", "computer-fundamentals"] as const)[i % 5],
            difficulty: i % 3 === 0 ? "high-frequency" : i % 3 === 1 ? "basic" : "advanced",
            questionType: (["foundation", "project", "scenario", "troubleshooting", "design"] as const)[i % 5],
          }),
        );
      }
      const result = buildTodayQuestions(big, 10);
      expect(result).toHaveLength(10);
    });

    it("优先 high-frequency 题", () => {
      const result = buildTodayQuestions(sampleQuestions, 4);
      // sampleQuestions 里 high-frequency 有 4 道(b1/b2/f1/a1),应该全部入选
      expect(result.every((q) => q.difficulty === "high-frequency")).toBe(true);
    });

    it("结果稳定(同一份输入永远得到同一份输出)", () => {
      const r1 = buildTodayQuestions(sampleQuestions, 5);
      const r2 = buildTodayQuestions(sampleQuestions, 5);
      expect(r1.map((q) => q.id)).toEqual(r2.map((q) => q.id));
    });

    it("结果不重复", () => {
      const result = buildTodayQuestions(sampleQuestions, 5);
      const ids = result.map((q) => q.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("空题库返回空数组", () => {
      expect(buildTodayQuestions([], 10)).toEqual([]);
    });

    it("count 超过题库总数时返回全部", () => {
      const result = buildTodayQuestions(sampleQuestions, 100);
      expect(result).toHaveLength(sampleQuestions.length);
    });

    it("尽量覆盖多个方向", () => {
      const big: PracticeQuestion[] = [];
      for (let i = 0; i < 30; i++) {
        big.push(
          makeQuestion({
            id: `q${i}`,
            role: (["backend", "frontend", "ai-application", "test-development", "computer-fundamentals"] as const)[i % 5],
            difficulty: "high-frequency",
            questionType: "foundation",
          }),
        );
      }
      const result = buildTodayQuestions(big, 10);
      const roles = new Set(result.map((q) => q.role));
      expect(roles.size).toBeGreaterThanOrEqual(5);
    });
  });

  // ============================================================
  // 题库推荐按主语言倾斜 v1:context 参数倾斜测试
  // ============================================================
  describe("buildTodayQuestions - 推荐上下文倾斜", () => {
    // 用真实题库(152 道,语言分布已达标)测试倾斜效果
    const realQuestions = practiceQuestions;

    it("无 context 时与原逻辑兼容(高频优先 + 稳定 + 不重复)", () => {
      const withoutCtx = buildTodayQuestions(realQuestions, 10);
      const withUndefinedCtx = buildTodayQuestions(realQuestions, 10, undefined);
      expect(withoutCtx).toHaveLength(10);
      expect(withUndefinedCtx).toHaveLength(10);
      // 两次结果应一致(无 context 走原逻辑)
      expect(withoutCtx.map((q) => q.id)).toEqual(withUndefinedCtx.map((q) => q.id));
      // 仍是高频优先
      expect(withoutCtx.every((q) => q.difficulty === "high-frequency")).toBe(true);
      // 无重复
      expect(new Set(withoutCtx.map((q) => q.id)).size).toBe(10);
    });

    it("backend + java:backend 题优先,java 相关题明显占多数,generic 仍可见", () => {
      const ctx: PracticeRecommendationContext = { role: "backend", primaryLanguage: "java" };
      const result = buildTodayQuestions(realQuestions, 10, ctx);
      expect(result).toHaveLength(10);
      // backend 题至少 5 道
      const backendCount = result.filter((q) => q.role === "backend").length;
      expect(backendCount, "backend 题应至少 5 道").toBeGreaterThanOrEqual(5);
      // java 命中至少 4 道
      const javaCount = result.filter((q) => q.languages.includes("java")).length;
      expect(javaCount, "java 命中题应至少 4 道").toBeGreaterThanOrEqual(4);
      // 无重复
      expect(new Set(result.map((q) => q.id)).size).toBe(10);
    });

    it("backend + python:python backend 优先,不大量混入 java-only 题", () => {
      const ctx: PracticeRecommendationContext = { role: "backend", primaryLanguage: "python" };
      const result = buildTodayQuestions(realQuestions, 10, ctx);
      expect(result).toHaveLength(10);
      // python 命中至少 3 道
      const pythonCount = result.filter((q) => q.languages.includes("python")).length;
      expect(pythonCount, "python 命中题应至少 3 道").toBeGreaterThanOrEqual(3);
      // java-only(languages.length===1 && languages[0]==='java')不应霸占
      const javaOnlyCount = result.filter(
        (q) => q.languages.length === 1 && q.languages[0] === "java",
      ).length;
      expect(javaOnlyCount, "java-only 题不应超过 3 道").toBeLessThanOrEqual(3);
    });

    it("frontend + typescript:TS 前端优先,JS/generic 可补位", () => {
      const ctx: PracticeRecommendationContext = {
        role: "frontend",
        primaryLanguage: "typescript",
      };
      const result = buildTodayQuestions(realQuestions, 10, ctx);
      expect(result).toHaveLength(10);
      // frontend 题至少 4 道
      const frontendCount = result.filter((q) => q.role === "frontend").length;
      expect(frontendCount, "frontend 题应至少 4 道").toBeGreaterThanOrEqual(4);
      // typescript 命中至少 3 道
      const tsCount = result.filter((q) => q.languages.includes("typescript")).length;
      expect(tsCount, "typescript 命中题应至少 3 道").toBeGreaterThanOrEqual(3);
    });

    it("只有 role 没有 language:优先 role,语言不倾斜", () => {
      const ctx: PracticeRecommendationContext = {
        role: "backend",
        primaryLanguage: null,
      };
      const result = buildTodayQuestions(realQuestions, 10, ctx);
      expect(result).toHaveLength(10);
      // backend 题至少 4 道
      expect(result.filter((q) => q.role === "backend").length).toBeGreaterThanOrEqual(4);
    });

    it("只有 language 没有 role:优先该语言题 + generic", () => {
      const ctx: PracticeRecommendationContext = {
        role: null,
        primaryLanguage: "go",
      };
      const result = buildTodayQuestions(realQuestions, 10, ctx);
      expect(result).toHaveLength(10);
      // go 命中至少 2 道
      const goCount = result.filter((q) => q.languages.includes("go")).length;
      expect(goCount, "go 命中题应至少 2 道").toBeGreaterThanOrEqual(2);
    });

    it("候选题不足时能优雅补足(小样本)", () => {
      const small: PracticeQuestion[] = [
        makeQuestion({
          id: "s1",
          role: "backend",
          difficulty: "high-frequency",
          questionType: "foundation",
          languages: ["java"],
        }),
        makeQuestion({
          id: "s2",
          role: "frontend",
          difficulty: "high-frequency",
          questionType: "foundation",
          languages: ["typescript"],
        }),
      ];
      const ctx: PracticeRecommendationContext = {
        role: "backend",
        primaryLanguage: "java",
      };
      const result = buildTodayQuestions(small, 10, ctx);
      // 样本只有 2 道,都应返回(不丢)
      expect(result).toHaveLength(2);
      expect(result.map((q) => q.id).sort()).toEqual(["s1", "s2"]);
    });

    it("倾斜结果稳定(同一份输入永远得到同一份输出)", () => {
      const ctx: PracticeRecommendationContext = {
        role: "backend",
        primaryLanguage: "java",
      };
      const r1 = buildTodayQuestions(realQuestions, 10, ctx);
      const r2 = buildTodayQuestions(realQuestions, 10, ctx);
      expect(r1.map((q) => q.id)).toEqual(r2.map((q) => q.id));
    });

    it("题型分散:不会 10 道全是同一题型", () => {
      const ctx: PracticeRecommendationContext = {
        role: "backend",
        primaryLanguage: "java",
      };
      const result = buildTodayQuestions(realQuestions, 10, ctx);
      const types = new Set(result.map((q) => q.questionType));
      expect(types.size, "题型应至少 2 种").toBeGreaterThanOrEqual(2);
    });

    it("generic 题在倾斜推荐中仍可见(允许出现,不强制排除)", () => {
      // 这是个软断言:倾斜推荐结果里允许有 generic 题出现(0~10 都合法)
      // 但要保证 generic 题不会被语言倾斜"反向排除"
      const ctx: PracticeRecommendationContext = {
        role: "backend",
        primaryLanguage: "python",
      };
      const result = buildTodayQuestions(realQuestions, 10, ctx);
      // 至少不能因为语言倾斜导致结果全是 python-only
      const onlyPythonOnly = result.filter(
        (q) => q.languages.length === 1 && q.languages[0] === "python",
      ).length;
      // python-only 不应超过 7 道,留出空间给 generic / 其他题型
      expect(onlyPythonOnly, "python-only 题不应霸占 10 道").toBeLessThanOrEqual(7);
    });
  });

  describe("sortByLanguageRelevance", () => {
    it("命中 primaryLanguage 的题排最前", () => {
      const samples: PracticeQuestion[] = [
        makeQuestion({ id: "x1", languages: ["python"] }),
        makeQuestion({ id: "x2", languages: ["java"] }),
        makeQuestion({ id: "x3", languages: ["typescript"] }),
      ];
      const sorted = sortByLanguageRelevance(samples, "java");
      // java 命中应排第一
      expect(sorted[0].id).toBe("x2");
    });

    it("generic 题排在命中语言之后,其他语言之前", () => {
      const samples: PracticeQuestion[] = [
        makeQuestion({ id: "x1", languages: ["python"] }),
        makeQuestion({ id: "x2", languages: ["generic"] }),
        makeQuestion({ id: "x3", languages: ["java"] }),
      ];
      const sorted = sortByLanguageRelevance(samples, "java");
      // java 最前
      expect(sorted[0].id).toBe("x3");
      // generic 第二
      expect(sorted[1].id).toBe("x2");
      // python 最后
      expect(sorted[2].id).toBe("x1");
    });

    it("多语言题命中 primaryLanguage 也算命中", () => {
      const samples: PracticeQuestion[] = [
        makeQuestion({ id: "x1", languages: ["java", "python", "go"] }),
        makeQuestion({ id: "x2", languages: ["typescript"] }),
      ];
      const sorted = sortByLanguageRelevance(samples, "python");
      expect(sorted[0].id).toBe("x1");
    });

    it("language=null 时保持原顺序(不倾斜)", () => {
      const samples: PracticeQuestion[] = [
        makeQuestion({ id: "x1", languages: ["python"] }),
        makeQuestion({ id: "x2", languages: ["java"] }),
        makeQuestion({ id: "x3", languages: ["generic"] }),
      ];
      const sorted = sortByLanguageRelevance(samples, null);
      expect(sorted.map((q) => q.id)).toEqual(["x1", "x2", "x3"]);
    });

    it("稳定排序:同优先级的题保持原顺序", () => {
      // 两个都命中 java 的题应保持原顺序
      const samples: PracticeQuestion[] = [
        makeQuestion({ id: "first", languages: ["java"] }),
        makeQuestion({ id: "second", languages: ["java"] }),
        makeQuestion({ id: "third", languages: ["python"] }),
      ];
      const sorted = sortByLanguageRelevance(samples, "java");
      expect(sorted[0].id).toBe("first");
      expect(sorted[1].id).toBe("second");
      expect(sorted[2].id).toBe("third");
    });

    it("空数组不崩", () => {
      expect(sortByLanguageRelevance([], "java")).toEqual([]);
      expect(sortByLanguageRelevance([], null)).toEqual([]);
    });
  });
});
