/**
 * "重新识别一次"按钮可见性 + 错误文案 纯逻辑测试。
 */
import { describe, expect, it } from "vitest";

import {
  shouldShowRetryTranscription,
  getErrorHintForPhase,
  type FailurePhase,
} from "./can-retry";

describe("voice/can-retry — shouldShowRetryTranscription", () => {
  const base = {
    voiceState: "error" as const,
    hasLastRecordedBlob: true,
    failurePhase: "transcription" as FailurePhase,
  };

  it("error 态 + 有 blob + 识别阶段失败 -> 显示", () => {
    expect(shouldShowRetryTranscription(base)).toBe(true);
  });

  it("非 error 态一律不显示", () => {
    for (const state of [
      "idle",
      "recording",
      "paused",
      "processing",
      "ready",
    ] as const) {
      expect(
        shouldShowRetryTranscription({ ...base, voiceState: state }),
      ).toBe(false);
      }
  });

  it("没有 lastRecordedBlob 时不显示", () => {
    expect(
      shouldShowRetryTranscription({
        ...base,
        hasLastRecordedBlob: false,
      }),
    ).toBe(false);
  });

  it("录音阶段失败不显示(没有 blob 可重试)", () => {
    expect(
      shouldShowRetryTranscription({
        ...base,
        failurePhase: "recording",
      }),
    ).toBe(false);
  });

  it("未知失败阶段不显示(保守)", () => {
    expect(
      shouldShowRetryTranscription({
        ...base,
        failurePhase: "unknown",
      }),
    ).toBe(false);
  });

  it("有 blob 但失败阶段是 recording -> 不显示(无 blob 可重试)", () => {
    // 边界:理论上录音失败不会有 blob,但即便有也不该重试识别
    expect(
      shouldShowRetryTranscription({
        voiceState: "error",
        hasLastRecordedBlob: true,
        failurePhase: "recording",
      }),
    ).toBe(false);
  });
});

describe("voice/can-retry — getErrorHintForPhase", () => {
  it("录音阶段失败 -> 录音启动失败文案", () => {
    expect(
      getErrorHintForPhase({
        failurePhase: "recording",
        hasLastRecordedBlob: false,
      }),
    ).toContain("录音");
  });

  it("识别阶段失败 + 有 blob -> 建议重新识别一次", () => {
    const hint = getErrorHintForPhase({
      failurePhase: "transcription",
      hasLastRecordedBlob: true,
    });
    expect(hint).toContain("重新识别");
    expect(hint).not.toContain("TLS");
    expect(hint).not.toContain("WebSocket");
    expect(hint).not.toContain("timeout");
    expect(hint).not.toContain("socket");
    expect(hint).not.toContain("provider");
  });

  it("识别阶段失败 + 无 blob -> 通用兜底", () => {
    const hint = getErrorHintForPhase({
      failurePhase: "transcription",
      hasLastRecordedBlob: false,
    });
    expect(hint).toContain("识别失败");
  });

  it("未知阶段 -> 通用兜底", () => {
    const hint = getErrorHintForPhase({
      failurePhase: "unknown",
      hasLastRecordedBlob: true,
    });
    expect(hint).toContain("识别失败");
  });

  it("所有文案都不暴露底层技术错误", () => {
    const phases: FailurePhase[] = ["recording", "transcription", "unknown"];
    for (const phase of phases) {
      for (const hasBlob of [true, false]) {
        const hint = getErrorHintForPhase({
          failurePhase: phase,
          hasLastRecordedBlob: hasBlob,
        });
        expect(hint).not.toMatch(/\bTLS\b/);
        expect(hint).not.toMatch(/\bWebSocket\b/);
        expect(hint).not.toMatch(/timeout/i);
        expect(hint).not.toMatch(/\bsocket\b/i);
        expect(hint).not.toMatch(/\bprovider\b/i);
      }
    }
  });
});
