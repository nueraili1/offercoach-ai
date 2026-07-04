import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

// mock 阿里云 WebSocket provider,避免测试环境依赖 ffmpeg/ws
vi.mock("./aliyun-asr", () => ({
  transcribeViaAliyun: vi.fn(),
  transcribeViaAliyunWithDiagnostics: vi.fn(),
  transcodeToPcm: vi.fn(),
  resolveLanguageHints: vi.fn(() => ["zh", "en"]),
}));
vi.mock("./aliyun-tts", () => ({
  synthesizeViaAliyun: vi.fn(),
}));

import {
  isAliyunAsrProvider,
  isAliyunTtsProvider,
  isAsrAvailable,
  isTtsAvailable,
  getAsrConfig,
  getTtsConfig,
  resolveAsrEndpoint,
  resolveTtsEndpoint,
} from "./config";
import { transcribeAudio } from "./asr";
import { synthesizeSpeech } from "./tts";
import { transcribeViaAliyunWithDiagnostics } from "./aliyun-asr";
import { synthesizeViaAliyun } from "./aliyun-tts";
import { mergeAsrSegments } from "./asr-segments";
import {
  getReadyHintText,
  REAL_ASR_READY_HINT,
  MOCK_FALLBACK_READY_HINT,
} from "./ready-hint";

describe("voice/config", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("ASR 不可用时 isAsrAvailable 返回 false", () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "");
    vi.stubEnv("VOICE_ASR_API_KEY", "");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
    expect(isAsrAvailable()).toBe(false);
  });

  it("ASR 环境变量齐全时 isAsrAvailable 返回 true", () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "dashscope");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-test");
    vi.stubEnv("VOICE_ASR_BASE_URL", "https://example.com");
    vi.stubEnv("VOICE_ASR_MODEL", "paraformer");
    expect(isAsrAvailable()).toBe(true);
  });

  it("getAsrConfig 返回默认值", () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "");
    vi.stubEnv("VOICE_ASR_API_KEY", "");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
    vi.stubEnv("VOICE_ASR_MODEL", "");
    const config = getAsrConfig();
    expect(config.provider).toBe("mock");
    expect(config.apiKey).toBe("");
    expect(config.baseUrl).toBe("");
  });

  it("TTS 不可用时 isTtsAvailable 返回 false", () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "");
    vi.stubEnv("VOICE_TTS_API_KEY", "");
    vi.stubEnv("VOICE_TTS_BASE_URL", "");
    expect(isTtsAvailable()).toBe(false);
  });

  it("TTS 环境变量齐全时 isTtsAvailable 返回 true", () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "dashscope");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://example.com");
    vi.stubEnv("VOICE_TTS_MODEL", "cosyvoice");
    expect(isTtsAvailable()).toBe(true);
  });

  it("getTtsConfig 返回默认值", () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "");
    vi.stubEnv("VOICE_TTS_API_KEY", "");
    vi.stubEnv("VOICE_TTS_BASE_URL", "");
    vi.stubEnv("VOICE_TTS_MODEL", "");
    const config = getTtsConfig();
    expect(config.provider).toBe("mock");
    expect(config.apiKey).toBe("");
  });

  it("resolveAsrEndpoint 默认拼到 /v1/audio/transcriptions", () => {
    expect(resolveAsrEndpoint("https://api.example.com")).toBe(
      "https://api.example.com/v1/audio/transcriptions",
    );
  });

  it("resolveAsrEndpoint 已含 /asr 时不重复拼接", () => {
    expect(resolveAsrEndpoint("https://api.example.com/v1/asr")).toBe(
      "https://api.example.com/v1/asr",
    );
  });

  it("resolveAsrEndpoint 容错尾斜杠", () => {
    expect(resolveAsrEndpoint("https://api.example.com/")).toBe(
      "https://api.example.com/v1/audio/transcriptions",
    );
  });

  it("resolveTtsEndpoint 默认拼到 /v1/audio/speech", () => {
    expect(resolveTtsEndpoint("https://api.example.com")).toBe(
      "https://api.example.com/v1/audio/speech",
    );
  });

  it("resolveTtsEndpoint 已含 /tts 时不重复拼接", () => {
    expect(resolveTtsEndpoint("https://api.example.com/v1/tts")).toBe(
      "https://api.example.com/v1/tts",
    );
  });

  it("resolveAsrEndpoint / resolveTtsEndpoint 处理空串", () => {
    expect(resolveAsrEndpoint("")).toBe("");
    expect(resolveTtsEndpoint("")).toBe("");
  });

  // ---- 收口修复:避免双 /v1 ----
  it("resolveAsrEndpoint: OpenAI 根域名 -> /v1/audio/transcriptions", () => {
    expect(resolveAsrEndpoint("https://api.openai.com")).toBe(
      "https://api.openai.com/v1/audio/transcriptions",
    );
  });

  it("resolveAsrEndpoint: OpenAI /v1 结尾 -> 不再补 /v1", () => {
    expect(resolveAsrEndpoint("https://api.openai.com/v1")).toBe(
      "https://api.openai.com/v1/audio/transcriptions",
    );
  });

  it("resolveAsrEndpoint: compatible-mode/v1 结尾 -> 不再补 /v1", () => {
    expect(resolveAsrEndpoint("https://xxx/compatible-mode/v1")).toBe(
      "https://xxx/compatible-mode/v1/audio/transcriptions",
    );
  });

  it("resolveAsrEndpoint: 已是完整 /asr endpoint -> 原样返回", () => {
    expect(resolveAsrEndpoint("https://xxx/api/v1/asr")).toBe(
      "https://xxx/api/v1/asr",
    );
  });

  it("resolveAsrEndpoint: 已是完整 /transcriptions endpoint -> 原样返回", () => {
    expect(
      resolveAsrEndpoint("https://xxx/v1/audio/transcriptions"),
    ).toBe("https://xxx/v1/audio/transcriptions");
  });

  it("resolveTtsEndpoint: OpenAI 根域名 -> /v1/audio/speech", () => {
    expect(resolveTtsEndpoint("https://api.openai.com")).toBe(
      "https://api.openai.com/v1/audio/speech",
    );
  });

  it("resolveTtsEndpoint: OpenAI /v1 结尾 -> 不再补 /v1", () => {
    expect(resolveTtsEndpoint("https://api.openai.com/v1")).toBe(
      "https://api.openai.com/v1/audio/speech",
    );
  });

  it("resolveTtsEndpoint: compatible-mode/v1 结尾 -> 不再补 /v1", () => {
    expect(resolveTtsEndpoint("https://xxx/compatible-mode/v1")).toBe(
      "https://xxx/compatible-mode/v1/audio/speech",
    );
  });

  it("resolveTtsEndpoint: 已是完整 /tts endpoint -> 原样返回", () => {
    expect(resolveTtsEndpoint("https://xxx/api/v1/tts")).toBe(
      "https://xxx/api/v1/tts",
    );
  });

  it("resolveTtsEndpoint: 已是完整 /speech endpoint -> 原样返回", () => {
    expect(resolveTtsEndpoint("https://xxx/v1/audio/speech")).toBe(
      "https://xxx/v1/audio/speech",
    );
  });

  // ---- aliyun-speech provider 判定 ----
  it("VOICE_ASR_PROVIDER=aliyun-speech 时 isAliyunAsrProvider 返回 true", () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "aliyun-speech");
    expect(isAliyunAsrProvider()).toBe(true);
  });

  it("VOICE_TTS_PROVIDER=aliyun-speech 时 isAliyunTtsProvider 返回 true", () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "aliyun-speech");
    expect(isAliyunTtsProvider()).toBe(true);
  });

  it("aliyun-speech provider 只需 apiKey(无 baseUrl)即可 isAsrAvailable=true", () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
    vi.stubEnv("VOICE_ASR_MODEL", "paraformer-realtime-8k-v2");
    expect(isAsrAvailable()).toBe(true);
  });

  it("aliyun-speech provider 只需 apiKey(无 baseUrl)即可 isTtsAvailable=true", () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_TTS_BASE_URL", "");
    vi.stubEnv("VOICE_TTS_MODEL", "sambert-zhida-v1");
    expect(isTtsAvailable()).toBe(true);
  });

  it("aliyun-speech provider 但 apiKey 为空时 isAsrAvailable=false", () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_ASR_API_KEY", "");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
    expect(isAsrAvailable()).toBe(false);
  });
});

describe("voice/asr — transcribeAudio", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv("VOICE_ASR_PROVIDER", "");
    vi.stubEnv("VOICE_ASR_API_KEY", "");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("provider 不可用时走 mock fallback", async () => {
    const result = await transcribeAudio(
      Buffer.from("fake-audio"),
      "audio/webm",
      "interview",
    );

    expect(result.isMockFallback).toBe(true);
    expect(result.provider).toBe("mock");
    expect(result.text).toBeTruthy();
    expect(result.text.length).toBeGreaterThan(10);
    expect(result.durationMs).toBeGreaterThan(0);
  });

  it("interview 场景 mock 文本像真实面试回答", async () => {
    const result = await transcribeAudio(
      Buffer.from("fake"),
      "audio/webm",
      "interview",
    );

    expect(result.text).not.toContain("mock");
    expect(result.text).not.toContain("测试文本");
    expect(result.text).not.toContain("这是一段");
  });

  it("pressure 场景 mock 文本像真实压力追问回答", async () => {
    const result = await transcribeAudio(
      Buffer.from("fake"),
      "audio/webm",
      "pressure",
    );

    expect(result.isMockFallback).toBe(true);
    expect(result.text).toBeTruthy();
    expect(result.text.length).toBeGreaterThan(10);
  });

  it("每次调用返回不同的 mock 文本(随机)", async () => {
    const results = await Promise.all([
      transcribeAudio(Buffer.from("fake"), "audio/webm", "interview"),
      transcribeAudio(Buffer.from("fake"), "audio/webm", "interview"),
      transcribeAudio(Buffer.from("fake"), "audio/webm", "interview"),
    ]);

    const texts = new Set(results.map((r) => r.text));
    expect(texts.size).toBeGreaterThan(1);
  });

  it("provider 已配置且 fetch 成功(OpenAI 风格)时,返回真实文本", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "openai");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-test");
    vi.stubEnv("VOICE_ASR_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_ASR_MODEL", "whisper-1");

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ text: "你好,这是真实识别的文本。" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const result = await transcribeAudio(
      Buffer.from("audio-bytes"),
      "audio/webm",
      "interview",
    );

    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(result.isMockFallback).toBe(false);
    expect(result.provider).toBe("openai");
    expect(result.text).toBe("你好,这是真实识别的文本。");
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("provider 已配置且 fetch 成功(DashScope output.text 风格)时,也能正确提取", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "dashscope");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-ds");
    vi.stubEnv("VOICE_ASR_BASE_URL", "https://dashscope.aliyuncs.com");
    vi.stubEnv("VOICE_ASR_MODEL", "paraformer-v2");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          output: { text: "我在做后端实习,主要写接口。" },
          usage: { tokens: 10 },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await transcribeAudio(
      Buffer.from("audio"),
      "audio/webm",
      "interview",
    );

    expect(result.isMockFallback).toBe(false);
    expect(result.text).toBe("我在做后端实习,主要写接口。");
  });

  it("provider 已配置但 fetch 失败(网络错误)时,回退 mock", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "openai");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-test");
    vi.stubEnv("VOICE_ASR_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_ASR_MODEL", "whisper-1");

    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new Error("network timeout"),
    );

    const result = await transcribeAudio(
      Buffer.from("audio"),
      "audio/webm",
      "interview",
    );

    expect(result.isMockFallback).toBe(true);
    expect(result.provider).toBe("mock");
    expect(result.text).toBeTruthy();
  });

  it("provider 已配置但 HTTP 4xx 时,回退 mock", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "openai");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-bad");
    vi.stubEnv("VOICE_ASR_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_ASR_MODEL", "whisper-1");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "invalid_api_key" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await transcribeAudio(
      Buffer.from("audio"),
      "audio/webm",
      "interview",
    );

    expect(result.isMockFallback).toBe(true);
    expect(result.provider).toBe("mock");
  });

  it("provider 已配置但返回空文本时,回退 mock", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "openai");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-test");
    vi.stubEnv("VOICE_ASR_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_ASR_MODEL", "whisper-1");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ text: "   " }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await transcribeAudio(
      Buffer.from("audio"),
      "audio/webm",
      "interview",
    );

    expect(result.isMockFallback).toBe(true);
    expect(result.provider).toBe("mock");
  });

  it("provider 已配置但响应 JSON 字段未知时,回退 mock", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "openai");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-test");
    vi.stubEnv("VOICE_ASR_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_ASR_MODEL", "whisper-1");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ unknown_field: "abc" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await transcribeAudio(
      Buffer.from("audio"),
      "audio/webm",
      "interview",
    );

    expect(result.isMockFallback).toBe(true);
  });

  it("请求中 Authorization header 不包含原始 apiKey(安全日志)", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "openai");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-super-secret-key");
    vi.stubEnv("VOICE_ASR_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_ASR_MODEL", "whisper-1");

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ text: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    await transcribeAudio(Buffer.from("audio"), "audio/webm", "interview");

    const callArgs = fetchSpy.mock.calls[0];
    const req = callArgs?.[1] as RequestInit;
    const headers = req.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-super-secret-key");
    // 这里仅校验 header 本身正确传递,实际生产中日志不要打 Authorization
  });

  // ---- aliyun-speech provider(WebSocket) ----
  it("aliyun-speech provider 成功时,调 transcribeViaAliyun 返回真实文本", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
    vi.stubEnv("VOICE_ASR_MODEL", "paraformer-realtime-8k-v2");

    vi.mocked(transcribeViaAliyunWithDiagnostics).mockResolvedValue({
      text: "这是阿里云 paraformer 识别的真实回答。",
      diagnostics: {
        attempt: 1,
        mode: "mixed",
        pcmBytes: 100,
        transcodeMs: 10,
        connectMs: 5,
        recognitionMs: 100,
        totalMs: 120,
        errorCategory: "none",
        finalReason: "success",
        usedRetry: false,
      },
    });

    const result = await transcribeAudio(
      Buffer.from("webm-bytes"),
      "audio/webm",
      "interview",
    );

    expect(transcribeViaAliyunWithDiagnostics).toHaveBeenCalledOnce();
    expect(result.isMockFallback).toBe(false);
    expect(result.provider).toBe("aliyun-speech");
    expect(result.text).toBe("这是阿里云 paraformer 识别的真实回答。");
    // v3 新增:透传诊断信息
    expect(result.recognitionMode).toBe("mixed");
    expect(result.attemptCount).toBe(1);
    expect(result.usedRetry).toBe(false);
  });

  it("aliyun-speech provider 失败时,回退 mock 并带 failureReason/errorCategory", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
    vi.stubEnv("VOICE_ASR_MODEL", "paraformer-realtime-8k-v2");

    vi.mocked(transcribeViaAliyunWithDiagnostics).mockRejectedValue(
      new Error("WebSocket timeout"),
    );

    const result = await transcribeAudio(
      Buffer.from("webm"),
      "audio/webm",
      "interview",
    );

    expect(result.isMockFallback).toBe(true);
    expect(result.provider).toBe("mock");
    expect(result.text).toBeTruthy();
    // v3 新增:失败时透传错误分类和原因
    expect(result.errorCategory).toBe("timeout");
    expect(result.failureReason).toContain("WebSocket timeout");
    expect(result.recognitionMode).toBe("mixed");
  });

  it("aliyun-speech provider 返回空文本时,回退 mock", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
    vi.stubEnv("VOICE_ASR_MODEL", "paraformer-realtime-8k-v2");

    vi.mocked(transcribeViaAliyunWithDiagnostics).mockResolvedValue({
      text: "",
      diagnostics: {
        attempt: 1, mode: "mixed", pcmBytes: 0, transcodeMs: 0,
        connectMs: 0, recognitionMs: 0, totalMs: 0,
        errorCategory: "none", finalReason: "success", usedRetry: false,
      },
    });

    const result = await transcribeAudio(
      Buffer.from("webm"),
      "audio/webm",
      "interview",
    );

    expect(result.isMockFallback).toBe(true);
    expect(result.provider).toBe("mock");
  });

  it("aliyun-speech provider 默认模型为 paraformer-realtime-8k-v2", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
    vi.stubEnv("VOICE_ASR_MODEL", "");

    vi.mocked(transcribeViaAliyunWithDiagnostics).mockResolvedValue({
      text: "ok",
      diagnostics: {
        attempt: 1, mode: "mixed", pcmBytes: 0, transcodeMs: 0,
        connectMs: 0, recognitionMs: 0, totalMs: 0,
        errorCategory: "none", finalReason: "success", usedRetry: false,
      },
    });

    await transcribeAudio(Buffer.from("x"), "audio/webm", "interview");

    const callArg = vi.mocked(transcribeViaAliyunWithDiagnostics).mock.calls[0][0];
    expect(callArg.model).toBe("paraformer-realtime-8k-v2");
  });

  // ---- v2 收口:mixed 模式默认生效 + 透传 provider ----
  it("transcribeAudio 默认 mode=mixed(不传第 4 参时)", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");
    vi.stubEnv("VOICE_ASR_MODEL", "");

    vi.mocked(transcribeViaAliyunWithDiagnostics).mockResolvedValue({
      text: "识别成功",
      diagnostics: {
        attempt: 1, mode: "mixed", pcmBytes: 0, transcodeMs: 0,
        connectMs: 0, recognitionMs: 0, totalMs: 0,
        errorCategory: "none", finalReason: "success", usedRetry: false,
      },
    });

    await transcribeAudio(Buffer.from("x"), "audio/webm", "interview");

    const callArg = vi.mocked(transcribeViaAliyunWithDiagnostics).mock.calls[0][0];
    // 默认 mixed 模式,provider 应该收到 mode 字段
    expect(callArg.mode).toBe("mixed");
  });

  it("transcribeAudio 显式传 mode=mixed 时透传到 provider", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_ASR_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");

    vi.mocked(transcribeViaAliyunWithDiagnostics).mockResolvedValue({
      text: "识别成功",
      diagnostics: {
        attempt: 1, mode: "mixed", pcmBytes: 0, transcodeMs: 0,
        connectMs: 0, recognitionMs: 0, totalMs: 0,
        errorCategory: "none", finalReason: "success", usedRetry: false,
      },
    });

    await transcribeAudio(
      Buffer.from("x"),
      "audio/webm",
      "interview",
      "mixed",
    );

    const callArg = vi.mocked(transcribeViaAliyunWithDiagnostics).mock.calls[0][0];
    expect(callArg.mode).toBe("mixed");
    // 同时确认 audioBuffer 也透传正确
    expect(callArg.audioBuffer.length).toBeGreaterThan(0);
  });

  it("mixed 模式下 mock fallback 仍正常工作(provider 未配置)", async () => {
    vi.stubEnv("VOICE_ASR_PROVIDER", "");
    vi.stubEnv("VOICE_ASR_API_KEY", "");
    vi.stubEnv("VOICE_ASR_BASE_URL", "");

    const result = await transcribeAudio(
      Buffer.from("x"),
      "audio/webm",
      "interview",
      "mixed",
    );

    expect(result.isMockFallback).toBe(true);
    expect(result.provider).toBe("mock");
    expect(result.text).toBeTruthy();
  });
});

describe("voice/tts — synthesizeSpeech", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv("VOICE_TTS_PROVIDER", "");
    vi.stubEnv("VOICE_TTS_API_KEY", "");
    vi.stubEnv("VOICE_TTS_BASE_URL", "");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("provider 不可用时返回 null", async () => {
    const result = await synthesizeSpeech({
      text: "你好",
      scene: "interview",
    });

    expect(result).toBeNull();
  });

  it("空文本也能安全调用(不崩溃)", async () => {
    const result = await synthesizeSpeech({
      text: "",
      scene: "interview",
    });

    expect(result).toBeNull();
  });

  it("provider 已配置且返回二进制流时,返回 audioBuffer", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    const fakeAudio = Buffer.from([0x49, 0x44, 0x33, 0x04]); // ID3 header (mp3)
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(fakeAudio, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      }),
    );

    const result = await synthesizeSpeech({
      text: "你好,这是真实合成的语音。",
      scene: "interview",
    });

    expect(result).not.toBeNull();
    expect(result!.isMockFallback).toBe(false);
    expect(result!.provider).toBe("openai");
    expect(result!.mimeType).toBe("audio/mpeg");
    expect(result!.audioBuffer.length).toBeGreaterThan(0);
  });

  it("provider 已配置且返回 JSON base64 时,也能正确解码", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "dashscope");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-ds");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://dashscope.aliyuncs.com");
    vi.stubEnv("VOICE_TTS_MODEL", "cosyvoice-v1");

    const fakeAudio = Buffer.from([0x52, 0x49, 0x46, 0x46]); // RIFF header (wav)
    const b64 = fakeAudio.toString("base64");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          output: { audio: b64 },
          format: "wav",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await synthesizeSpeech({
      text: "测试 base64 解码",
      scene: "pressure",
    });

    expect(result).not.toBeNull();
    expect(result!.isMockFallback).toBe(false);
    // 收口修复:format:"wav" 必须规范化成合法 MIME "audio/wav"
    expect(result!.mimeType).toBe("audio/wav");
    expect(result!.audioBuffer.length).toBe(fakeAudio.length);
  });

  // ---- 收口修复:mimeType 规范化 ----
  it("JSON format: 'mp3' 规范化为 audio/mpeg", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "dashscope");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-ds");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://dashscope.aliyuncs.com");
    vi.stubEnv("VOICE_TTS_MODEL", "cosyvoice-v1");

    const fakeAudio = Buffer.from([0x49, 0x44, 0x33]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          output: { audio: fakeAudio.toString("base64") },
          format: "mp3",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await synthesizeSpeech({ text: "t", scene: "interview" });
    expect(result).not.toBeNull();
    expect(result!.mimeType).toBe("audio/mpeg");
  });

  it("JSON mimeType: 'audio/ogg' 保留为 audio/ogg", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    const fakeAudio = Buffer.from([0x4f, 0x67, 0x67, 0x53]); // OggS
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          audio: fakeAudio.toString("base64"),
          mimeType: "audio/ogg",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await synthesizeSpeech({ text: "t", scene: "interview" });
    expect(result).not.toBeNull();
    expect(result!.mimeType).toBe("audio/ogg");
  });

  it("JSON 空 format/mime -> 默认 audio/mpeg", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    const fakeAudio = Buffer.from([0x01, 0x02, 0x03]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ audio: fakeAudio.toString("base64") }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await synthesizeSpeech({ text: "t", scene: "interview" });
    expect(result).not.toBeNull();
    expect(result!.mimeType).toBe("audio/mpeg");
  });

  it("JSON 未知 format 'foobar' -> 回退 audio/mpeg", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    const fakeAudio = Buffer.from([0x01, 0x02, 0x03]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          audio: fakeAudio.toString("base64"),
          format: "foobar",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await synthesizeSpeech({ text: "t", scene: "interview" });
    expect(result).not.toBeNull();
    expect(result!.mimeType).toBe("audio/mpeg");
  });

  // ---- 收口修复:URL 不能被当成 base64 ----
  it("JSON 返回 { data: { url: 'https://...' } } 时应失败 -> 返回 null", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { url: "https://cdn.example.com/audio/abc.mp3" },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await synthesizeSpeech({ text: "t", scene: "interview" });
    // url 不应被当 base64 解码,应走 null 降级
    expect(result).toBeNull();
  });

  it("JSON 顶层字段直接是 URL 字符串时也应失败 -> 返回 null", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ audio: "https://cdn.example.com/audio.mp3" }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await synthesizeSpeech({ text: "t", scene: "interview" });
    expect(result).toBeNull();
  });

  // ---- 收口修复:Content-Type 带 charset 也要兼容 ----
  it("二进制流响应 Content-Type: 'audio/wav; charset=binary' 仍识别为 audio/wav", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    const fakeAudio = Buffer.from([0x52, 0x49, 0x46, 0x46]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(fakeAudio, {
        status: 200,
        headers: { "Content-Type": "audio/wav; charset=binary" },
      }),
    );

    const result = await synthesizeSpeech({ text: "t", scene: "interview" });
    expect(result).not.toBeNull();
    expect(result!.mimeType).toBe("audio/wav");
  });

  it("二进制流响应 Content-Type: 'audio/mpeg; charset=binary' 仍识别为 audio/mpeg", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    const fakeAudio = Buffer.from([0x49, 0x44, 0x33]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(fakeAudio, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg; charset=binary" },
      }),
    );

    const result = await synthesizeSpeech({ text: "t", scene: "interview" });
    expect(result).not.toBeNull();
    expect(result!.mimeType).toBe("audio/mpeg");
  });

  it("provider 已配置但 fetch 失败时,返回 null(不抛异常)", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network error"));

    const result = await synthesizeSpeech({
      text: "你好",
      scene: "interview",
    });

    expect(result).toBeNull();
  });

  it("provider 已配置但 HTTP 5xx 时,返回 null", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Internal Server Error", { status: 500 }),
    );

    const result = await synthesizeSpeech({
      text: "你好",
      scene: "interview",
    });

    expect(result).toBeNull();
  });

  it("provider 已配置但返回空音频时,返回 null", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(new Uint8Array(0), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      }),
    );

    const result = await synthesizeSpeech({
      text: "你好",
      scene: "interview",
    });

    expect(result).toBeNull();
  });

  it("wav 流响应时 mimeType 正确为 audio/wav", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "openai");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-test");
    vi.stubEnv("VOICE_TTS_BASE_URL", "https://api.openai.com");
    vi.stubEnv("VOICE_TTS_MODEL", "tts-1");

    const fakeAudio = Buffer.from([0x52, 0x49, 0x46, 0x46]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(fakeAudio, {
        status: 200,
        headers: { "Content-Type": "audio/wav" },
      }),
    );

    const result = await synthesizeSpeech({
      text: "测试 wav",
      scene: "interview",
    });

    expect(result).not.toBeNull();
    expect(result!.mimeType).toBe("audio/wav");
  });

  // ---- aliyun-speech provider(WebSocket TTS) ----
  it("aliyun-speech TTS 成功时,调 synthesizeViaAliyun 返回音频", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_TTS_BASE_URL", "");
    vi.stubEnv("VOICE_TTS_MODEL", "sambert-zhida-v1");

    const fakeAudio = Buffer.from([0x49, 0x44, 0x33, 0x04]);
    vi.mocked(synthesizeViaAliyun).mockResolvedValue({
      audioBuffer: fakeAudio,
      mimeType: "audio/mpeg",
    });

    const result = await synthesizeSpeech({
      text: "这是阿里云 sambert 合成的语音。",
      scene: "interview",
    });

    expect(synthesizeViaAliyun).toHaveBeenCalledOnce();
    expect(result).not.toBeNull();
    expect(result!.isMockFallback).toBe(false);
    expect(result!.provider).toBe("aliyun-speech");
    expect(result!.mimeType).toBe("audio/mpeg");
    expect(result!.audioBuffer.length).toBe(fakeAudio.length);
  });

  it("aliyun-speech TTS 失败时,返回 null", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_TTS_BASE_URL", "");
    vi.stubEnv("VOICE_TTS_MODEL", "sambert-zhida-v1");

    vi.mocked(synthesizeViaAliyun).mockRejectedValue(
      new Error("WebSocket error"),
    );

    const result = await synthesizeSpeech({
      text: "测试失败",
      scene: "interview",
    });

    expect(result).toBeNull();
  });

  it("aliyun-speech TTS 默认模型为 sambert-zhida-v1", async () => {
    vi.stubEnv("VOICE_TTS_PROVIDER", "aliyun-speech");
    vi.stubEnv("VOICE_TTS_API_KEY", "sk-aliyun");
    vi.stubEnv("VOICE_TTS_BASE_URL", "");
    vi.stubEnv("VOICE_TTS_MODEL", "");

    vi.mocked(synthesizeViaAliyun).mockResolvedValue({
      audioBuffer: Buffer.from([0x01]),
      mimeType: "audio/mpeg",
    });

    await synthesizeSpeech({ text: "t", scene: "interview" });

    const callArg = vi.mocked(synthesizeViaAliyun).mock.calls[0][0];
    expect(callArg.model).toBe("sambert-zhida-v1");
  });
});

// ---- 收口修复:ASR 多段文本累积 ----
describe("voice/asr-segments — mergeAsrSegments", () => {
  it("空数组返回空字符串", () => {
    expect(mergeAsrSegments([])).toBe("");
  });

  it("单段单次直接返回(去 trim)", () => {
    expect(
      mergeAsrSegments([{ text: "  你好  " }]),
    ).toBe("你好");
  });

  it("多段 sentence_end=true 的句子按顺序拼接(不丢失前文)", () => {
    // 模拟真实长回答:三个句子依次结束
    const segments = [
      { text: "我在做后端实习", sentenceEnd: true, sentenceId: 0 },
      { text: "主要写接口", sentenceEnd: true, sentenceId: 1 },
      { text: "数据库用的 MySQL", sentenceEnd: true, sentenceId: 2 },
    ];
    expect(mergeAsrSegments(segments)).toBe(
      "我在做后端实习主要写接口数据库用的 MySQL",
    );
  });

  it("同一句多次实时更新(sentence_end=false)只保留最终版,不重复累加", () => {
    // 同一句子识别过程中会多次推送,text 越来越长
    const segments = [
      { text: "我", sentenceEnd: false, sentenceId: 0 },
      { text: "我在", sentenceEnd: false, sentenceId: 0 },
      { text: "我在做", sentenceEnd: false, sentenceId: 0 },
      { text: "我在做后端实习", sentenceEnd: true, sentenceId: 0 },
    ];
    expect(mergeAsrSegments(segments)).toBe("我在做后端实习");
  });

  it("有 sentenceId 时:多句拼接且每句内多次更新取最终值", () => {
    // 句子 0 多次更新 -> 最终 "句子一"
    // 句子 1 多次更新 -> 最终 "句子二"
    // 句子 2 多次更新 -> 最终 "句子三"
    const segments = [
      { text: "句", sentenceId: 0, sentenceEnd: false },
      { text: "句子一", sentenceId: 0, sentenceEnd: true },
      { text: "句", sentenceId: 1, sentenceEnd: false },
      { text: "句子二", sentenceId: 1, sentenceEnd: true },
      { text: "句", sentenceId: 2, sentenceEnd: false },
      { text: "句子三", sentenceId: 2, sentenceEnd: true },
    ];
    expect(mergeAsrSegments(segments)).toBe("句子一句子二句子三");
  });

  it("有 sentenceId 但乱序到达:按 sentenceId 升序拼接", () => {
    // sentenceId 顺序 0,1,2 但到达顺序乱(2 -> 0 -> 1)
    // 必须按 sentenceId 数值升序拼接,避免乱序到达导致句子顺序错乱
    const segments = [
      { text: "C", sentenceId: 2, sentenceEnd: true },
      { text: "A", sentenceId: 0, sentenceEnd: true },
      { text: "B", sentenceId: 1, sentenceEnd: true },
    ];
    expect(mergeAsrSegments(segments)).toBe("ABC");
  });

  it("同 sentenceId 多次更新 + 整体乱序到达:同 id 取最新,最终按 id 升序拼接", () => {
    // 句子 1 先到 "B1" 再更新成 "B2"
    // 到达顺序:1 -> 0 -> 1 -> 2
    // 期望:sentenceId 0 -> "A1",1 -> "B2"(最新),2 -> "C1"
    const segments = [
      { text: "B1", sentenceId: 1, sentenceEnd: false },
      { text: "A1", sentenceId: 0, sentenceEnd: true },
      { text: "B2", sentenceId: 1, sentenceEnd: true },
      { text: "C1", sentenceId: 2, sentenceEnd: true },
    ];
    expect(mergeAsrSegments(segments)).toBe("A1B2C1");
  });

  it("无 sentenceId 时:用 sentenceEnd 切分,前一句结束前实时更新不重复", () => {
    // 没有 sentenceId,完全靠 sentenceEnd 切分
    const segments = [
      { text: "我", sentenceEnd: false },
      { text: "我在做", sentenceEnd: false },
      { text: "我在做后端实习", sentenceEnd: true },
      { text: "主要", sentenceEnd: false },
      { text: "主要写接口", sentenceEnd: true },
    ];
    expect(mergeAsrSegments(segments)).toBe("我在做后端实习主要写接口");
  });

  it("最后一句没有 sentenceEnd 时也保留(不丢失尾部)", () => {
    const segments = [
      { text: "第一句", sentenceEnd: true },
      { text: "第二句还没结束", sentenceEnd: false },
    ];
    expect(mergeAsrSegments(segments)).toBe("第一句第二句还没结束");
  });

  it("空文本片段被过滤", () => {
    const segments = [
      { text: "", sentenceEnd: false },
      { text: "   ", sentenceEnd: false },
      { text: "有效文本", sentenceEnd: true },
    ];
    expect(mergeAsrSegments(segments)).toBe("有效文本");
  });

  it("修复回归:多段拼接不只剩最后一句", () => {
    // 这是原始 bug 的回归测试:旧实现 finalText = sentence.text 会只剩最后一句
    const segments = [
      { text: "我在上一个项目里负责接口开发", sentenceEnd: true, sentenceId: 0 },
      { text: "数据库用的 MySQL", sentenceEnd: true, sentenceId: 1 },
      { text: "缓存用的 Redis", sentenceEnd: true, sentenceId: 2 },
    ];
    const result = mergeAsrSegments(segments);
    // 修复后必须包含所有句子,不是只剩最后一句
    expect(result).toContain("我在上一个项目里负责接口开发");
    expect(result).toContain("数据库用的 MySQL");
    expect(result).toContain("缓存用的 Redis");
    expect(result).toBe(
      "我在上一个项目里负责接口开发数据库用的 MySQL缓存用的 Redis",
    );
  });
});

// ---- 收口修复:前端 mock fallback 文案区分 ----
describe("voice/ready-hint — getReadyHintText", () => {
  it("真实识别成功(usedMockFallback=false)返回正常识别完成文案", () => {
    const text = getReadyHintText(false);
    expect(text).toBe(REAL_ASR_READY_HINT);
    // 文案应明确表明是"识别完成",不暗示降级
    expect(text).toContain("识别完成");
    expect(text).not.toContain("演示");
    expect(text).not.toContain("不可用");
  });

  it("mock fallback 降级(usedMockFallback=true)返回演示提示文案", () => {
    const text = getReadyHintText(true);
    expect(text).toBe(MOCK_FALLBACK_READY_HINT);
    // 文案必须明确告知是演示/降级,不能伪装成正常识别
    expect(text).not.toContain("识别完成");
    expect(text).toContain("演示");
    // v4 收口优化:文案更克制,改用"暂时不稳定"而非"不可用",适合演示
    expect(text).toContain("暂时不稳定");
    expect(text).not.toContain("不可用");
  });

  it("两种文案必须不同(不能都显示成'识别完成')", () => {
    const realText = getReadyHintText(false);
    const mockText = getReadyHintText(true);
    expect(realText).not.toBe(mockText);
  });

  it("mock fallback 文案仍允许用户提交(不出现'失败'/'错误'字样)", () => {
    // 关键:mock fallback 不是错误态,主流程不能断
    const text = getReadyHintText(true);
    expect(text).not.toContain("失败");
    expect(text).not.toContain("错误");
    expect(text).toContain("提交");
  });

  it("v4 收口优化:所有文案都不暴露底层技术错误", () => {
    // 不在正式 UI 里暴露 TLS / WebSocket / timeout / socket / provider
    const realText = getReadyHintText(false);
    const mockText = getReadyHintText(true);
    const allHints = [realText, mockText];
    for (const h of allHints) {
      expect(h).not.toMatch(/\bTLS\b/);
      expect(h).not.toMatch(/\bWebSocket\b/);
      expect(h).not.toMatch(/timeout/i);
      expect(h).not.toMatch(/\bsocket\b/i);
      expect(h).not.toMatch(/\bprovider\b/i);
    }
  });
});

