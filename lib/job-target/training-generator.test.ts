import { describe, expect, it } from "vitest";

import { parsedJDExample } from "@/lib/mocks/data";
import type { JobTargetParseResult, RetrievedKnowledgeDoc, ScenarioId } from "@/types";

import {
  buildInterviewContext,
  buildPressureContext,
  buildTrainingPlan,
  generateJobTargetQuestionPack,
} from "./training-generator";

function makeJD(overrides: Partial<JobTargetParseResult> = {}): JobTargetParseResult {
  return { ...parsedJDExample, isMockFallback: false, ...overrides };
}

describe("buildTrainingPlan", () => {
  it("返回三段:热身 / 模拟 / 压力追问", () => {
    const plan = buildTrainingPlan(makeJD(), "pack-1");
    expect(plan.warmupPlan).toBeDefined();
    expect(plan.mockInterviewPlan).toBeDefined();
    expect(plan.pressureInterviewPlan).toBeDefined();
    expect(plan.warmupPlan.href).toContain("/practice/job-pack/pack-1");
    expect(plan.mockInterviewPlan.href).toBe("/interview/session/job-target");
    expect(plan.pressureInterviewPlan.href).toBe("/interview/followup/pressure");
  });

  it("每段都有 title / duration / description", () => {
    const plan = buildTrainingPlan(makeJD(), "pack-1");
    for (const seg of [plan.warmupPlan, plan.mockInterviewPlan, plan.pressureInterviewPlan]) {
      expect(seg.title.length).toBeGreaterThan(0);
      expect(seg.duration.length).toBeGreaterThan(0);
      expect(seg.description.length).toBeGreaterThan(0);
    }
  });
});

describe("generateJobTargetQuestionPack", () => {
  it("生成 8-12 道题", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1");
    expect(pack.questions.length).toBeGreaterThanOrEqual(8);
    expect(pack.questions.length).toBeLessThanOrEqual(12);
  });

  it("每道题包含完整字段", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1");
    for (const q of pack.questions) {
      expect(q.id.length).toBeGreaterThan(0);
      expect(q.question.length).toBeGreaterThan(0);
      expect(["基础", "项目", "追问", "场景", "压力"]).toContain(q.type);
      expect(q.focusArea.length).toBeGreaterThan(0);
      expect(q.whyThisWillBeAsked.length).toBeGreaterThan(0);
      expect(Array.isArray(q.expectedAnswerPoints)).toBe(true);
      expect(q.expectedAnswerPoints.length).toBeGreaterThan(0);
      expect(["基础", "进阶", "高频"]).toContain(q.difficulty);
      expect(Array.isArray(q.tags)).toBe(true);
    }
  });

  it("题目 id 唯一", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1");
    const ids = pack.questions.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("题单包含多种类型(至少 3 种)", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1");
    const types = new Set(pack.questions.map((q) => q.type));
    expect(types.size).toBeGreaterThanOrEqual(3);
  });

  it("题单的 focusArea 来自岗位 focusAreas 或 practiceTopics", () => {
    const pack = generateJobTargetQuestionPack(
      makeJD({ focusAreas: ["项目深度", "数据库优化"], practiceTopics: ["Redis 缓存"] }),
      "pack-1",
    );
    const focusAreas = pack.questions.map((q) => q.focusArea);
    expect(focusAreas.some((f) => f.includes("项目深度") || f.includes("数据库") || f.includes("Redis"))).toBe(true);
  });

  it("题单的 company / roleTitle / direction 来自岗位", () => {
    const pack = generateJobTargetQuestionPack(
      makeJD({ company: "字节跳动", roleTitle: "后端开发实习生", direction: "后端" }),
      "pack-1",
    );
    expect(pack.company).toBe("字节跳动");
    expect(pack.roleTitle).toBe("后端开发实习生");
    expect(pack.direction).toBe("后端");
  });
});

describe("generateJobTargetQuestionPack - 语言偏置", () => {
  it("Java 后端主语言时,题包会明显偏向 Spring / JVM / MyBatis 栈", () => {
    const pack = generateJobTargetQuestionPack(
      makeJD({
        direction: "后端",
        primaryLanguage: "java",
        practiceTopics: ["缓存一致性", "事务边界"],
      }),
      "pack-java",
    );
    const text = pack.questions
      .map((q) => `${q.question} ${q.whyThisWillBeAsked} ${q.expectedAnswerPoints.join(" ")}`)
      .join(" ");
    expect(text).toMatch(/Java 后端|Spring Boot|MyBatis|JVM|CompletableFuture/);
  });

  it("Python 后端主语言时,题包会明显偏向 FastAPI / Celery / SQLAlchemy 栈", () => {
    const pack = generateJobTargetQuestionPack(
      makeJD({
        direction: "后端",
        primaryLanguage: "python",
        practiceTopics: ["异步任务", "接口设计"],
      }),
      "pack-python-backend",
    );
    const text = pack.questions
      .map((q) => `${q.question} ${q.whyThisWillBeAsked} ${q.expectedAnswerPoints.join(" ")}`)
      .join(" ");
    expect(text).toMatch(/Python 后端|FastAPI|Celery|SQLAlchemy|asyncio/);
  });

  it("Go 后端主语言时,题包会明显偏向 goroutine / channel / Gin / Gorm 栈", () => {
    const pack = generateJobTargetQuestionPack(
      makeJD({
        direction: "后端",
        primaryLanguage: "go",
        practiceTopics: ["并发编排", "服务稳定性"],
      }),
      "pack-go-backend",
    );
    const text = pack.questions
      .map((q) => `${q.question} ${q.whyThisWillBeAsked} ${q.expectedAnswerPoints.join(" ")}`)
      .join(" ");
    expect(text).toMatch(/Go 后端|goroutine|channel|Gin|Gorm|context/);
  });

  it("TypeScript 前端主语言时,题包会明显偏向 TS 类型系统 / React + TS / Next.js", () => {
    const pack = generateJobTargetQuestionPack(
      makeJD({
        direction: "前端",
        primaryLanguage: "typescript",
        practiceTopics: ["类型边界", "组件设计"],
      }),
      "pack-ts-frontend",
    );
    const text = pack.questions
      .map((q) => `${q.question} ${q.whyThisWillBeAsked} ${q.expectedAnswerPoints.join(" ")}`)
      .join(" ");
    expect(text).toMatch(/TypeScript 前端|React \+ TS|TypeScript|Next\.js|schema/);
  });

  it("Python AI 应用主语言时,题包会明显偏向 FastAPI / embeddings / eval pipeline", () => {
    const pack = generateJobTargetQuestionPack(
      makeJD({
        direction: "AI 应用",
        primaryLanguage: "python",
        practiceTopics: ["RAG 评测", "任务队列"],
      }),
      "pack-python-ai",
    );
    const text = pack.questions
      .map((q) => `${q.question} ${q.whyThisWillBeAsked} ${q.expectedAnswerPoints.join(" ")}`)
      .join(" ");
    expect(text).toMatch(/Python AI 应用|FastAPI|embedding|Celery|eval|LangChain/);
  });
});

describe("buildInterviewContext", () => {
  it("返回完整上下文结构", () => {
    const ctx = buildInterviewContext(makeJD());
    expect(ctx.scenarioId).toBeDefined();
    expect(ctx.roleTitle.length).toBeGreaterThan(0);
    expect(ctx.company.length).toBeGreaterThan(0);
    expect(Array.isArray(ctx.focusAreas)).toBe(true);
    expect(Array.isArray(ctx.preferredOpeningTopics)).toBe(true);
    expect(ctx.expectedDepth.length).toBeGreaterThan(0);
    expect(ctx.contextSummary.length).toBeGreaterThan(0);
  });

  it("contextSummary 包含岗位名和方向", () => {
    const ctx = buildInterviewContext(
      makeJD({ roleTitle: "后端开发实习生", direction: "后端", company: "字节跳动" }),
    );
    expect(ctx.contextSummary).toContain("后端开发实习生");
    expect(ctx.contextSummary).toContain("字节跳动");
  });

  it("preferredOpeningTopics 基于 focusAreas 或 practiceTopics", () => {
    const ctx = buildInterviewContext(
      makeJD({ focusAreas: ["项目深度"], practiceTopics: ["Redis 缓存"] }),
    );
    expect(ctx.preferredOpeningTopics.length).toBeGreaterThan(0);
  });

  it("preferredOpeningTopics 会优先把项目落地类话题放到开场前面", () => {
    const ctx = buildInterviewContext(
      makeJD({
        practiceTopics: ["JVM 原理", "事务隔离级别"],
        focusAreas: ["项目深度", "模块设计", "线上排查"],
      }),
    );
    expect(ctx.preferredOpeningTopics[0]).toMatch(/项目深度|模块设计|线上排查/);
    expect(ctx.preferredOpeningTopics).toContain("模块设计");
    expect(ctx.preferredOpeningTopics).not.toContain("JVM 原理");
  });

  it("scenarioId 基于 suggestedScenarios 第一个", () => {
    const ctx = buildInterviewContext(
      makeJD({ suggestedScenarios: ["ai-application" as ScenarioId] }),
    );
    expect(ctx.scenarioId).toBe("ai-application");
  });

  it("支持传入 seedQuestion", () => {
    const ctx = buildInterviewContext(makeJD(), {
      seedQuestionId: "q-1",
      seedQuestionText: "讲讲你的 RAG 项目",
    });
    expect(ctx.seedQuestionId).toBe("q-1");
    expect(ctx.seedQuestionText).toBe("讲讲你的 RAG 项目");
  });
});

describe("buildPressureContext", () => {
  it("返回完整压力追问上下文", () => {
    const ctx = buildPressureContext(makeJD());
    expect(Array.isArray(ctx.pressureTargets)).toBe(true);
    expect(ctx.pressureTargets.length).toBeGreaterThan(0);
    expect(Array.isArray(ctx.likelyWeaknesses)).toBe(true);
    expect(Array.isArray(ctx.followupDirections)).toBe(true);
    expect(ctx.escalationStyle.length).toBeGreaterThan(0);
  });

  it("后端方向压力追问包含缓存/数据库/并发", () => {
    const ctx = buildPressureContext(
      makeJD({ direction: "后端", suggestedScenarios: ["backend-intern" as ScenarioId] }),
    );
    const all = [...ctx.pressureTargets, ...ctx.followupDirections].join("");
    expect(all).toMatch(/缓存|数据库|并发|稳定性/);
  });

  it("前端方向压力追问包含渲染/性能", () => {
    const ctx = buildPressureContext(
      makeJD({ direction: "前端", suggestedScenarios: ["frontend-intern" as ScenarioId] }),
    );
    const all = [...ctx.pressureTargets, ...ctx.followupDirections].join("");
    expect(all).toMatch(/渲染|性能|工程化|兼容/);
  });

  it("AI 应用方向压力追问包含 RAG/Agent", () => {
    const ctx = buildPressureContext(
      makeJD({ direction: "AI 应用", suggestedScenarios: ["ai-application" as ScenarioId] }),
    );
    const all = [...ctx.pressureTargets, ...ctx.followupDirections].join("");
    expect(all).toMatch(/RAG|Agent|prompt|评测|落地/);
  });

  it("likelyWeaknesses 优先用 weakPoints", () => {
    const ctx = buildPressureContext(
      makeJD({
        weakPoints: [
          { title: "只会背概念", detail: "不会讲项目落地" },
          { title: "项目缺指标", detail: "只讲做了什么" },
        ],
      }),
    );
    expect(ctx.likelyWeaknesses).toContain("只会背概念");
    expect(ctx.likelyWeaknesses).toContain("项目缺指标");
  });
});

// ============================================================
// RAG v1:generateJobTargetQuestionPack 真正消费 retrievedDocs
// ============================================================

const sampleRetrievedDocs: RetrievedKnowledgeDoc[] = [
  {
    id: "backend-redis-cache-001",
    title: "Redis 缓存穿透、击穿、雪崩",
    direction: "backend",
    topic: "缓存",
    tags: ["Redis", "缓存", "高并发"],
    summary: "后端面试高频知识点,重点区分三类问题和治理方案。",
    keyPoints: [
      "穿透的定义与解决方案",
      "击穿的定义与解决方案",
      "雪崩的定义与解决方案",
      "典型业务场景",
    ],
    commonPitfalls: [
      "只能背定义,讲不出业务场景",
      "分不清布隆过滤器和互斥锁分别解决什么问题",
    ],
    interviewQuestions: [
      "Redis 缓存穿透、击穿、雪崩分别是什么?",
      "你在线上怎么处理热点 key 问题?",
    ],
    difficulty: "high-frequency",
    score: 20,
    matchedBy: ["direction", "title", "tags", "keywords"],
  },
  {
    id: "backend-mysql-slow-query-001",
    title: "MySQL 慢查询排查与索引优化",
    direction: "backend",
    topic: "数据库",
    tags: ["MySQL", "索引", "慢查询"],
    summary: "后端面试高频,要能讲清慢查询排查链路和索引失效场景。",
    keyPoints: [
      "慢查询日志开启与分析",
      "EXPLAIN 执行计划解读",
      "索引失效的常见场景",
    ],
    commonPitfalls: [
      "只会说加索引,讲不清联合索引最左前缀",
      "EXPLAIN 看不懂 key 字段",
    ],
    interviewQuestions: ["线上有条 SQL 慢了,你怎么排查?"],
    difficulty: "high-frequency",
    score: 16,
    matchedBy: ["direction", "tags", "keywords"],
  },
];

describe("generateJobTargetQuestionPack (RAG v1 - 接入 retrievedDocs)", () => {
  it("retrievedDocs 存在时,expectedAnswerPoints 包含检索文档的 keyPoints", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1", {
      retrievedDocs: sampleRetrievedDocs,
    });
    const allAnswerPoints = pack.questions.flatMap((q) => q.expectedAnswerPoints);
    // 至少有一条 expectedAnswerPoints 来自检索文档 keyPoints
    expect(
      allAnswerPoints.some((p) => p.includes("穿透的定义与解决方案")),
    ).toBe(true);
    expect(
      allAnswerPoints.some((p) => p.includes("EXPLAIN 执行计划解读")),
    ).toBe(true);
  });

  it("retrievedDocs 存在时,whyThisWillBeAsked 体现 commonPitfalls", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1", {
      retrievedDocs: sampleRetrievedDocs,
    });
    const allWhy = pack.questions.map((q) => q.whyThisWillBeAsked).join("");
    // 至少有一条 why 提到了 commonPitfalls 中的内容
    expect(allWhy).toMatch(/业务场景|布隆过滤器|互斥锁|联合索引|EXPLAIN/);
  });

  it("retrievedDocs 存在时,题目 focusArea 优先用检索文档的 topic", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1", {
      retrievedDocs: sampleRetrievedDocs,
    });
    const focusAreas = pack.questions.map((q) => q.focusArea);
    // topic 是 "缓存" 或 "数据库"
    expect(focusAreas.some((f) => f.includes("缓存") || f.includes("数据库"))).toBe(true);
  });

  it("retrievedDocs 存在时,tags 包含检索文档的 tags", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1", {
      retrievedDocs: sampleRetrievedDocs,
    });
    const allTags = pack.questions.flatMap((q) => q.tags);
    expect(allTags.some((t) => t === "Redis" || t === "MySQL")).toBe(true);
  });

  it("retrievedDocs 为空数组时,行为与原版一致(不崩,字段完整)", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1", {
      retrievedDocs: [],
    });
    expect(pack.questions.length).toBeGreaterThanOrEqual(8);
    for (const q of pack.questions) {
      expect(q.question.length).toBeGreaterThan(0);
      expect(q.whyThisWillBeAsked.length).toBeGreaterThan(0);
      expect(q.expectedAnswerPoints.length).toBeGreaterThan(0);
    }
  });

  it("retrievedDocs 未传时,行为与原版一致(向后兼容)", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1");
    expect(pack.questions.length).toBeGreaterThanOrEqual(8);
    expect(pack.questions.length).toBeLessThanOrEqual(12);
  });

  it("retrievedDocs 数量少于题目数量时,循环复用不崩溃", () => {
    const pack = generateJobTargetQuestionPack(makeJD(), "pack-1", {
      retrievedDocs: [sampleRetrievedDocs[0]], // 只有 1 条
    });
    expect(pack.questions.length).toBeGreaterThanOrEqual(8);
    // 每道题都应该有完整字段
    for (const q of pack.questions) {
      expect(q.question.length).toBeGreaterThan(0);
      expect(q.expectedAnswerPoints.length).toBeGreaterThan(0);
    }
  });
});
