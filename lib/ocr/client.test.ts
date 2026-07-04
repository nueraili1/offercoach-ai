import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { extractTextFromImage, getOcrConfig } from "./client";

describe("ocr/client - getOcrConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("LLM_API_KEY 缺失时返回 null", () => {
    vi.stubEnv("LLM_API_KEY", "");
    vi.stubEnv("LLM_BASE_URL", "https://api.example.com");
    vi.stubEnv("OCR_MODEL", "qwen-vl-max");
    expect(getOcrConfig()).toBeNull();
  });

  it("OCR_MODEL 缺失时返回 null", () => {
    vi.stubEnv("LLM_API_KEY", "sk-xxx");
    vi.stubEnv("LLM_BASE_URL", "https://api.example.com");
    vi.stubEnv("OCR_MODEL", "");
    expect(getOcrConfig()).toBeNull();
  });

  it("占位 API key 视为未配置", () => {
    vi.stubEnv("LLM_API_KEY", "your_dashscope_api_key");
    vi.stubEnv("LLM_BASE_URL", "https://api.example.com");
    vi.stubEnv("OCR_MODEL", "qwen-vl-max");
    expect(getOcrConfig()).toBeNull();
  });

  it("三项都配置时返回 config", () => {
    vi.stubEnv("LLM_API_KEY", "sk-xxx");
    vi.stubEnv("LLM_BASE_URL", "https://api.example.com");
    vi.stubEnv("OCR_MODEL", "qwen-vl-max");
    const cfg = getOcrConfig();
    expect(cfg).toEqual({
      apiKey: "sk-xxx",
      baseUrl: "https://api.example.com",
      model: "qwen-vl-max",
    });
  });
});

describe("ocr/client - extractTextFromImage", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_API_KEY", "sk-xxx");
    vi.stubEnv("LLM_BASE_URL", "https://api.example.com");
    vi.stubEnv("OCR_MODEL", "qwen-vl-max");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("OCR 未配置时抛错", async () => {
    vi.stubEnv("LLM_API_KEY", "");
    vi.stubEnv("OCR_MODEL", "");
    await expect(extractTextFromImage(Buffer.from("x"), "image/png")).rejects.toThrow(
      /未配置|not configured/i,
    );
  });

  it("成功时返回提取的文本", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          choices: [
            {
              message: {
                content: "岗位名称:后端开发实习生\n岗位职责:\n1. 参与系统设计",
              },
            },
          ],
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await extractTextFromImage(Buffer.from("fake-image"), "image/png");

    expect(result.text).toContain("后端开发实习生");
    expect(fetchMock).toHaveBeenCalledOnce();
    const callArgs = fetchMock.mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    expect(body.model).toBe("qwen-vl-max");
    expect(body.messages[0].content[1].image_url.url).toContain("data:image/png;base64,");
  });

  it("HTTP 错误时抛错并带上 status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => "unauthorized",
      }),
    );
    await expect(extractTextFromImage(Buffer.from("x"), "image/png")).rejects.toThrow(/401/);
  });

  it("响应 JSON 解析失败时抛错", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => "not-json",
      }),
    );
    await expect(extractTextFromImage(Buffer.from("x"), "image/png")).rejects.toThrow(/JSON/);
  });

  it("LLM 返回空 content 时抛错", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ choices: [{ message: { content: "" } }] }),
      }),
    );
    await expect(extractTextFromImage(Buffer.from("x"), "image/png")).rejects.toThrow(/空|empty/i);
  });

  it("超时后抛 AbortError 包装的错误", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((_url, opts) => {
        return new Promise((_, reject) => {
          opts.signal?.addEventListener("abort", () => {
            const err = new Error("aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      }),
    );
    await expect(
      extractTextFromImage(Buffer.from("x"), "image/png", { timeoutMs: 50 }),
    ).rejects.toThrow(/超时|timeout/i);
  });
});
