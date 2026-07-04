import { describe, expect, it } from "vitest";

import { parsedJDExample } from "@/lib/mocks/data";
import type { JobTargetParseResult, ScenarioId } from "@/types";

import {
  buildHeatmap,
  buildJobSnapshot,
  buildPredictedQuestions,
  buildQuestionPack,
  buildRiskPoints,
  buildTrainingPlan,
  getQuestionFromPack,
} from "./battle-plan";

function makeJD(overrides: Partial<JobTargetParseResult> = {}): JobTargetParseResult {
  // parsedJDExample 现在带 direction: "后端",会覆盖场景/关键词推断逻辑。
  // 这里的测试要测的是"推断"本身,所以默认清空 direction,让 overrides 控制。
  return { ...parsedJDExample, isMockFallback: false, direction: "", ...overrides };
}

describe("buildJobSnapshot", () => {
  it("使用解析结果中的公司名和岗位名", () => {
    const snapshot = buildJobSnapshot(makeJD({ company: "字节跳动", roleTitle: "后端开发实习生" }));
    expect(snapshot.company).toBe("字节跳动");
    expect(snapshot.roleTitle).toBe("后端开发实习生");
  });

  it("根据推荐场景推断岗位方向为大模型应用", () => {
    const snapshot = buildJobSnapshot(
      makeJD({ suggestedScenarios: ["ai-application" as ScenarioId] }),
    );
    expect(snapshot.direction).toBe("AI 应用");
  });

  it("根据推荐场景推断岗位方向为后端", () => {
    const snapshot = buildJobSnapshot(
      makeJD({ suggestedScenarios: ["backend-intern" as ScenarioId] }),
    );
    expect(snapshot.direction).toBe("后端");
  });

  it("根据推荐场景推断岗位方向为前端", () => {
    const snapshot = buildJobSnapshot(
      makeJD({ suggestedScenarios: ["frontend-intern" as ScenarioId] }),
    );
    expect(snapshot.direction).toBe("前端");
  });

  it("根据推荐场景推断岗位方向为测开", () => {
    const snapshot = buildJobSnapshot(
      makeJD({ suggestedScenarios: ["test-development" as ScenarioId] }),
    );
    expect(snapshot.direction).toBe("测开");
  });

  it("没有推荐场景时根据关键词推断 AI 应用方向", () => {
    const snapshot = buildJobSnapshot(
      makeJD({ suggestedScenarios: [], keywords: ["RAG", "Agent", "大模型"] }),
    );
    expect(snapshot.direction).toBe("AI 应用");
  });

  it("没有推荐场景且关键词无法匹配时回退为综合", () => {
    const snapshot = buildJobSnapshot(
      makeJD({ suggestedScenarios: [], keywords: ["沟通能力", "责任心"] }),
    );
    expect(snapshot.direction).toBe("综合");
  });

  it("考察方向含项目深度时面试风格为偏项目深挖", () => {
    const snapshot = buildJobSnapshot(makeJD({ focusAreas: ["项目深度", "数据库优化"] }));
    expect(snapshot.style).toBe("偏项目深挖");
  });

  it("考察方向含线上排查时面试风格为偏工程落地", () => {
    const snapshot = buildJobSnapshot(makeJD({ focusAreas: ["线上问题排查"] }));
    expect(snapshot.style).toBe("偏工程落地");
  });

  it("考察方向含系统设计时面试风格为偏系统设计", () => {
    const snapshot = buildJobSnapshot(makeJD({ focusAreas: ["高并发场景设计"] }));
    expect(snapshot.style).toBe("偏系统设计");
  });

  it("考察方向含基础原理时面试风格为偏基础原理", () => {
    const snapshot = buildJobSnapshot(makeJD({ focusAreas: ["计算机基础原理"] }));
    expect(snapshot.style).toBe("偏基础原理");
  });

  it("考察方向无法匹配时面试风格回退为偏项目深挖", () => {
    const snapshot = buildJobSnapshot(makeJD({ focusAreas: ["表达能力"] }));
    expect(snapshot.style).toBe("偏项目深挖");
  });

  it("考察方向含项目深度时难度提示为项目要求高", () => {
    const snapshot = buildJobSnapshot(makeJD({ focusAreas: ["项目深度"] }));
    expect(snapshot.difficulty).toBe("项目要求高");
  });

  it("考察方向含基础时难度提示为基础要求高", () => {
    const snapshot = buildJobSnapshot(makeJD({ focusAreas: ["计算机基础"] }));
    expect(snapshot.difficulty).toBe("基础要求高");
  });

  it("考察方向无法匹配时难度提示为表达要求高", () => {
    const snapshot = buildJobSnapshot(makeJD({ focusAreas: ["沟通表达"] }));
    expect(snapshot.difficulty).toBe("表达要求高");
  });
});

describe("buildHeatmap", () => {
  it("为每个练习主题生成一个热区条目", () => {
    const topics = ["Redis 缓存三大问题", "MySQL 慢查询排查", "高并发场景设计"];
    const heatmap = buildHeatmap(makeJD({ practiceTopics: topics }));
    expect(heatmap).toHaveLength(3);
    expect(heatmap.map((item) => item.title)).toEqual(topics);
  });

  it("每个条目都有非空说明和强度标记", () => {
    const heatmap = buildHeatmap(makeJD({ practiceTopics: ["Redis 缓存三大问题"] }));
    expect(heatmap[0].note.length).toBeGreaterThan(0);
    expect(["高", "中高", "中"]).toContain(heatmap[0].intensity);
  });

  it("主题匹配两个以上关键词时强度为高", () => {
    const heatmap = buildHeatmap(
      makeJD({
        keywords: ["Redis", "缓存"],
        practiceTopics: ["Redis 缓存三大问题"],
      }),
    );
    expect(heatmap[0].intensity).toBe("高");
  });

  it("主题匹配一个关键词时强度为中高", () => {
    const heatmap = buildHeatmap(
      makeJD({
        keywords: ["MySQL"],
        practiceTopics: ["MySQL 慢查询排查"],
      }),
    );
    expect(heatmap[0].intensity).toBe("中高");
  });

  it("主题不匹配关键词时强度为中", () => {
    const heatmap = buildHeatmap(
      makeJD({
        keywords: ["Java"],
        practiceTopics: ["高并发场景设计"],
      }),
    );
    expect(heatmap[0].intensity).toBe("中");
  });

  it("没有练习主题时回退到考察方向", () => {
    const heatmap = buildHeatmap(
      makeJD({ practiceTopics: [], focusAreas: ["项目深度", "数据库优化"] }),
    );
    expect(heatmap).toHaveLength(2);
    expect(heatmap.map((item) => item.title)).toEqual(["项目深度", "数据库优化"]);
  });

  it("既无练习主题也无考察方向时返回空数组", () => {
    const heatmap = buildHeatmap(makeJD({ practiceTopics: [], focusAreas: [] }));
    expect(heatmap).toEqual([]);
  });
});

describe("buildPredictedQuestions", () => {
  it("正好生成 5 道预测题", () => {
    const questions = buildPredictedQuestions(makeJD());
    expect(questions).toHaveLength(5);
  });

  it("每道题类型属于专项项目追问之一", () => {
    const questions = buildPredictedQuestions(makeJD());
    for (const q of questions) {
      expect(["专项", "项目", "追问"]).toContain(q.type);
    }
  });

  it("每道题都有非空题目文本", () => {
    const questions = buildPredictedQuestions(makeJD());
    for (const q of questions) {
      expect(q.question.length).toBeGreaterThan(0);
    }
  });

  it("5 道题至少包含一种专项题", () => {
    const questions = buildPredictedQuestions(makeJD());
    expect(questions.some((q) => q.type === "专项")).toBe(true);
  });

  it("5 道题至少包含一道项目题", () => {
    const questions = buildPredictedQuestions(makeJD());
    expect(questions.some((q) => q.type === "项目")).toBe(true);
  });

  it("5 道题至少包含一道追问题", () => {
    const questions = buildPredictedQuestions(makeJD());
    expect(questions.some((q) => q.type === "追问")).toBe(true);
  });

  it("题目会引用练习主题内容", () => {
    const questions = buildPredictedQuestions(
      makeJD({ practiceTopics: ["Redis 缓存三大问题"] }),
    );
    const joined = questions.map((q) => q.question).join("");
    expect(joined).toContain("Redis 缓存三大问题");
  });

  it("没有练习主题时回退到考察方向", () => {
    const questions = buildPredictedQuestions(
      makeJD({ practiceTopics: [], focusAreas: ["数据库优化"] }),
    );
    const joined = questions.map((q) => q.question).join("");
    expect(joined).toContain("数据库优化");
  });

  it("既无练习主题也无考察方向时返回默认题", () => {
    const questions = buildPredictedQuestions(makeJD({ practiceTopics: [], focusAreas: [] }));
    expect(questions).toHaveLength(5);
    for (const q of questions) {
      expect(q.question.length).toBeGreaterThan(0);
    }
  });
});

describe("buildRiskPoints", () => {
  it("正好生成 3 个失分点", () => {
    const risks = buildRiskPoints(makeJD());
    expect(risks).toHaveLength(3);
  });

  it("每个失分点有非空标题和详情", () => {
    const risks = buildRiskPoints(makeJD());
    for (const r of risks) {
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.detail.length).toBeGreaterThan(0);
    }
  });

  it("失分点会引用练习主题内容", () => {
    const risks = buildRiskPoints(
      makeJD({ practiceTopics: ["Redis 缓存三大问题", "MySQL 慢查询排查"] }),
    );
    const joined = risks.map((r) => `${r.title}${r.detail}`).join("");
    expect(joined).toContain("Redis 缓存三大问题");
  });

  it("没有练习主题时回退到考察方向", () => {
    const risks = buildRiskPoints(makeJD({ practiceTopics: [], focusAreas: ["数据库优化"] }));
    const joined = risks.map((r) => `${r.title}${r.detail}`).join("");
    expect(joined).toContain("数据库优化");
  });

  it("既无练习主题也无考察方向时仍返回 3 个通用失分点", () => {
    const risks = buildRiskPoints(makeJD({ practiceTopics: [], focusAreas: [] }));
    expect(risks).toHaveLength(3);
    for (const r of risks) {
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.detail.length).toBeGreaterThan(0);
    }
  });
});

describe("buildTrainingPlan", () => {
  it("正好生成 3 个训练入口", () => {
    const plan = buildTrainingPlan(makeJD());
    expect(plan).toHaveLength(3);
  });

  it("三个模式依次为快速热身正式模拟压力追问", () => {
    const plan = buildTrainingPlan(makeJD());
    expect(plan.map((entry) => entry.mode)).toEqual(["warmup", "mock", "pressure"]);
  });

  it("每个入口有非空标题时长说明和链接", () => {
    const plan = buildTrainingPlan(makeJD());
    for (const entry of plan) {
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.duration.length).toBeGreaterThan(0);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.href.length).toBeGreaterThan(0);
    }
  });

  it("快速热身带 packId 时跳岗位专项题单页", () => {
    const plan = buildTrainingPlan(
      makeJD({ practiceTopics: ["Redis 缓存三大问题", "MySQL 慢查询排查"] }),
      "pack-001",
    );
    expect(plan[0].href).toBe("/practice/job-pack/pack-001");
  });

  it("正式模拟链接指向岗位模拟页", () => {
    const plan = buildTrainingPlan(makeJD());
    expect(plan[1].href).toContain("/interview/session/job-target");
  });

  it("压力追问链接指向压力追问页", () => {
    const plan = buildTrainingPlan(makeJD());
    expect(plan[2].href).toContain("/interview/followup/pressure");
  });

  it("没有练习主题时快速热身仍能给出题库链接", () => {
    const plan = buildTrainingPlan(makeJD({ practiceTopics: [], focusAreas: [] }));
    expect(plan[0].href).toContain("/practice");
  });
});

describe("buildQuestionPack", () => {
  it("返回题单包含 id 和 10 道题", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    expect(pack.id).toBe("pack-001");
    expect(pack.questions).toHaveLength(10);
  });

  it("题单保存公司岗位方向信息", () => {
    const pack = buildQuestionPack(makeJD({ company: "字节跳动", roleTitle: "后端开发" }), "pack-001");
    expect(pack.company).toBe("字节跳动");
    expect(pack.roleTitle).toBe("后端开发");
    expect(pack.direction.length).toBeGreaterThan(0);
  });

  it("每道题有唯一 id", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    const ids = pack.questions.map((q) => q.id);
    expect(new Set(ids).size).toBe(10);
  });

  it("每道题类型属于专项项目追问补弱", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    for (const q of pack.questions) {
      expect(["专项", "项目", "追问", "补弱"]).toContain(q.type);
    }
  });

  it("每道题有非空的题目和难度", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    for (const q of pack.questions) {
      expect(q.question.length).toBeGreaterThan(0);
      expect(["基础", "进阶", "高频"]).toContain(q.difficulty);
    }
  });

  it("每道题答题卡字段都非空", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    for (const q of pack.questions) {
      expect(q.whyAsked.length).toBeGreaterThan(0);
      expect(q.answerStructure.length).toBeGreaterThan(0);
      expect(q.sampleAnswer.length).toBeGreaterThan(0);
      expect(q.followups.length).toBeGreaterThan(0);
      expect(q.risks.length).toBeGreaterThan(0);
    }
  });

  it("回答结构建议是数组且至少 3 步", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    for (const q of pack.questions) {
      expect(Array.isArray(q.answerStructure)).toBe(true);
      expect(q.answerStructure.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("常见追问至少 2 条", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    for (const q of pack.questions) {
      expect(q.followups.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("容易失分点至少 2 条", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    for (const q of pack.questions) {
      expect(q.risks.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("题单包含前 5 道预测题内容", () => {
    const pack = buildQuestionPack(makeJD({ practiceTopics: ["Redis 缓存三大问题"] }), "pack-001");
    const joined = pack.questions.map((q) => q.question).join("");
    expect(joined).toContain("Redis 缓存三大问题");
  });

  it("题单包含补弱题类型", () => {
    const pack = buildQuestionPack(makeJD({ practiceTopics: ["Redis 缓存三大问题"] }), "pack-001");
    expect(pack.questions.some((q) => q.type === "补弱")).toBe(true);
  });

  it("没有练习主题时仍能生成 10 题", () => {
    const pack = buildQuestionPack(makeJD({ practiceTopics: [], focusAreas: [] }), "pack-001");
    expect(pack.questions).toHaveLength(10);
  });
});

describe("getQuestionFromPack", () => {
  it("按 id 返回对应题目", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    const target = pack.questions[3];
    const found = getQuestionFromPack(pack, target.id);
    expect(found?.question).toBe(target.question);
  });

  it("找不到 id 时返回 null", () => {
    const pack = buildQuestionPack(makeJD(), "pack-001");
    expect(getQuestionFromPack(pack, "nonexistent")).toBeNull();
  });
});
