import { describe, expect, it } from "vitest";

import type { ReviewReport } from "@/types";

import { buildReviewActionPlan } from "./action-plan";

const report: ReviewReport = {
  id: "review-1",
  overallScore: 78,
  scenarioName: "后端实习",
  summary: "需要补项目细节和量化。",
  dimensionScores: [],
  weaknesses: ["项目量化", "缓存一致性"],
  suggestedAnswers: [
    { question: "项目结果怎么量化？", answer: "我会补充峰值、耗时和收益。" },
    { question: "缓存一致性怎么做？", answer: "我会讲延迟双删和兜底方案。" },
  ],
  nextFocus: ["补强项目量化", "复习缓存一致性"],
  issues: [
    {
      title: "项目结果不够量化",
      detail: "回答里只有做法，没有结果指标。",
      suggestion: "补上耗时、吞吐和业务收益。",
    },
    {
      title: "缓存一致性讲得偏泛",
      detail: "没讲到删除时机和失败兜底。",
      suggestion: "把延迟双删和重试链路讲清楚。",
    },
  ],
};

describe("review/action-plan", () => {
  it("按 issue 顺序配对 suggestedAnswer 和 nextFocus", () => {
    const plan = buildReviewActionPlan(report);

    expect(plan).toHaveLength(2);
    expect(plan[0].issue.title).toBe("项目结果不够量化");
    expect(plan[0].suggestedAnswer?.question).toBe("项目结果怎么量化？");
    expect(plan[0].nextFocus).toBe("补强项目量化");
    expect(plan[1].suggestedAnswer?.question).toBe("缓存一致性怎么做？");
    expect(plan[1].nextFocus).toBe("复习缓存一致性");
  });

  it("nextFocus 不够时回退到第一条 focus", () => {
    const plan = buildReviewActionPlan({
      ...report,
      nextFocus: ["先补表达结构"],
    });

    expect(plan[1].nextFocus).toBe("先补表达结构");
  });

  it("suggestedAnswer 缺失时不报错", () => {
    const plan = buildReviewActionPlan({
      ...report,
      suggestedAnswers: [],
    });

    expect(plan[0].suggestedAnswer).toBeUndefined();
    expect(plan[1].suggestedAnswer).toBeUndefined();
  });
});
