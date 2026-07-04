/**
 * 语音请求防重入 / latest-wins 工具测试。
 */
import { describe, expect, it } from "vitest";

import { isAbortError, isLatestRequest } from "./request-guard";

describe("voice/request-guard — isAbortError", () => {
  it("DOMException AbortError -> true", () => {
    const err = new DOMException("aborted", "AbortError");
    expect(isAbortError(err)).toBe(true);
  });

  it("普通 Error -> false", () => {
    expect(isAbortError(new Error("network timeout"))).toBe(false);
    expect(isAbortError(new Error("TLS handshake failed"))).toBe(false);
  });

  it("消息里带 aborted(大小写不敏感) -> true", () => {
    const err = new Error("The user aborted a request");
    expect(isAbortError(err)).toBe(true);
  });

  it("null / undefined / 非对象 -> false", () => {
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError(undefined)).toBe(false);
    expect(isAbortError("string")).toBe(false);
    expect(isAbortError(123)).toBe(false);
  });

  it("不带 name 的对象 -> false", () => {
    expect(isAbortError({})).toBe(false);
    expect(isAbortError({ message: "something" })).toBe(false);
  });

  it("name='AbortError' 但不是 DOMException 也算 abort", () => {
    const fakeAbort = { name: "AbortError", message: "fake" };
    expect(isAbortError(fakeAbort)).toBe(true);
  });
});

describe("voice/request-guard — isLatestRequest", () => {
  it("snapshot === current -> true(仍是最新)", () => {
    expect(isLatestRequest(5, 5)).toBe(true);
  });

  it("snapshot < current -> false(已被覆盖)", () => {
    expect(isLatestRequest(3, 5)).toBe(false);
  });

  it("snapshot > current -> false(理论上不应该发生)", () => {
    expect(isLatestRequest(7, 5)).toBe(false);
  });
});
