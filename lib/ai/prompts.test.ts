import { describe, expect, it } from "vitest";

import type {
  JobTargetInterviewContext,
  JobTargetKnowledgeHint,
  JobTargetPressureContext,
  RetrievedKnowledgeDoc,
  ScenarioId,
} from "@/types";

import {
  buildFirstQuestionPrompt,
  buildFollowupSystemPrompt,
  buildFollowupUserPrompt,
  buildInterviewerSystemPrompt,
  buildNextQuestionPrompt,
  buildReviewSystemPrompt,
} from "./prompts";

const baseContext: JobTargetInterviewContext = {
  scenarioId: "backend-intern",
  roleTitle: "后端开发实习生",
  company: "某互联网公司",
  direction: "后端",
  focusAreas: ["Redis 缓存", "MySQL 慢查询", "高并发稳定性"],
  preferredOpeningTopics: ["Redis 缓存", "项目落地"],
  expectedDepth: "项目落地深度,要讲清取舍和量化",
  contextSummary: "本轮围绕后端岗位,重点考察缓存与数据库。",
};

const hints: JobTargetKnowledgeHint[] = [
  {
    id: "hint-1",
    title: "Redis 缓存三大问题",
    topic: "缓存穿透 / 击穿 / 雪崩",
    whyRelevant: "后端面试高频,要能讲清三者区别和解决方案。",
    tags: ["Redis", "缓存"],
    retrievalQuery: "Redis 缓存三大问题",
  },
];

describe("buildInterviewerSystemPrompt", () => {
  it("不带 jobContext 时仍生成基础面试官 prompt", () => {
    const prompt = buildInterviewerSystemPrompt("backend-intern");
    expect(prompt).toContain("后端开发实习面试官");
    expect(prompt).toContain("项目拷打");
  });

  it("jobContext 为字符串时,拼到末尾(向后兼容)", () => {
    const prompt = buildInterviewerSystemPrompt("backend-intern", "岗位:后端");
    expect(prompt).toContain("岗位:后端");
  });

  it("jobContext 为结构化对象时,真正消费 roleTitle/company/focusAreas", () => {
    const prompt = buildInterviewerSystemPrompt("backend-intern", baseContext);
    expect(prompt).toContain("后端开发实习生");
    expect(prompt).toContain("某互联网公司");
    expect(prompt).toContain("Redis 缓存");
    expect(prompt).toContain("MySQL 慢查询");
    expect(prompt).toContain("项目落地深度");
  });

  it("传入 knowledgeHints 时,prompt 中包含知识提示块的标题", () => {
    const prompt = buildInterviewerSystemPrompt("backend-intern", baseContext, hints);
    expect(prompt).toContain("Redis 缓存三大问题");
    expect(prompt).toContain("缓存穿透 / 击穿 / 雪崩");
  });
});

describe("buildFirstQuestionPrompt", () => {
  it("不带 jobContext 时使用通用开场模板", () => {
    const prompt = buildFirstQuestionPrompt("backend-intern");
    expect(prompt).toContain("第一个问题");
    expect(prompt).toContain("后端开发实习面试官");
  });

  it("jobContext 为字符串时,拼到岗位信息段(向后兼容)", () => {
    const prompt = buildFirstQuestionPrompt("backend-intern", "岗位:后端");
    expect(prompt).toContain("岗位:后端");
  });

  it("jobContext 为结构化对象时,首题结合 preferredOpeningTopics", () => {
    const prompt = buildFirstQuestionPrompt("backend-intern", baseContext);
    expect(prompt).toContain("Redis 缓存");
    expect(prompt).toContain("项目落地");
    expect(prompt).toContain("后端开发实习生");
  });

  it("没有 seedQuestionText 时,首题 prompt 明确要求先从项目开场并避开高压基础题", () => {
    const prompt = buildFirstQuestionPrompt("backend-intern", baseContext);
    expect(prompt).toContain("第一题优先从项目经历、负责模块、技术落地或业务场景切入");
    expect(prompt).toContain("不要一上来直接问 JVM、GC、线程、事务、操作系统");
  });

  it("传入 seedQuestionText 时,首题围绕该题继续追问", () => {
    const ctx: JobTargetInterviewContext = {
      ...baseContext,
      seedQuestionText: "你项目里 Redis 缓存怎么落地的?",
    };
    const prompt = buildFirstQuestionPrompt("backend-intern", ctx);
    expect(prompt).toContain("Redis 缓存怎么落地");
    expect(prompt).toContain("首题必须围绕用户刚看的这道专项题继续追问");
  });
});

describe("buildNextQuestionPrompt", () => {
  it("不带 jobContext 时使用通用下一题模板,包含轮次信息", () => {
    const prompt = buildNextQuestionPrompt("backend-intern", 2);
    expect(prompt).toContain("第 4 / 5 轮");
    expect(prompt).toContain("场景题");
  });

  it("第 0 题答完后,提示第 2 轮项目追问", () => {
    const prompt = buildNextQuestionPrompt("backend-intern", 0);
    expect(prompt).toContain("第 2 / 5 轮");
    expect(prompt).toContain("项目追问");
  });

  it("jobContext 为结构化对象时,提醒围绕 focusAreas", () => {
    const prompt = buildNextQuestionPrompt("backend-intern", 2, baseContext);
    expect(prompt).toContain("Redis 缓存");
    expect(prompt).toContain("MySQL 慢查询");
  });
});

describe("buildFollowupSystemPrompt", () => {
  it("不带 pressureContext 时使用通用压力追问模板", () => {
    const prompt = buildFollowupSystemPrompt("backend-intern");
    expect(prompt).toContain("压力追问");
    expect(prompt).toContain("薄弱点");
  });

  it("传入 pressureContext 时,消费 pressureTargets 和 followupDirections", () => {
    const pressure: JobTargetPressureContext = {
      pressureTargets: ["项目深度", "技术取舍"],
      likelyWeaknesses: ["项目量化"],
      followupDirections: ["缓存方案与一致性", "数据库优化与慢查询"],
      escalationStyle: "先肯定再追问,逐步逼出量化指标",
    };
    const prompt = buildFollowupSystemPrompt("backend-intern", pressure);
    expect(prompt).toContain("项目深度");
    expect(prompt).toContain("技术取舍");
    expect(prompt).toContain("缓存方案与一致性");
    expect(prompt).toContain("先肯定再追问");
  });
});

describe("buildFollowupUserPrompt", () => {
  it("包含候选人回答原文", () => {
    const prompt = buildFollowupUserPrompt("我用了 Redis 做缓存");
    expect(prompt).toContain("我用了 Redis 做缓存");
  });
});

// ============================================================
// RAG v1:模拟面试 / 压力追问 / 复盘 prompt 真正消费 retrievedDocs
// ============================================================

const sampleDocs: RetrievedKnowledgeDoc[] = [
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

describe("buildInterviewerSystemPrompt (RAG v1 - 接入 retrievedDocs)", () => {
  it("传入 retrievedDocs 时,prompt 包含检索文档的 title 和 keyPoints", () => {
    const prompt = buildInterviewerSystemPrompt(
      "backend-intern",
      baseContext,
      hints,
      sampleDocs,
    );
    expect(prompt).toContain("Redis 缓存穿透、击穿、雪崩");
    // keyPoints 应该被注入
    expect(prompt).toContain("穿透的定义与解决方案");
    expect(prompt).toContain("EXPLAIN 执行计划解读");
  });

  it("传入 retrievedDocs 时,prompt 包含 commonPitfalls 提示面试官候选易错点", () => {
    const prompt = buildInterviewerSystemPrompt(
      "backend-intern",
      baseContext,
      hints,
      sampleDocs,
    );
    // 至少有一条 commonPitfalls 出现在 prompt 里
    expect(prompt).toMatch(/业务场景|布隆过滤器|互斥锁|联合索引|EXPLAIN/);
  });

  it("不传 retrievedDocs 时,行为与原版一致(向后兼容)", () => {
    const prompt = buildInterviewerSystemPrompt("backend-intern", baseContext, hints);
    expect(prompt).toContain("后端开发实习生");
    expect(prompt).toContain("Redis 缓存三大问题");
  });
});

describe("buildFollowupSystemPrompt (RAG v1 - 接入 retrievedDocs)", () => {
  it("传入 retrievedDocs 时,追问 prompt 包含 commonPitfalls 作为追问线索", () => {
    const pressure: JobTargetPressureContext = {
      pressureTargets: ["项目深度", "技术取舍"],
      likelyWeaknesses: ["项目量化"],
      followupDirections: ["缓存方案与一致性"],
      escalationStyle: "先肯定再追问",
    };
    const prompt = buildFollowupSystemPrompt("backend-intern", pressure, sampleDocs);
    // 应该包含检索文档里的 commonPitfalls
    expect(prompt).toMatch(/业务场景|布隆过滤器|互斥锁|联合索引|EXPLAIN/);
  });

  it("传入 retrievedDocs 时,追问 prompt 包含 interviewQuestions 作为追问候选", () => {
    const prompt = buildFollowupSystemPrompt("backend-intern", undefined, sampleDocs);
    expect(prompt).toContain("热点 key");
  });

  it("不传 retrievedDocs 时,行为与原版一致(向后兼容)", () => {
    const prompt = buildFollowupSystemPrompt("backend-intern");
    expect(prompt).toContain("压力追问");
  });
});

describe("buildReviewSystemPrompt (RAG v1 - 接入 retrievedDocs)", () => {
  it("传入 retrievedDocs 时,复盘 prompt 包含 keyPoints 作为参考答案依据", () => {
    const prompt = buildReviewSystemPrompt("backend-intern", sampleDocs);
    expect(prompt).toContain("穿透的定义与解决方案");
    expect(prompt).toContain("EXPLAIN 执行计划解读");
  });

  it("传入 retrievedDocs 时,复盘 prompt 要求对照 keyPoints 找出候选人漏掉的点", () => {
    const prompt = buildReviewSystemPrompt("backend-intern", sampleDocs);
    // 应该有"漏掉"/"缺失"/"未覆盖"这类提示,引导 LLM 对照 keyPoints 找漏点
    expect(prompt).toMatch(/漏|缺失|未覆盖|对照|参考/);
  });

  it("不传 retrievedDocs 时,行为与原版一致(向后兼容)", () => {
    const prompt = buildReviewSystemPrompt("backend-intern");
    expect(prompt).toContain("复盘");
    expect(prompt).toContain("dimensionScores");
  });
});
