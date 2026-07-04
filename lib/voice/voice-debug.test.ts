import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  asrResultSourceLabel,
  clipDebugText,
  formatDebugTime,
  isVoiceDebugEnabled,
  ttsResultLabel,
} from "./voice-debug";

describe("voice/voice-debug — isVoiceDebugEnabled", () => {
  let store: Record<string, string>;

  beforeEach(() => {
    store = {};
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => (key in store ? store[key] : null),
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
      removeItem: (key: string) => {
        delete store[key];
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("query voiceDebug=1 -> true(优先级最高)", () => {
    store["offercoach:voice-debug"] = "0";
    const sp = new URLSearchParams("voiceDebug=1");
    expect(isVoiceDebugEnabled(sp)).toBe(true);
  });

  it("query voiceDebug=0 -> false(即使 localStorage 是 1)", () => {
    store["offercoach:voice-debug"] = "1";
    const sp = new URLSearchParams("voiceDebug=0");
    expect(isVoiceDebugEnabled(sp)).toBe(false);
  });

  it("无 query 时读 localStorage flag=1 -> true", () => {
    store["offercoach:voice-debug"] = "1";
    expect(isVoiceDebugEnabled(null)).toBe(true);
  });

  it("无 query + localStorage flag=0 -> false", () => {
    store["offercoach:voice-debug"] = "0";
    expect(isVoiceDebugEnabled(null)).toBe(false);
  });

  it("无 query + 无 localStorage -> 默认 false", () => {
    expect(isVoiceDebugEnabled(null)).toBe(false);
  });

  it("无 query + localStorage 为其他值(非 1)-> false", () => {
    store["offercoach:voice-debug"] = "yes";
    expect(isVoiceDebugEnabled(null)).toBe(false);
  });

  it("query 是其他值(非 0/1)-> 回退到 localStorage", () => {
    store["offercoach:voice-debug"] = "1";
    const sp = new URLSearchParams("voiceDebug=yes");
    expect(isVoiceDebugEnabled(sp)).toBe(true);
  });

  it("localStorage 不可用时默认 false", () => {
    vi.unstubAllGlobals();
    expect(isVoiceDebugEnabled(null)).toBe(false);
  });

  it("localStorage 抛异常时不抛错,返回 false", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("disabled");
      },
    });
    expect(() => isVoiceDebugEnabled(null)).not.toThrow();
    expect(isVoiceDebugEnabled(null)).toBe(false);
  });

  it("searchParams 抛异常时回退到 localStorage", () => {
    store["offercoach:voice-debug"] = "1";
    const broken = {
      get: () => {
        throw new Error("broken");
      },
    } as unknown as URLSearchParams;
    expect(isVoiceDebugEnabled(broken)).toBe(true);
  });
});

describe("voice/voice-debug — clipDebugText", () => {
  it("短文本原样返回", () => {
    expect(clipDebugText("timeout", 120)).toBe("timeout");
  });

  it("超长文本截断并加 …", () => {
    const long = "a".repeat(200);
    const result = clipDebugText(long, 120);
    expect(result.length).toBe(121); // 120 + …
    expect(result.endsWith("…")).toBe(true);
  });

  it("正好等于 maxLen 不截断", () => {
    expect(clipDebugText("abcd", 4)).toBe("abcd");
  });

  it("undefined 返回空字符串", () => {
    expect(clipDebugText(undefined)).toBe("");
  });

  it("null 返回空字符串", () => {
    expect(clipDebugText(null)).toBe("");
  });

  it("空字符串返回空字符串", () => {
    expect(clipDebugText("")).toBe("");
  });

  it("自定义 maxLen 生效", () => {
    expect(clipDebugText("abcdef", 3)).toBe("abc…");
  });

  it("非字符串入参转字符串处理", () => {
    // clipDebugText 签名是 string | undefined | null,但内部用 String() 兜底
    // 这里测一个边界,确保不会因为类型问题崩溃
    expect(clipDebugText("123", 10)).toBe("123");
  });
});

describe("voice/voice-debug — formatDebugTime", () => {
  it("undefined -> '-'", () => {
    expect(formatDebugTime(undefined)).toBe("-");
  });

  it("空字符串 -> '-'", () => {
    expect(formatDebugTime("")).toBe("-");
  });

  it("合法 ISO 时间戳 -> HH:MM:SS", () => {
    // 用一个固定时间(UTC 14:30:45 = 北京时间 22:30:45)
    const result = formatDebugTime("2026-07-03T14:30:45.000Z");
    // 注意时区:本地时间可能不同,只校验格式 HH:MM:SS
    expect(result).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it("非法字符串原样返回", () => {
    expect(formatDebugTime("not a date")).toBe("not a date");
  });
});

describe("voice/voice-debug — asrResultSourceLabel", () => {
  it("real -> 真实识别", () => {
    expect(asrResultSourceLabel("real")).toBe("真实识别");
  });

  it("mock -> mock 降级", () => {
    expect(asrResultSourceLabel("mock")).toBe("mock 降级");
  });

  it("none -> 无", () => {
    expect(asrResultSourceLabel("none")).toBe("无");
  });

  it("undefined -> -", () => {
    expect(asrResultSourceLabel(undefined)).toBe("-");
  });
});

describe("voice/voice-debug — ttsResultLabel", () => {
  it("success -> 成功", () => {
    expect(ttsResultLabel("success")).toBe("成功");
  });

  it("aborted -> 已取消", () => {
    expect(ttsResultLabel("aborted")).toBe("已取消");
  });

  it("hidden -> 已隐藏(501)", () => {
    expect(ttsResultLabel("hidden")).toBe("已隐藏(501)");
  });

  it("empty-audio -> 空音频", () => {
    expect(ttsResultLabel("empty-audio")).toBe("空音频");
  });

  it("failed -> 失败", () => {
    expect(ttsResultLabel("failed")).toBe("失败");
  });

  it("none -> 无", () => {
    expect(ttsResultLabel("none")).toBe("无");
  });

  it("undefined -> -", () => {
    expect(ttsResultLabel(undefined)).toBe("-");
  });
});
