import { describe, expect, it } from "vitest";

// 不 mock ./aliyun-asr,直接测纯函数 resolveLanguageHints
// (这个函数不依赖 WebSocket/ffmpeg,纯字符串逻辑)
import { resolveLanguageHints } from "./aliyun-asr";

describe("voice/aliyun-asr — resolveLanguageHints (mixed 模式)", () => {
  it("mode=mixed 时返回中英双 hint ['zh', 'en']", () => {
    const hints = resolveLanguageHints("mixed");
    expect(hints).toEqual(["zh", "en"]);
  });

  it("mode 未传(undefined)时也默认中英双 hint(向后兼容)", () => {
    const hints = resolveLanguageHints(undefined);
    expect(hints).toEqual(["zh", "en"]);
  });

  it("返回的 hints 必须同时包含 zh 和 en(mixed 模式核心不变式)", () => {
    const hints = resolveLanguageHints("mixed");
    expect(hints).toContain("zh");
    expect(hints).toContain("en");
    // 必须有两个 hint(中英双)
    expect(hints.length).toBeGreaterThanOrEqual(2);
  });

  it("返回的 hints 可安全序列化为 JSON(用于 WebSocket payload)", () => {
    const hints = resolveLanguageHints("mixed");
    const json = JSON.stringify(hints);
    expect(json).toBe('["zh","en"]');
  });
});
