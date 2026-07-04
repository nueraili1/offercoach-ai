import { describe, expect, it } from "vitest";

import {
  classifyAliyunAsrError,
  isRetryableError,
} from "./aliyun-asr-errors";

describe("voice/aliyun-asr-errors — classifyAliyunAsrError", () => {
  it("TLS 握手前断开 -> retryable-network", () => {
    const cat = classifyAliyunAsrError(
      new Error(
        "Client network socket disconnected before secure TLS connection was established",
      ),
    );
    expect(cat.category).toBe("retryable-network");
    expect(cat.retryable).toBe(true);
  });

  it("ECONNRESET -> retryable-network", () => {
    const cat = classifyAliyunAsrError(
      new Error("read ECONNRESET"),
    );
    expect(cat.category).toBe("retryable-network");
    expect(cat.retryable).toBe(true);
  });

  it("ETIMEDOUT -> retryable-network", () => {
    const cat = classifyAliyunAsrError(
      new Error("connect ETIMEDOUT 1.2.3.4:443"),
    );
    expect(cat.category).toBe("retryable-network");
    expect(cat.retryable).toBe(true);
  });

  it("socket hang up -> retryable-network", () => {
    const cat = classifyAliyunAsrError(
      new Error("socket hang up"),
    );
    expect(cat.category).toBe("retryable-network");
    expect(cat.retryable).toBe(true);
  });

  it("含 'connect' 'failed' 也能识别为 retryable-network", () => {
    const cat = classifyAliyunAsrError(
      new Error("connect EHOSTUNREACH"),
    );
    expect(cat.category).toBe("retryable-network");
  });

  it("阿里云 ASR 超时 -> timeout(retryable)", () => {
    const cat = classifyAliyunAsrError(new Error("阿里云 ASR 超时"));
    expect(cat.category).toBe("timeout");
    expect(cat.retryable).toBe(true);
  });

  it("connect timeout -> timeout(retryable)", () => {
    const cat = classifyAliyunAsrError(new Error("connect timeout"));
    expect(cat.category).toBe("timeout");
    expect(cat.retryable).toBe(true);
  });

  it("recognition timeout -> timeout(retryable)", () => {
    const cat = classifyAliyunAsrError(
      new Error("recognition timeout: task-started 后未收到 task-finished"),
    );
    expect(cat.category).toBe("timeout");
    expect(cat.retryable).toBe(true);
  });

  it("WebSocket 401/鉴权失败 -> auth(不重试)", () => {
    const cat = classifyAliyunAsrError(
      new Error("WebSocket error: Unexpected server response: 401"),
    );
    expect(cat.category).toBe("auth");
    expect(cat.retryable).toBe(false);
  });

  it("task-failed 含 'Invalid.ApiKey' -> auth(不重试)", () => {
    const cat = classifyAliyunAsrError(
      new Error("阿里云 ASR 失败: InvalidApiKey: API key not valid"),
    );
    expect(cat.category).toBe("auth");
    expect(cat.retryable).toBe(false);
  });

  it("task-failed 含 'Parameter' 错误 -> provider(不重试)", () => {
    const cat = classifyAliyunAsrError(
      new Error("阿里云 ASR 失败: InvalidParameter: model not found"),
    );
    expect(cat.category).toBe("provider");
    expect(cat.retryable).toBe(false);
  });

  it("task-failed 含 'UnsupportedOperation' -> provider(不重试)", () => {
    const cat = classifyAliyunAsrError(
      new Error("阿里云 ASR 失败: UnsupportedOperation"),
    );
    expect(cat.category).toBe("provider");
    expect(cat.retryable).toBe(false);
  });

  it("WebSocket 错误(generic) -> unknown(不重试,保守)", () => {
    const cat = classifyAliyunAsrError(
      new Error("阿里云 ASR WebSocket 错误: something weird"),
    );
    expect(cat.category).toBe("unknown");
    expect(cat.retryable).toBe(false);
  });

  it("未知错误 -> unknown(不重试,保守)", () => {
    const cat = classifyAliyunAsrError(new Error("some unknown issue"));
    expect(cat.category).toBe("unknown");
    expect(cat.retryable).toBe(false);
  });

  it("空 error -> unknown", () => {
    const cat = classifyAliyunAsrError(new Error(""));
    expect(cat.category).toBe("unknown");
  });
});

describe("voice/aliyun-asr-errors — isRetryableError", () => {
  it("retryable-network -> true", () => {
    expect(
      isRetryableError(
        new Error("Client network socket disconnected before secure TLS connection was established"),
      ),
    ).toBe(true);
  });

  it("timeout -> true", () => {
    expect(isRetryableError(new Error("阿里云 ASR 超时"))).toBe(true);
  });

  it("auth -> false", () => {
    expect(
      isRetryableError(new Error("WebSocket error: Unexpected server response: 401")),
    ).toBe(false);
  });

  it("provider -> false", () => {
    expect(
      isRetryableError(
        new Error("阿里云 ASR 失败: InvalidParameter: model not found"),
      ),
    ).toBe(false);
  });

  it("unknown -> false(保守,不重试)", () => {
    expect(isRetryableError(new Error("未知错误"))).toBe(false);
  });
});
