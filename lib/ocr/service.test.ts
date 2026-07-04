import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ocrImageFile } from "./service";

describe("ocr/service - ocrImageFile", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("不支持的图片格式时返回失败", async () => {
    const blob = new Blob(["x"], { type: "image/gif" });
    const result = await ocrImageFile(blob);
    expect(result.success).toBe(false);
    expect(result.source).toBe("ocr");
    expect(result.message).toMatch(/格式|format/i);
    expect(result.text).toBe("");
  });

  it("文件为空时返回失败", async () => {
    const blob = new Blob([], { type: "image/png" });
    const result = await ocrImageFile(blob);
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/空|empty/i);
  });

  it("OCR 未配置时返回失败", async () => {
    vi.stubEnv("LLM_API_KEY", "");
    vi.stubEnv("LLM_BASE_URL", "");
    vi.stubEnv("OCR_MODEL", "");
    const blob = new Blob(["fake-image-bytes"], { type: "image/png" });
    const result = await ocrImageFile(blob);
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/未配置|not configured/i);
  });

  it("成功时返回提取的文本", async () => {
    vi.stubEnv("LLM_API_KEY", "sk-xxx");
    vi.stubEnv("LLM_BASE_URL", "https://api.example.com");
    vi.stubEnv("OCR_MODEL", "qwen-vl-max");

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

    const blob = new Blob(["fake-image-bytes"], { type: "image/png" });
    const result = await ocrImageFile(blob);

    expect(result.success).toBe(true);
    expect(result.source).toBe("ocr");
    expect(result.text).toContain("后端开发实习生");
    expect(result.message).toBeUndefined();
  });

  it("HTTP 错误时返回失败并带可读 message", async () => {
    vi.stubEnv("LLM_API_KEY", "sk-xxx");
    vi.stubEnv("LLM_BASE_URL", "https://api.example.com");
    vi.stubEnv("OCR_MODEL", "qwen-vl-max");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => "unauthorized",
      }),
    );

    const blob = new Blob(["fake-image-bytes"], { type: "image/png" });
    const result = await ocrImageFile(blob);

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/401|unauthorized/i);
  });

  it("支持 jpg/jpeg/webp 格式", async () => {
    vi.stubEnv("LLM_API_KEY", "sk-xxx");
    vi.stubEnv("LLM_BASE_URL", "https://api.example.com");
    vi.stubEnv("OCR_MODEL", "qwen-vl-max");

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          choices: [{ message: { content: "test text" } }],
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    for (const type of ["image/jpeg", "image/webp"]) {
      const blob = new Blob(["x"], { type });
      const result = await ocrImageFile(blob);
      expect(result.success).toBe(true);
    }
  });
});
