import { describe, expect, it } from "vitest";

import { PersistedJobTargetAnalysis } from "@/lib/client/job-target-cache";
import {
  buildRecommendationContextFromCache,
  mapDirectionToRole,
} from "./recommendation-context";

describe("mapDirectionToRole", () => {
  it("后端 -> backend", () => {
    expect(mapDirectionToRole("后端")).toBe("backend");
  });

  it("前端 -> frontend", () => {
    expect(mapDirectionToRole("前端")).toBe("frontend");
  });

  it("AI 应用 -> ai-application", () => {
    expect(mapDirectionToRole("AI 应用")).toBe("ai-application");
  });

  it("测开 -> test-development", () => {
    expect(mapDirectionToRole("测开")).toBe("test-development");
  });

  it("综合 / 其他 / 空 -> null(不强映射)", () => {
    expect(mapDirectionToRole("综合")).toBeNull();
    expect(mapDirectionToRole("其他")).toBeNull();
    expect(mapDirectionToRole("")).toBeNull();
    expect(mapDirectionToRole("   ")).toBeNull();
  });

  it("带空格 / 全半角差异仍能命中", () => {
    expect(mapDirectionToRole(" 后端 ")).toBe("backend");
    expect(mapDirectionToRole("AI应用")).toBe("ai-application");
    expect(mapDirectionToRole("ai 应用")).toBe("ai-application");
  });
});

describe("buildRecommendationContextFromCache", () => {
  it("null 缓存返回空 context,hasContext=false", () => {
    const ctx = buildRecommendationContextFromCache(null);
    expect(ctx.role).toBeNull();
    expect(ctx.primaryLanguage).toBeNull();
    expect(ctx.hasContext).toBe(false);
  });

  it("缓存里有 direction + primaryLanguage 时正确提取", () => {
    const cache: PersistedJobTargetAnalysis = {
      jobTargetId: "jt-1",
      packId: "pack-1",
      jdText: "Spring Boot 后端开发",
      result: {
        company: "Test",
        roleTitle: "后端",
        keywords: ["Spring Boot"],
        focusAreas: ["Java"],
        suggestedScenarios: [],
        practiceTopics: [],
        direction: "后端",
        primaryLanguage: "java",
      } as never,
      createdAt: "2026-01-01",
    };
    const ctx = buildRecommendationContextFromCache(cache);
    expect(ctx.role).toBe("backend");
    expect(ctx.primaryLanguage).toBe("java");
    expect(ctx.hasContext).toBe(true);
  });

  it("缓存有 direction 但 primaryLanguage=null 也算有 context", () => {
    const cache: PersistedJobTargetAnalysis = {
      jobTargetId: "jt-2",
      packId: "pack-2",
      jdText: "前端 React",
      result: {
        company: "Test",
        roleTitle: "前端",
        keywords: ["React"],
        focusAreas: [],
        suggestedScenarios: [],
        practiceTopics: [],
        direction: "前端",
        primaryLanguage: null,
      } as never,
      createdAt: "2026-01-01",
    };
    const ctx = buildRecommendationContextFromCache(cache);
    expect(ctx.role).toBe("frontend");
    expect(ctx.primaryLanguage).toBeNull();
    expect(ctx.hasContext).toBe(true);
  });

  it("direction 不可识别但 primaryLanguage 有值时,role=null 但 hasContext=true", () => {
    const cache: PersistedJobTargetAnalysis = {
      jobTargetId: "jt-3",
      packId: "pack-3",
      jdText: "综合岗位",
      result: {
        company: "Test",
        roleTitle: "综合",
        keywords: [],
        focusAreas: [],
        suggestedScenarios: [],
        practiceTopics: [],
        direction: "综合",
        primaryLanguage: "python",
      } as never,
      createdAt: "2026-01-01",
    };
    const ctx = buildRecommendationContextFromCache(cache);
    expect(ctx.role).toBeNull();
    expect(ctx.primaryLanguage).toBe("python");
    expect(ctx.hasContext).toBe(true);
  });

  it("缓存无 direction 字段时 role=null", () => {
    const cache: PersistedJobTargetAnalysis = {
      jobTargetId: "jt-4",
      packId: "pack-4",
      jdText: "老缓存没 direction",
      result: {
        company: "Test",
        roleTitle: "实习",
        keywords: [],
        focusAreas: [],
        suggestedScenarios: [],
        practiceTopics: [],
        // direction 缺失
        primaryLanguage: "go",
      } as never,
      createdAt: "2026-01-01",
    };
    const ctx = buildRecommendationContextFromCache(cache);
    expect(ctx.role).toBeNull();
    expect(ctx.primaryLanguage).toBe("go");
    expect(ctx.hasContext).toBe(true);
  });

  it("manualLanguage=auto 不覆盖推断结果", () => {
    const cache: PersistedJobTargetAnalysis = {
      jobTargetId: "jt-5",
      packId: "pack-5",
      jdText: "Python 后端",
      result: {
        company: "Test",
        roleTitle: "后端",
        keywords: [],
        focusAreas: [],
        suggestedScenarios: [],
        practiceTopics: [],
        direction: "后端",
        primaryLanguage: "python",
      } as never,
      manualLanguage: "auto",
      createdAt: "2026-01-01",
    };
    const ctx = buildRecommendationContextFromCache(cache);
    // auto 退回推断的 python
    expect(ctx.primaryLanguage).toBe("python");
  });

  it("manualLanguage=具体语言 覆盖推断结果", () => {
    const cache: PersistedJobTargetAnalysis = {
      jobTargetId: "jt-6",
      packId: "pack-6",
      jdText: "Spring Boot(用户手动改成 Python 练习)",
      result: {
        company: "Test",
        roleTitle: "后端",
        keywords: [],
        focusAreas: [],
        suggestedScenarios: [],
        practiceTopics: [],
        direction: "后端",
        primaryLanguage: "java",
      } as never,
      manualLanguage: "python",
      createdAt: "2026-01-01",
    };
    const ctx = buildRecommendationContextFromCache(cache);
    // 用户手动选的优先
    expect(ctx.primaryLanguage).toBe("python");
    expect(ctx.role).toBe("backend");
  });

  it("manualLanguage=generic 不当作有效语言", () => {
    const cache: PersistedJobTargetAnalysis = {
      jobTargetId: "jt-7",
      packId: "pack-7",
      jdText: "前端",
      result: {
        company: "Test",
        roleTitle: "前端",
        keywords: [],
        focusAreas: [],
        suggestedScenarios: [],
        practiceTopics: [],
        direction: "前端",
        primaryLanguage: "typescript",
      } as never,
      manualLanguage: "generic",
      createdAt: "2026-01-01",
    };
    const ctx = buildRecommendationContextFromCache(cache);
    // generic 不算手动选择,退回推断的 typescript
    expect(ctx.primaryLanguage).toBe("typescript");
  });
});
