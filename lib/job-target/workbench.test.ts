import { describe, expect, it } from "vitest";

import { parsedJDExample } from "@/lib/mocks/data";
import type { JobTargetParseResult } from "@/types";

import { buildWorkbenchResult } from "./workbench";

const baseParsed: JobTargetParseResult = {
  ...parsedJDExample,
  isMockFallback: false,
  direction: "后端",
  technicalKeywords: ["Redis", "MySQL", "Spring Boot"],
  engineeringKeywords: ["高并发", "微服务"],
  difficultyLevel: "项目要求高",
  interviewStyle: "偏项目深挖",
  weakPoints: [
    { title: "只会背概念,不会讲项目落地", detail: "能说清是什么,但讲不清为什么这样做" },
    { title: "项目描述只有功能,没有指标", detail: "讲了做了什么,但缺少技术取舍和量化结果" },
  ],
};

describe("buildWorkbenchResult", () => {
  it("把解析结果组装成完整工作台结果,所有字段齐全", async () => {
    const result = await buildWorkbenchResult(baseParsed, {
      jobTargetId: "jt-1",
      packId: "pack-1",
      sourceType: "jd-text",
      rawInput: "示例 JD",
    });

    expect(result.jobTargetId).toBe("jt-1");
    expect(result.packId).toBe("pack-1");
    expect(result.sourceType).toBe("jd-text");
    expect(result.rawInput).toBe("示例 JD");
    expect(result.normalizedText).toBe("示例 JD");
    expect(result.parsed).toBe(baseParsed);
    expect(result.trainingPlan).toBeDefined();
    expect(result.questionPack).toBeDefined();
    expect(result.interviewContext).toBeDefined();
    expect(result.pressureContext).toBeDefined();
    expect(result.ragContext).toBeDefined();
    expect(result.createdAt).toBeTruthy();
  });

  it("OCR 来源时,sourceType 和 ocrText 都被保留", async () => {
    const result = await buildWorkbenchResult(baseParsed, {
      jobTargetId: "jt-2",
      packId: "pack-2",
      sourceType: "ocr-image",
      rawInput: "OCR 出来的文本",
      ocrText: "OCR 出来的文本",
    });

    expect(result.sourceType).toBe("ocr-image");
    expect(result.ocrText).toBe("OCR 出来的文本");
  });

  it("questionPack 与 packId 一致,题目数量在 8-12 之间", async () => {
    const result = await buildWorkbenchResult(baseParsed, {
      jobTargetId: "jt-3",
      packId: "pack-3",
      sourceType: "jd-text",
      rawInput: "x",
    });

    expect(result.questionPack.id).toBe("pack-3");
    expect(result.questionPack.questions.length).toBeGreaterThanOrEqual(8);
    expect(result.questionPack.questions.length).toBeLessThanOrEqual(12);
  });

  it("interviewContext 携带 seedQuestion 信息(可选)", async () => {
    const result = await buildWorkbenchResult(baseParsed, {
      jobTargetId: "jt-4",
      packId: "pack-4",
      sourceType: "jd-text",
      rawInput: "x",
      seedQuestionId: "pack-4-q1",
      seedQuestionText: "你项目里 Redis 缓存怎么落地的?",
    });

    expect(result.interviewContext.seedQuestionId).toBe("pack-4-q1");
    expect(result.interviewContext.seedQuestionText).toContain("Redis 缓存");
  });

  it("ragContext 至少返回 3 条 knowledgeHints", async () => {
    const result = await buildWorkbenchResult(baseParsed, {
      jobTargetId: "jt-5",
      packId: "pack-5",
      sourceType: "jd-text",
      rawInput: "x",
    });

    expect(result.ragContext.knowledgeHints.length).toBeGreaterThanOrEqual(3);
    expect(result.ragContext.retrievalQueries.length).toBeGreaterThan(0);
  });

  it("pressureContext 按方向定制(后端有 5 个 pressureTargets)", async () => {
    const result = await buildWorkbenchResult(baseParsed, {
      jobTargetId: "jt-6",
      packId: "pack-6",
      sourceType: "jd-text",
      rawInput: "x",
    });

    expect(result.pressureContext.pressureTargets).toContain("项目深度");
    expect(result.pressureContext.pressureTargets).toContain("故障排查");
    expect(result.pressureContext.escalationStyle).toBeTruthy();
  });

  it("RAG v1:questionPack 的 expectedAnswerPoints 真正注入了检索文档 keyPoints", async () => {
    // baseParsed direction=后端, keywords=Redis/MySQL/Spring Boot,
    // 后端知识库会召回 redis-cache-001 / mysql-slow-query-001 等
    const result = await buildWorkbenchResult(baseParsed, {
      jobTargetId: "jt-rag",
      packId: "pack-rag",
      sourceType: "jd-text",
      rawInput: "x",
    });

    // 检索应该真的发生了
    expect(result.ragContext.retrievedDocs.length).toBeGreaterThan(0);

    // questionPack 至少有一道题的 expectedAnswerPoints 来自检索文档的 keyPoints
    // 检查 redis-cache-001 的 keyPoints:穿透的定义与解决方案
    const allAnswerPoints = result.questionPack.questions.flatMap(
      (q) => q.expectedAnswerPoints,
    );
    const hasRedisKeyPoint = allAnswerPoints.some((p) =>
      p.includes("穿透") || p.includes("击穿") || p.includes("雪崩"),
    );
    const hasMysqlKeyPoint = allAnswerPoints.some((p) =>
      p.includes("EXPLAIN") || p.includes("索引失效") || p.includes("慢查询日志"),
    );
    // 至少其中之一要命中(证明 RAG 真的注入了)
    expect(hasRedisKeyPoint || hasMysqlKeyPoint).toBe(true);
  });

  it("RAG v1:questionPack 的 whyThisWillBeAsked 体现 commonPitfalls", async () => {
    const result = await buildWorkbenchResult(baseParsed, {
      jobTargetId: "jt-rag2",
      packId: "pack-rag2",
      sourceType: "jd-text",
      rawInput: "x",
    });

    const allWhy = result.questionPack.questions
      .map((q) => q.whyThisWillBeAsked)
      .join("");
    // 至少有一条 why 包含"常见易错点"前缀(由 retrievedDocs 注入)
    expect(allWhy).toContain("常见易错点");
  });
});
