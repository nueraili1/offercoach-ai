import { describe, expect, it } from "vitest";

import { practiceQuestions } from "@/lib/mocks/data";
import { PracticeDifficulty, PracticeQuestion, PracticeQuestionType, PracticeRole, ProgrammingLanguage } from "@/types";

const VALID_ROLES: PracticeRole[] = [
  "backend",
  "frontend",
  "ai-application",
  "test-development",
  "computer-fundamentals",
];

const VALID_DIFFICULTIES: PracticeDifficulty[] = ["basic", "advanced", "high-frequency"];

const VALID_QUESTION_TYPES: PracticeQuestionType[] = [
  "foundation",
  "project",
  "scenario",
  "troubleshooting",
  "design",
];

const VALID_LANGUAGES: ProgrammingLanguage[] = [
  "java",
  "python",
  "go",
  "typescript",
  "javascript",
  "cpp",
  "generic",
];

const EXPECTED_PER_ROLE: Record<PracticeRole, number> = {
  backend: 40,
  frontend: 28,
  "ai-application": 32,
  "test-development": 28,
  "computer-fundamentals": 24,
};

const EXPECTED_TOTAL = 152; // 40 + 28 + 32 + 28 + 24

describe("practiceQuestions 数据完整性", () => {
  it(`题库总数 = ${EXPECTED_TOTAL}`, () => {
    expect(practiceQuestions).toHaveLength(EXPECTED_TOTAL);
  });

  it("每个 role 题量达到 v1 深化目标", () => {
    for (const role of VALID_ROLES) {
      const count = practiceQuestions.filter((q) => q.role === role).length;
      expect(count, `role=${role} 应有 ${EXPECTED_PER_ROLE[role]} 题`).toBe(
        EXPECTED_PER_ROLE[role],
      );
    }
  });

  it("每道题都包含必需字段且非空", () => {
    for (const q of practiceQuestions) {
      expect(q.id, `id 缺失`).toBeTruthy();
      expect(q.title, `${q.id} title 缺失`).toBeTruthy();
      expect(q.summary, `${q.id} summary 缺失`).toBeTruthy();
      expect(q.answer, `${q.id} answer 缺失`).toBeTruthy();
      expect(q.followups, `${q.id} followups 缺失`).toBeDefined();
      expect(q.followups.length, `${q.id} followups 至少 1 个`).toBeGreaterThanOrEqual(1);
      expect(q.category, `${q.id} category 缺失`).toBeTruthy();
      expect(q.tags, `${q.id} tags 缺失`).toBeDefined();
      expect(q.tags.length, `${q.id} tags 至少 1 个`).toBeGreaterThanOrEqual(1);
      expect(q.role, `${q.id} role 缺失`).toBeDefined();
      expect(q.questionType, `${q.id} questionType 缺失`).toBeDefined();
      expect(q.difficulty, `${q.id} difficulty 缺失`).toBeDefined();
    }
  });

  it("difficulty 只允许 basic / advanced / high-frequency", () => {
    for (const q of practiceQuestions) {
      expect(VALID_DIFFICULTIES, `${q.id} difficulty=${q.difficulty} 非法`).toContain(q.difficulty);
    }
  });

  it("role 只允许 5 个定义值", () => {
    for (const q of practiceQuestions) {
      expect(VALID_ROLES, `${q.id} role=${q.role} 非法`).toContain(q.role);
    }
  });

  it("questionType 只允许定义值", () => {
    for (const q of practiceQuestions) {
      expect(VALID_QUESTION_TYPES, `${q.id} questionType=${q.questionType} 非法`).toContain(
        q.questionType,
      );
    }
  });

  it("id 唯一不重复", () => {
    const ids = practiceQuestions.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("每个方向题型分布符合深化要求(foundation/project/scenario/troubleshooting 充足)", () => {
    for (const role of VALID_ROLES) {
      const roleQuestions = practiceQuestions.filter((q) => q.role === role);
      const typeCount = (type: PracticeQuestionType) =>
        roleQuestions.filter((q) => q.questionType === type).length;
      expect(typeCount("foundation"), `${role} foundation 不足`).toBeGreaterThanOrEqual(8);
      expect(typeCount("project"), `${role} project 不足`).toBeGreaterThanOrEqual(4);
      expect(typeCount("scenario"), `${role} scenario 不足`).toBeGreaterThanOrEqual(4);
      expect(typeCount("troubleshooting"), `${role} troubleshooting 不足`).toBeGreaterThanOrEqual(
        3,
      );
      expect(typeCount("design"), `${role} design 不足`).toBeGreaterThanOrEqual(1);
    }
  });

  it("每个方向至少 5 道 high-frequency 题(深化后)", () => {
    for (const role of VALID_ROLES) {
      const hfCount = practiceQuestions.filter(
        (q) => q.role === role && q.difficulty === "high-frequency",
      ).length;
      expect(hfCount, `${role} high-frequency 不足 5 道`).toBeGreaterThanOrEqual(5);
    }
  });

  it("tags 全部使用英文小写(规范 kebab-case)", () => {
    for (const q of practiceQuestions) {
      for (const tag of q.tags) {
        // 不允许大写字母(kebab-case 规范)
        expect(tag, `${q.id} tag="${tag}" 含大写`).toMatch(/^[a-z0-9-]+$/);
      }
    }
  });

  // ============================================================
  // 多语言能力 v1:languages 元数据完整性
  // ============================================================
  it("每道题都有 languages 数组(非空)", () => {
    for (const q of practiceQuestions) {
      expect(q.languages, `${q.id} languages 缺失`).toBeDefined();
      expect(Array.isArray(q.languages), `${q.id} languages 必须是数组`).toBe(true);
      expect(q.languages!.length, `${q.id} languages 至少 1 个`).toBeGreaterThanOrEqual(1);
    }
  });

  it("languages 只允许 7 个定义值", () => {
    for (const q of practiceQuestions) {
      for (const lang of q.languages!) {
        expect(VALID_LANGUAGES, `${q.id} language="${lang}" 非法`).toContain(lang);
      }
    }
  });

  // ============================================================
  // 语言专属题库深化 v1:语言分布显著提升 + 专属题断言
  // ============================================================
  it("backend 40 道里:java >= 28, python >= 22, go >= 22", () => {
    const backendQs = practiceQuestions.filter((q) => q.role === "backend");
    const count = (lang: ProgrammingLanguage) =>
      backendQs.filter((q) => q.languages!.includes(lang)).length;
    expect(count("java"), "backend java 适用题不足 28").toBeGreaterThanOrEqual(28);
    expect(count("python"), "backend python 适用题不足 22").toBeGreaterThanOrEqual(22);
    expect(count("go"), "backend go 适用题不足 22").toBeGreaterThanOrEqual(22);
  });

  it("backend 40 道里:Java/Python/Go 专属题(languages.length===1)各 >= 6", () => {
    const backendQs = practiceQuestions.filter((q) => q.role === "backend");
    const exclusiveCount = (lang: ProgrammingLanguage) =>
      backendQs.filter((q) => q.languages!.length === 1 && q.languages![0] === lang).length;
    expect(exclusiveCount("java"), "backend java 专属题不足 6").toBeGreaterThanOrEqual(6);
    expect(exclusiveCount("python"), "backend python 专属题不足 6").toBeGreaterThanOrEqual(6);
    expect(exclusiveCount("go"), "backend go 专属题不足 6").toBeGreaterThanOrEqual(6);
  });

  it("frontend 28 道里:typescript >= 25, javascript >= 21", () => {
    const frontendQs = practiceQuestions.filter((q) => q.role === "frontend");
    const count = (lang: ProgrammingLanguage) =>
      frontendQs.filter((q) => q.languages!.includes(lang)).length;
    expect(count("typescript"), "frontend typescript 适用题不足 25").toBeGreaterThanOrEqual(25);
    expect(count("javascript"), "frontend javascript 适用题不足 21").toBeGreaterThanOrEqual(21);
  });

  it("frontend 28 道里:TS 专属题 >= 5, JS 专属题 >= 3", () => {
    const frontendQs = practiceQuestions.filter((q) => q.role === "frontend");
    const exclusiveCount = (lang: ProgrammingLanguage) =>
      frontendQs.filter((q) => q.languages!.length === 1 && q.languages![0] === lang).length;
    expect(exclusiveCount("typescript"), "frontend ts 专属题不足 5").toBeGreaterThanOrEqual(5);
    expect(exclusiveCount("javascript"), "frontend js 专属题不足 3").toBeGreaterThanOrEqual(3);
  });

  it("ai-application 32 道里:python >= 26, typescript >= 24", () => {
    const aiQs = practiceQuestions.filter((q) => q.role === "ai-application");
    const count = (lang: ProgrammingLanguage) =>
      aiQs.filter((q) => q.languages!.includes(lang)).length;
    expect(count("python"), "ai-application python 适用题不足 26").toBeGreaterThanOrEqual(26);
    expect(count("typescript"), "ai-application typescript 适用题不足 24").toBeGreaterThanOrEqual(24);
  });

  it("ai-application 32 道里:Python 专属题 >= 6, TS 专属题 >= 4", () => {
    const aiQs = practiceQuestions.filter((q) => q.role === "ai-application");
    const exclusiveCount = (lang: ProgrammingLanguage) =>
      aiQs.filter((q) => q.languages!.length === 1 && q.languages![0] === lang).length;
    expect(exclusiveCount("python"), "ai-application python 专属题不足 6").toBeGreaterThanOrEqual(6);
    expect(exclusiveCount("typescript"), "ai-application ts 专属题不足 4").toBeGreaterThanOrEqual(4);
  });

  it("test-development 28 道里:python >= 23, java >= 24", () => {
    const testQs = practiceQuestions.filter((q) => q.role === "test-development");
    const count = (lang: ProgrammingLanguage) =>
      testQs.filter((q) => q.languages!.includes(lang)).length;
    expect(count("python"), "test-development python 适用题不足 23").toBeGreaterThanOrEqual(23);
    expect(count("java"), "test-development java 适用题不足 24").toBeGreaterThanOrEqual(24);
  });

  it("test-development 28 道里:Python 专属题 >= 4, Java 专属题 >= 4", () => {
    const testQs = practiceQuestions.filter((q) => q.role === "test-development");
    const exclusiveCount = (lang: ProgrammingLanguage) =>
      testQs.filter((q) => q.languages!.length === 1 && q.languages![0] === lang).length;
    expect(exclusiveCount("python"), "test-development python 专属题不足 4").toBeGreaterThanOrEqual(4);
    expect(exclusiveCount("java"), "test-development java 专属题不足 4").toBeGreaterThanOrEqual(4);
  });

  it("computer-fundamentals 24 道里:多数题仍覆盖多语言,不偏 Java", () => {
    const csQs = practiceQuestions.filter((q) => q.role === "computer-fundamentals");
    // 至少 16 道题覆盖 >= 3 种语言(说明多数是通用题)
    const multiLangCount = csQs.filter((q) => q.languages!.length >= 3).length;
    expect(multiLangCount, "computer-fundamentals 多语言题不足 16").toBeGreaterThanOrEqual(16);
    // java 不应该独占(java 专属题 = 0)
    const javaOnlyCount = csQs.filter(
      (q) => q.languages!.length === 1 && q.languages![0] === "java",
    ).length;
    expect(javaOnlyCount, "computer-fundamentals 不应出现 java 专属题").toBe(0);
  });

  it("原 12 道题 id 仍保留(向后兼容)", () => {
    const legacyIds = [
      "pq-redis-cache",
      "pq-mysql-index",
      "pq-transaction-isolation",
      "pq-react-render",
      "pq-js-event-loop",
      "pq-http-cache",
      "pq-os-thread",
      "pq-tcp-handshake",
      "pq-rag-eval",
      "pq-agent-design",
      "pq-test-case-design",
      "pq-automation-framework",
    ];
    const ids = new Set(practiceQuestions.map((q) => q.id));
    for (const id of legacyIds) {
      expect(ids.has(id), `原题 ${id} 未保留`).toBe(true);
    }
  });
});
