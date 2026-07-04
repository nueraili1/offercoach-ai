import { describe, expect, it } from "vitest";

import { normalizeParseResult } from "./normalize";
import type { JobTargetParseResult } from "@/types";

describe("normalizeParseResult", () => {
  it("保留已有的基础字段", () => {
    const input: JobTargetParseResult = {
      company: "字节跳动",
      roleTitle: "后端开发实习生",
      keywords: ["Java", "MySQL"],
      focusAreas: ["项目深度"],
      suggestedScenarios: ["backend-intern"],
      practiceTopics: ["Redis 缓存"],
    };
    const result = normalizeParseResult(input);
    expect(result.company).toBe("字节跳动");
    expect(result.roleTitle).toBe("后端开发实习生");
    expect(result.keywords).toEqual(["Java", "MySQL"]);
    expect(result.focusAreas).toEqual(["项目深度"]);
    expect(result.suggestedScenarios).toEqual(["backend-intern"]);
    expect(result.practiceTopics).toEqual(["Redis 缓存"]);
  });

  it("缺失新字段时填默认值,保证旧缓存兼容", () => {
    const input: JobTargetParseResult = {
      company: "某公司",
      roleTitle: "前端实习生",
      keywords: ["React"],
      focusAreas: ["项目表达"],
      suggestedScenarios: ["frontend-intern"],
      practiceTopics: ["React 渲染"],
    };
    const result = normalizeParseResult(input);
    expect(result.technicalKeywords).toEqual([]);
    expect(result.engineeringKeywords).toEqual([]);
    expect(result.direction).toBe("");
    expect(result.difficultyLevel).toBe("");
    expect(result.interviewStyle).toBe("");
    expect(result.weakPoints).toEqual([]);
    expect(result.generatedFrom).toBe("jd-text");
    expect(result.sourceMeta).toBeUndefined();
  });

  it("保留新字段的原值", () => {
    const input = {
      company: "某公司",
      roleTitle: "大模型应用实习生",
      keywords: ["Python"],
      focusAreas: ["RAG"],
      suggestedScenarios: ["ai-application"],
      practiceTopics: ["RAG 检索"],
      technicalKeywords: ["LangChain", "RAG"],
      engineeringKeywords: ["高并发", "向量检索"],
      direction: "AI 应用",
      difficultyLevel: "项目要求高",
      interviewStyle: "偏项目深挖",
      weakPoints: [
        { title: "只会背概念", detail: "不会讲项目落地" },
      ],
      generatedFrom: "ocr-image" as const,
      sourceMeta: { ocrConfidence: 0.92, originalTextLength: 1234 },
    };
    const result = normalizeParseResult(input);
    expect(result.technicalKeywords).toEqual(["LangChain", "RAG"]);
    expect(result.engineeringKeywords).toEqual(["高并发", "向量检索"]);
    expect(result.direction).toBe("AI 应用");
    expect(result.difficultyLevel).toBe("项目要求高");
    expect(result.interviewStyle).toBe("偏项目深挖");
    expect(result.weakPoints).toEqual([{ title: "只会背概念", detail: "不会讲项目落地" }]);
    expect(result.generatedFrom).toBe("ocr-image");
    expect(result.sourceMeta).toEqual({ ocrConfidence: 0.92, originalTextLength: 1234 });
  });

  it("过滤掉 weakPoints 中的空项", () => {
    const input = {
      company: "某公司",
      roleTitle: "后端",
      keywords: ["Java"],
      focusAreas: ["项目"],
      suggestedScenarios: ["backend-intern"],
      practiceTopics: ["Redis"],
      weakPoints: [
        { title: "有效", detail: "有效详情" },
        { title: "", detail: "空标题" },
        { title: "只有标题", detail: "" },
        null as unknown as { title: string; detail: string },
      ],
    };
    const result = normalizeParseResult(input);
    expect(result.weakPoints).toHaveLength(1);
    expect(result.weakPoints[0].title).toBe("有效");
  });

  it("过滤掉关键词数组中的空字符串", () => {
    const input = {
      company: "某公司",
      roleTitle: "后端",
      keywords: ["Java", "", "  ", "MySQL"],
      focusAreas: ["项目"],
      suggestedScenarios: ["backend-intern"],
      practiceTopics: ["Redis"],
      technicalKeywords: ["Spring", "", "Redis"],
      engineeringKeywords: ["", "  "],
    };
    const result = normalizeParseResult(input);
    expect(result.keywords).toEqual(["Java", "MySQL"]);
    expect(result.technicalKeywords).toEqual(["Spring", "Redis"]);
    expect(result.engineeringKeywords).toEqual([]);
  });

  it("显式传入 generatedFrom 时优先用传入值", () => {
    const input: JobTargetParseResult = {
      company: "某公司",
      roleTitle: "后端",
      keywords: ["Java"],
      focusAreas: ["项目"],
      suggestedScenarios: ["backend-intern"],
      practiceTopics: ["Redis"],
    };
    const result = normalizeParseResult(input, { generatedFrom: "ocr-image" });
    expect(result.generatedFrom).toBe("ocr-image");
  });

  it("isMockFallback 时 generatedFrom 默认为 mock", () => {
    const input: JobTargetParseResult = {
      company: "某公司",
      roleTitle: "后端",
      keywords: ["Java"],
      focusAreas: ["项目"],
      suggestedScenarios: ["backend-intern"],
      practiceTopics: ["Redis"],
      isMockFallback: true,
    };
    const result = normalizeParseResult(input);
    expect(result.generatedFrom).toBe("mock");
  });

  // ============================================================
  // 多语言能力 v1:主语言合并逻辑
  // ============================================================
  describe("primaryLanguage 合并", () => {
    it("用户手动覆盖优先于推断", () => {
      const input: JobTargetParseResult = {
        company: "某公司",
        roleTitle: "后端",
        keywords: ["Java"],
        focusAreas: ["项目"],
        suggestedScenarios: ["backend-intern"],
        practiceTopics: ["Redis"],
        primaryLanguage: "java", // 推断出来的
      };
      const result = normalizeParseResult(input, { manualLanguage: "python" });
      expect(result.primaryLanguage).toBe("python");
      expect(result.languageSource).toBe("manual");
    });

    it("manualLanguage 为 auto 退回推断", () => {
      const input: JobTargetParseResult = {
        company: "某公司",
        roleTitle: "后端",
        keywords: ["Java"],
        focusAreas: ["项目"],
        suggestedScenarios: ["backend-intern"],
        practiceTopics: ["Redis"],
        primaryLanguage: "java",
        matchedLanguages: ["java"],
      };
      const result = normalizeParseResult(input, { manualLanguage: null });
      expect(result.primaryLanguage).toBe("java");
      expect(result.languageSource).toBe("inferred");
    });

    it("缓存恢复的 manual 直接保留(不再推断)", () => {
      const input: JobTargetParseResult = {
        company: "某公司",
        roleTitle: "后端",
        keywords: ["Java"],
        focusAreas: ["项目"],
        suggestedScenarios: ["backend-intern"],
        practiceTopics: ["Redis"],
        primaryLanguage: "python",
        matchedLanguages: ["python"],
        languageSource: "manual",
      };
      // 即使传了 manualLanguage=null,也应该保留缓存里的 manual
      const result = normalizeParseResult(input, { manualLanguage: null });
      expect(result.primaryLanguage).toBe("python");
      expect(result.languageSource).toBe("manual");
      expect(result.matchedLanguages).toEqual(["python"]);
    });

    it("缓存恢复的 manual 优先于调用方传的 manualLanguage", () => {
      // 用户在 workbench 里改了 JD 文本但语言还保留 manual 选择
      const input: JobTargetParseResult = {
        company: "某公司",
        roleTitle: "后端",
        keywords: ["Java"],
        focusAreas: ["项目"],
        suggestedScenarios: ["backend-intern"],
        practiceTopics: ["Redis"],
        primaryLanguage: "go",
        matchedLanguages: ["go"],
        languageSource: "manual",
      };
      const result = normalizeParseResult(input, { manualLanguage: "python" });
      // 已有 manual 优先
      expect(result.primaryLanguage).toBe("go");
      expect(result.languageSource).toBe("manual");
    });

    it("无 manualLanguage 且无 primaryLanguage -> unknown", () => {
      const input: JobTargetParseResult = {
        company: "某公司",
        roleTitle: "后端",
        keywords: ["Java"],
        focusAreas: ["项目"],
        suggestedScenarios: ["backend-intern"],
        practiceTopics: ["Redis"],
      };
      const result = normalizeParseResult(input);
      expect(result.primaryLanguage).toBeNull();
      expect(result.languageSource).toBe("unknown");
      expect(result.matchedLanguages).toEqual([]);
    });

    it("matchedLanguages 缺失时用 primary 补齐为单元素数组", () => {
      const input: JobTargetParseResult = {
        company: "某公司",
        roleTitle: "后端",
        keywords: ["Java"],
        focusAreas: ["项目"],
        suggestedScenarios: ["backend-intern"],
        practiceTopics: ["Redis"],
        primaryLanguage: "java",
      };
      const result = normalizeParseResult(input);
      expect(result.matchedLanguages).toEqual(["java"]);
    });

    it("inferLanguageFromInput=false 时不走推断分支", () => {
      const input: JobTargetParseResult = {
        company: "某公司",
        roleTitle: "后端",
        keywords: ["Java"],
        focusAreas: ["项目"],
        suggestedScenarios: ["backend-intern"],
        practiceTopics: ["Redis"],
        primaryLanguage: "java",
      };
      // 显式跳过推断:即使 raw 上有 primaryLanguage 也不会用
      const result = normalizeParseResult(input, {
        manualLanguage: null,
        inferLanguageFromInput: false,
      });
      expect(result.primaryLanguage).toBeNull();
      expect(result.languageSource).toBe("unknown");
    });
  });
});
