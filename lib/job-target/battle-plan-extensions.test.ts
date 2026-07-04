import { describe, expect, it } from "vitest";

import { parsedJDExample } from "@/lib/mocks/data";
import type { JobTargetParseResult } from "@/types";

import { buildJobSnapshot, buildKeywordGroups, buildRiskPoints } from "./battle-plan";

function makeJD(overrides: Partial<JobTargetParseResult> = {}): JobTargetParseResult {
  return { ...parsedJDExample, isMockFallback: false, ...overrides };
}

describe("buildJobSnapshot - 新增显式字段优先", () => {
  it("parsed.direction 优先于推断", () => {
    const snapshot = buildJobSnapshot(
      makeJD({
        direction: "AI 应用",
        suggestedScenarios: ["backend-intern"],
        keywords: ["Java"],
      }),
    );
    expect(snapshot.direction).toBe("AI 应用");
  });

  it("parsed.interviewStyle 优先于推断", () => {
    const snapshot = buildJobSnapshot(
      makeJD({
        interviewStyle: "偏系统设计",
        focusAreas: ["项目深度"],
      }),
    );
    expect(snapshot.style).toBe("偏系统设计");
  });

  it("parsed.difficultyLevel 优先于推断", () => {
    const snapshot = buildJobSnapshot(
      makeJD({
        difficultyLevel: "基础要求高",
        focusAreas: ["项目深度"],
      }),
    );
    expect(snapshot.difficulty).toBe("基础要求高");
  });

  it("缺省时仍按原推断逻辑", () => {
    const snapshot = buildJobSnapshot(
      makeJD({
        suggestedScenarios: ["backend-intern"],
        focusAreas: ["项目深度"],
      }),
    );
    expect(snapshot.direction).toBe("后端");
    expect(snapshot.style).toBe("偏项目深挖");
    expect(snapshot.difficulty).toBe("项目要求高");
  });
});

describe("buildKeywordGroups", () => {
  it("parsed.technicalKeywords 和 engineeringKeywords 都有时直接用", () => {
    const groups = buildKeywordGroups(
      makeJD({
        technicalKeywords: ["Redis", "MySQL", "Spring Boot"],
        engineeringKeywords: ["高并发", "微服务"],
        keywords: ["ignored"],
      }),
    );
    expect(groups.technical).toEqual(["Redis", "MySQL", "Spring Boot"]);
    expect(groups.engineering).toEqual(["高并发", "微服务"]);
  });

  it("缺新字段时从 keywords 按启发式拆分", () => {
    const groups = buildKeywordGroups(
      makeJD({
        keywords: ["Redis", "MySQL", "高并发", "微服务", "性能优化", "Linux"],
      }),
    );
    // 硬技能:技术名词
    expect(groups.technical).toEqual(expect.arrayContaining(["Redis", "MySQL", "Linux"]));
    // 工程化:抽象能力词
    expect(groups.engineering).toEqual(
      expect.arrayContaining(["高并发", "微服务", "性能优化"]),
    );
  });

  it("keywords 都匹配不上工程化词典时全部归到硬技能", () => {
    const groups = buildKeywordGroups(
      makeJD({ keywords: ["React", "Vue", "TypeScript"] }),
    );
    expect(groups.technical).toEqual(["React", "Vue", "TypeScript"]);
    expect(groups.engineering).toEqual([]);
  });

  it("keywords 为空时返回空数组", () => {
    const groups = buildKeywordGroups(makeJD({ keywords: [] }));
    expect(groups.technical).toEqual([]);
    expect(groups.engineering).toEqual([]);
  });
});

describe("buildRiskPoints - parsed.weakPoints 优先", () => {
  it("parsed.weakPoints 有值时直接用", () => {
    const risks = buildRiskPoints(
      makeJD({
        weakPoints: [
          { title: "只会背概念", detail: "不会讲项目落地" },
          { title: "项目缺指标", detail: "只讲做了什么,不讲结果数据" },
        ],
        practiceTopics: ["Redis"],
      }),
    );
    expect(risks).toHaveLength(2);
    expect(risks[0].title).toBe("只会背概念");
    expect(risks[0].detail).toBe("不会讲项目落地");
    expect(risks[1].title).toBe("项目缺指标");
  });

  it("parsed.weakPoints 为空时仍走原模板逻辑", () => {
    const risks = buildRiskPoints(
      makeJD({
        weakPoints: [],
        practiceTopics: ["Redis 缓存"],
      }),
    );
    expect(risks.length).toBeGreaterThan(0);
    // 模板会把 topic 填进 title
    expect(risks.some((r) => r.title.includes("Redis 缓存"))).toBe(true);
  });
});
