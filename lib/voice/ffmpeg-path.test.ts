import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";

import { resolveFfmpegPath } from "./ffmpeg-path";

// mock @ffmpeg-installer/ffmpeg,避免依赖真实系统环境
vi.mock("@ffmpeg-installer/ffmpeg", () => ({
  default: { path: "/mock/bundled/ffmpeg" },
}));

describe("ffmpeg-path — resolveFfmpegPath", () => {
  const ORIGINAL_FFMPEG_PATH = process.env.FFMPEG_PATH;

  beforeEach(() => {
    // 每个用例前清掉环境变量,避免互相污染
    delete process.env.FFMPEG_PATH;
  });

  afterEach(() => {
    // 还原原值
    if (ORIGINAL_FFMPEG_PATH === undefined) {
      delete process.env.FFMPEG_PATH;
    } else {
      process.env.FFMPEG_PATH = ORIGINAL_FFMPEG_PATH;
    }
  });

  it("FFMPEG_PATH 已设置时,优先返回环境变量", () => {
    process.env.FFMPEG_PATH = "/usr/local/bin/ffmpeg";
    expect(resolveFfmpegPath()).toBe("/usr/local/bin/ffmpeg");
  });

  it("FFMPEG_PATH 未设置时,返回 @ffmpeg-installer/ffmpeg 的 path", () => {
    expect(resolveFfmpegPath()).toBe("/mock/bundled/ffmpeg");
  });

  it("FFMPEG_PATH 为空字符串时,仍回退到 installer path", () => {
    process.env.FFMPEG_PATH = "";
    expect(resolveFfmpegPath()).toBe("/mock/bundled/ffmpeg");
  });

  it("FFMPEG_PATH 仅空白字符时,仍回退到 installer path", () => {
    process.env.FFMPEG_PATH = "   ";
    expect(resolveFfmpegPath()).toBe("/mock/bundled/ffmpeg");
  });

  it("installer path 拿不到时(为空),回退为 'ffmpeg'", async () => {
    // 动态改 mock,模拟 installer.path 为空
    vi.doMock("@ffmpeg-installer/ffmpeg", () => ({ default: { path: "" } }));
    vi.resetModules();
    const mod = await import("./ffmpeg-path");
    expect(mod.resolveFfmpegPath()).toBe("ffmpeg");
    vi.doUnmock("@ffmpeg-installer/ffmpeg");
    vi.resetModules();
  });

  it("installer 整个对象拿不到 path 字段时,回退为 'ffmpeg'", async () => {
    vi.doMock("@ffmpeg-installer/ffmpeg", () => ({ default: {} }));
    vi.resetModules();
    const mod = await import("./ffmpeg-path");
    expect(mod.resolveFfmpegPath()).toBe("ffmpeg");
    vi.doUnmock("@ffmpeg-installer/ffmpeg");
    vi.resetModules();
  });
});
