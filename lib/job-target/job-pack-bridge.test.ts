import { describe, expect, it } from "vitest";

import type { JobTargetQuestionPack } from "@/types";

import { convertJobTargetQuestionPackToLegacy } from "./job-pack-bridge";

const samplePack: JobTargetQuestionPack = {
  id: "pack-1",
  company: "示例公司",
  roleTitle: "Python 后端实习生",
  direction: "后端",
  createdAt: "2026-07-04T00:00:00.000Z",
  questions: [
    {
      id: "pack-1-q1",
      question: "请按 Python 后端的真实项目经验来回答：你项目里 Celery 异步任务是怎么落地的？",
      type: "项目",
      focusArea: "Celery 异步任务",
      whyThisWillBeAsked: "这题会继续追问 FastAPI / Celery / Redis 的协作细节。",
      expectedAnswerPoints: ["任务拆分", "重试策略", "监控告警"],
      difficulty: "进阶",
      tags: ["Python 后端", "python", "Celery"],
    },
    {
      id: "pack-1-q2",
      question: "站在 Python 后端岗位视角，讲一下 asyncio 和多线程的区别。",
      type: "基础",
      focusArea: "asyncio",
      whyThisWillBeAsked: "面试官想确认你不是只会背概念。",
      expectedAnswerPoints: ["事件循环", "IO 场景", "真实项目取舍"],
      difficulty: "高频",
      tags: ["Python 后端", "python", "asyncio"],
    },
  ],
};

describe("convertJobTargetQuestionPackToLegacy", () => {
  it("保留 pack 级别元信息和题目顺序", () => {
    const legacy = convertJobTargetQuestionPackToLegacy(samplePack);
    expect(legacy.id).toBe(samplePack.id);
    expect(legacy.roleTitle).toBe(samplePack.roleTitle);
    expect(legacy.direction).toBe(samplePack.direction);
    expect(legacy.questions.map((q) => q.id)).toEqual(["pack-1-q1", "pack-1-q2"]);
  });

  it("把新 question pack 的问题文案和 why 同步到旧专项训练页结构", () => {
    const legacy = convertJobTargetQuestionPackToLegacy(samplePack);
    expect(legacy.questions[0].question).toContain("Python 后端");
    expect(legacy.questions[0].whyAsked).toContain("Celery");
  });

  it("用 expectedAnswerPoints 生成 answerStructure", () => {
    const legacy = convertJobTargetQuestionPackToLegacy(samplePack);
    expect(legacy.questions[0].answerStructure).toEqual(["任务拆分", "重试策略", "监控告警"]);
  });

  it("为专项训练页补出 sampleAnswer / followups / risks", () => {
    const legacy = convertJobTargetQuestionPackToLegacy(samplePack);
    expect(legacy.questions[0].sampleAnswer).toContain("任务拆分");
    expect(legacy.questions[0].followups.length).toBeGreaterThanOrEqual(3);
    expect(legacy.questions[0].risks.length).toBeGreaterThanOrEqual(3);
  });

  it("类型映射符合旧页面的四类 question 类型", () => {
    const legacy = convertJobTargetQuestionPackToLegacy(samplePack);
    expect(legacy.questions[0].type).toBe("项目");
    expect(legacy.questions[1].type).toBe("专项");
  });
});
