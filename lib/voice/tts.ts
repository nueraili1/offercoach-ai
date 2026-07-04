/**
 * 语音合成(TTS)服务
 *
 * 真实 provider 可用时调真实服务返回音频 Buffer,失败或未配置时返回 null。
 * 前端必须对 null 做优雅降级(隐藏播放按钮或提示不可用)。
 *
 * 兼容多种 provider 响应格式:
 * - 直接二进制流(audio/mpeg, audio/wav, ...)
 * - JSON 包含 base64: `{ audio: "base64..." }` / `{ data: { audio: "..." } }`
 */

import { synthesizeViaAliyun } from "./aliyun-tts";
import {
  TTS_TIMEOUT_MS,
  getTtsConfig,
  isAliyunTtsProvider,
  isTtsAvailable,
  resolveTtsEndpoint,
} from "./config";
import type { VoiceTtsRequest } from "@/types/voice";

/** TTS 合成结果 */
export interface TtsResult {
  /** 音频 Buffer(可直接写入 Response body) */
  audioBuffer: Buffer;
  mimeType: string;
  provider: string;
  isMockFallback: boolean;
}

/** 默认 mime,大多数 provider 返回 mp3 */
const DEFAULT_MIME = "audio/mpeg";

/**
 * 合成语音
 *
 * @returns TtsResult(含音频 Buffer),或 null 表示不可用/失败
 */
export async function synthesizeSpeech(
  request: VoiceTtsRequest,
): Promise<TtsResult | null> {
  if (!isTtsAvailable() || !request.text.trim()) {
    // TTS 不可用时返回 null,前端降级
    return null;
  }

  const config = getTtsConfig();

  try {
    if (isAliyunTtsProvider()) {
      // 阿里云 aliyun-speech: WebSocket 合成
      const result = await synthesizeViaAliyun({
        apiKey: config.apiKey,
        model: config.model || "sambert-zhida-v1",
        text: request.text,
        format: "mp3",
        sampleRate: 16000,
        timeoutMs: TTS_TIMEOUT_MS,
      });
      return {
        audioBuffer: result.audioBuffer,
        mimeType: result.mimeType,
        provider: config.provider,
        isMockFallback: false,
      };
    }
    // OpenAI 兼容: HTTP POST
    return await callRealTts(config, request);
  } catch (error) {
    // 真实 TTS 失败,不抛异常,返回 null 让 route 走 501 降级
    const reason =
      error instanceof Error ? error.message : "unknown error";
    console.warn(
      `[voice/tts] provider=${config.provider} 失败,降级到 null: ${reason}`,
    );
    return null;
  }
}

/**
 * 调真实 TTS provider。
 *
 * 默认以 JSON 形式 POST:
 * { model, input, voice, response_format }
 * 兼容 OpenAI TTS / DashScope cosyvoice 等常见 HTTP TTS 接口。
 */
async function callRealTts(
  config: ReturnType<typeof getTtsConfig>,
  request: VoiceTtsRequest,
): Promise<TtsResult> {
  const endpoint = resolveTtsEndpoint(config.baseUrl);

  // 请求体:优先 OpenAI 风格(input + voice),也带 text 作为兼容字段
  const body = {
    model: config.model || "tts-1",
    input: request.text,
    text: request.text,
    voice: request.voice || defaultVoice(config.provider),
    response_format: "mp3",
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      const snippet = await safeReadSnippet(response);
      throw new Error(
        `TTS HTTP ${response.status}${snippet ? `: ${snippet}` : ""}`,
      );
    }

    return await parseTtsResponse(response, config.provider);
  } finally {
    clearTimeout(timer);
  }
}

/** 解析 TTS 响应:二进制流优先,JSON base64 兜底 */
async function parseTtsResponse(
  response: Response,
  provider: string,
): Promise<TtsResult> {
  const contentType = response.headers.get("content-type") ?? "";

  // 1. 直接是音频流(最常见)
  if (
    contentType.startsWith("audio/") ||
    contentType.startsWith("application/octet-stream") ||
    contentType.startsWith("binary/")
  ) {
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength === 0) {
      throw new Error("TTS 返回空音频");
    }
    return {
      audioBuffer: Buffer.from(arrayBuffer),
      mimeType: normalizeAudioMime(contentType),
      provider,
      isMockFallback: false,
    };
  }

  // 2. JSON 包含 base64 音频
  if (contentType.includes("application/json")) {
    const json = (await response.json()) as Record<string, unknown>;
    const base64Str = extractBase64FromJson(json);
    if (!base64Str) {
      throw new Error("TTS JSON 响应未包含音频字段");
    }
    // 防御:如果拿到的字符串看起来像 URL,不要当 base64 解码
    if (looksLikeUrl(base64Str)) {
      throw new Error("TTS JSON 响应里的字段疑似 URL,不是 base64 音频");
    }
    const audioBuffer = Buffer.from(base64Str, "base64");
    if (audioBuffer.length === 0) {
      throw new Error("TTS base64 解码为空");
    }
    const mimeInJson = pickString(json, ["mimeType", "mime_type", "format", "content_type"]);
    return {
      audioBuffer,
      mimeType: normalizeAudioMime(mimeInJson),
      provider,
      isMockFallback: false,
    };
  }

  // 3. 兜底:当作二进制流处理
  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    throw new Error("TTS 响应体为空");
  }
  return {
    audioBuffer: Buffer.from(arrayBuffer),
    mimeType: DEFAULT_MIME,
    provider,
    isMockFallback: false,
  };
}

/** 从 JSON 响应里容错提取 base64 音频字符串。
 *  只挑明确表示"音频内容"的字段,避免把 url / voice 等误当 base64。
 */
function extractBase64FromJson(json: Record<string, unknown>): string {
  const direct = pickString(json, [
    "audio",
    "audio_base64",
    "audioBase64",
    "audioData",
  ]);
  if (direct) return direct;

  // data.xxx
  if (json.data && typeof json.data === "object") {
    const fromData = pickString(json.data as Record<string, unknown>, [
      "audio",
      "audio_base64",
      "audioBase64",
      "audioData",
    ]);
    if (fromData) return fromData;
  }

  // output.xxx (DashScope 风格)
  if (json.output && typeof json.output === "object") {
    const fromOutput = pickString(json.output as Record<string, unknown>, [
      "audio",
      "audio_base64",
      "audioBase64",
      "audioData",
    ]);
    if (fromOutput) return fromOutput;
  }

  return "";
}

/** 判断字符串是否像 URL(防止把 URL 当 base64 解码) */
function looksLikeUrl(value: string): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return lower.startsWith("http://") || lower.startsWith("https://");
}

/**
 * 把音频 mime / format 字段统一规范成合法 MIME。
 *  - wav / audio/wav -> audio/wav
 *  - mp3 / mpeg / audio/mpeg / audio/mp3 -> audio/mpeg
 *  - ogg / audio/ogg -> audio/ogg
 *  - 空值 -> audio/mpeg(默认)
 *  - 其他未知值:本身是 audio/* 形式就透传,否则回退 audio/mpeg
 *  兼容带 charset 的场景:例如 "audio/mpeg; charset=binary"
 */
function normalizeAudioMime(value?: string): string {
  if (!value || !value.trim()) return DEFAULT_MIME;
  const lower = value.toLowerCase();

  // 先取 ";" 前面部分(剥掉 charset 等参数)
  const main = lower.split(";")[0]?.trim() ?? "";

  if (main.includes("wav")) return "audio/wav";
  if (main.includes("mp3") || main.includes("mpeg")) return "audio/mpeg";
  if (main.includes("ogg")) return "audio/ogg";

  // 短格式:wav / mp3 / mpeg / ogg
  if (main === "wav") return "audio/wav";
  if (main === "mp3" || main === "mpeg") return "audio/mpeg";
  if (main === "ogg") return "audio/ogg";

  // 其他 audio/* 透传
  if (main.startsWith("audio/")) return main;

  // 其他未知值回退默认
  return DEFAULT_MIME;
}

/** provider 默认音色(用中文名时取一个常见音色) */
function defaultVoice(provider: string): string {
  const lower = provider.toLowerCase();
  if (lower.includes("dashscope") || lower.includes("cosyvoice")) {
    return "longxiaochun";
  }
  if (lower.includes("azure")) {
    return "zh-CN-XiaoxiaoNeural";
  }
  return "alloy";
}

/** 从对象的多个候选字段里挑第一个非空字符串 */
function pickString(
  obj: Record<string, unknown>,
  keys: string[],
): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) {
      return v.trim();
    }
  }
  return "";
}

/** 安全读取错误响应片段 */
async function safeReadSnippet(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.slice(0, 200);
  } catch {
    return "";
  }
}
