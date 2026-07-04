import { describe, expect, it, vi, beforeEach } from "vitest";

import type { InterviewMessage, ScenarioId } from "@/types";
import { scenarioQuestions } from "@/lib/mocks/data";

// Mock the LLM client so we can test fallback behavior
vi.mock("./client", () => ({
  isLLMAvailable: () => false, // 默认走 mock fallback
  chatText: vi.fn(),
  chatJson: vi.fn(),
}));

// Import after mock setup
import { generateNextQuestion } from "./interview-service";

const dummyMessages: InterviewMessage[] = [
  {
    id: "msg-0",
    role: "assistant",
    content: "请做自我介绍",
    questionType: "self-introduction",
    timestamp: new Date().toISOString(),
  },
  {
    id: "msg-1",
    role: "user",
    content: "我叫张三，学的是计算机专业",
    questionType: "self-introduction",
    timestamp: new Date().toISOString(),
  },
];

const scenarios: ScenarioId[] = [
  "backend-intern",
  "frontend-intern",
  "test-development",
  "ai-application",
  "resume-simulation",
  "general-interview",
];

describe("generateNextQuestion — 固定 5 轮主流程", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ============================================================
  // 测试 1-4:每轮答完后必须返回下一题
  // ============================================================

  it("第 0 题答完 -> 必出第 1 题 (project)", async () => {
    const result = await generateNextQuestion({
      scenarioId: "backend-intern",
      currentQuestionIndex: 0,
      messages: dummyMessages,
    });

    expect(result.status).toBe("followup-ready");
    expect(result.nextQuestion).toBeTruthy();
    expect(result.nextQuestionType).toBe("project");
    expect(result.statusHint).toContain("2 / 5");
  });

  it("第 1 题答完 -> 必出第 2 题 (foundation)", async () => {
    const result = await generateNextQuestion({
      scenarioId: "backend-intern",
      currentQuestionIndex: 1,
      messages: dummyMessages,
    });

    expect(result.status).toBe("followup-ready");
    expect(result.nextQuestion).toBeTruthy();
    expect(result.nextQuestionType).toBe("foundation");
    expect(result.statusHint).toContain("3 / 5");
  });

  it("第 2 题答完 -> 必出第 3 题 (scenario)", async () => {
    const result = await generateNextQuestion({
      scenarioId: "backend-intern",
      currentQuestionIndex: 2,
      messages: dummyMessages,
    });

    expect(result.status).toBe("followup-ready");
    expect(result.nextQuestion).toBeTruthy();
    expect(result.nextQuestionType).toBe("scenario");
    expect(result.statusHint).toContain("4 / 5");
  });

  it("第 3 题答完 -> 必出第 4 题 (reflection)", async () => {
    const result = await generateNextQuestion({
      scenarioId: "backend-intern",
      currentQuestionIndex: 3,
      messages: dummyMessages,
    });

    expect(result.status).toBe("followup-ready");
    expect(result.nextQuestion).toBeTruthy();
    expect(result.nextQuestionType).toBe("reflection");
    expect(result.statusHint).toContain("5 / 5");
  });

  // ============================================================
  // 测试 5:第 5 题答完 -> completed
  // ============================================================

  it("第 4 题答完 -> 主流程 completed", async () => {
    const result = await generateNextQuestion({
      scenarioId: "backend-intern",
      currentQuestionIndex: 4,
      messages: dummyMessages,
    });

    expect(result.status).toBe("completed");
    expect(result.nextQuestion).toBeUndefined();
    expect(result.statusHint).toContain("5 轮已完成");
  });

  // ============================================================
  // 测试 6:前 4 轮不会提前 completed
  // ============================================================

  it("前 4 轮 (index 0-3) 都不会返回 completed", async () => {
    for (let i = 0; i < 4; i++) {
      const result = await generateNextQuestion({
        scenarioId: "general-interview",
        currentQuestionIndex: i,
        messages: dummyMessages,
      });
      expect(result.status).not.toBe("completed");
      expect(result.nextQuestion).toBeTruthy();
    }
  });

  // ============================================================
  // 测试 7:所有场景都有 5 题兜底题库
  // ============================================================

  it("所有 6 个场景的 scenarioQuestions 都有 5 题", () => {
    for (const scenarioId of scenarios) {
      const questions = scenarioQuestions[scenarioId];
      expect(questions).toBeDefined();
      expect(questions.length).toBeGreaterThanOrEqual(5);
      // 每题都不能是空字符串
      for (const q of questions) {
        expect(q.trim().length).toBeGreaterThan(0);
      }
    }
  });

  // ============================================================
  // 测试 8:所有场景 mock 模式下都能跑完 5 轮
  // ============================================================

  it("所有场景 mock 模式下 0->1->2->3->4 完整跑完 5 轮", async () => {
    for (const scenarioId of scenarios) {
      for (let i = 0; i < 4; i++) {
        const result = await generateNextQuestion({
          scenarioId,
          currentQuestionIndex: i,
          messages: dummyMessages,
        });
        expect(result.status).toBe("followup-ready");
        expect(result.nextQuestion).toBeTruthy();
      }
      // 第 5 题答完
      const finalResult = await generateNextQuestion({
        scenarioId,
        currentQuestionIndex: 4,
        messages: dummyMessages,
      });
      expect(finalResult.status).toBe("completed");
    }
  });

  // ============================================================
  // 测试 9:兜底题内容与轮次类型匹配
  // ============================================================

  it("兜底题内容与轮次类型匹配 (backend-intern)", async () => {
    // 答完 index 1 (project) -> 返回 index 2 (foundation), 应该是 Redis 相关
    const r1 = await generateNextQuestion({
      scenarioId: "backend-intern",
      currentQuestionIndex: 1,
      messages: dummyMessages,
    });
    expect(r1.nextQuestionType).toBe("foundation");
    expect(r1.nextQuestion).toContain("Redis");

    // 答完 index 2 (foundation) -> 返回 index 3 (scenario), 应该是线上排障
    const r2 = await generateNextQuestion({
      scenarioId: "backend-intern",
      currentQuestionIndex: 2,
      messages: dummyMessages,
    });
    expect(r2.nextQuestionType).toBe("scenario");
    expect(r2.nextQuestion).toContain("排查");
  });
});
