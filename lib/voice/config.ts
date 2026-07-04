/**
 * 语音能力配置
 *
 * 读取环境变量,判断 ASR / TTS 是否可用。
 * 真实 provider 接入后,只配置环境变量即可生效。
 */

/** ASR provider 配置 */
export interface AsrProviderConfig {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** TTS provider 配置 */
export interface TtsProviderConfig {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** ASR 请求超时(ms) — OpenAI 兼容 HTTP 分支用,保留兼容 */
export const ASR_TIMEOUT_MS = 20_000;
/** TTS 请求超时(ms) */
export const TTS_TIMEOUT_MS = 15_000;

// ---- 阿里云 aliyun-speech ASR 阶段化超时(v3 稳定性增强) ----
/** 建连阶段超时:限制 TLS / WebSocket 握手 */
export const ASR_CONNECT_TIMEOUT_MS = 5_000;
/** 识别阶段超时:从 task-started 到 task-finished */
export const ASR_RECOGNITION_TIMEOUT_MS = 20_000;
/** 总兜底超时:防死锁(>= connect + recognition,留余量给 ffmpeg 转码) */
export const ASR_TOTAL_TIMEOUT_MS = 30_000;
/** 最大重试次数(含首次,共 3 次尝试) */
export const ASR_RETRY_COUNT = 3;
/** 重试退避基准(ms),线性退避:600ms / 1200ms */
export const ASR_RETRY_BACKOFF_MS = 600;

/** aliyun-speech provider 标识(WebSocket 方案,URL 固定,不需要 baseUrl) */
const ALIYUN_SPEECH = "aliyun-speech";

/** 规范化 provider 名称(小写 + trim) */
function providerName(value?: string): string {
  return (value || "").trim().toLowerCase();
}

/** 判断 ASR provider 是否为 aliyun-speech */
export function isAliyunAsrProvider(): boolean {
  return providerName(process.env.VOICE_ASR_PROVIDER) === ALIYUN_SPEECH;
}

/** 判断 TTS provider 是否为 aliyun-speech */
export function isAliyunTtsProvider(): boolean {
  return providerName(process.env.VOICE_TTS_PROVIDER) === ALIYUN_SPEECH;
}

/** 判断 ASR 是否可用。
 *  - aliyun-speech: 只需要 provider + apiKey(WebSocket URL 固定)
 *  - 其他 provider: 需要 provider + baseUrl + apiKey
 */
export function isAsrAvailable(): boolean {
  const provider = providerName(process.env.VOICE_ASR_PROVIDER);
  const apiKey = process.env.VOICE_ASR_API_KEY;
  if (!provider || !apiKey) return false;
  if (provider === ALIYUN_SPEECH) return true;
  return Boolean(process.env.VOICE_ASR_BASE_URL);
}

/** 获取 ASR 配置(空值兜底为空串,provider 兜底为 mock) */
export function getAsrConfig(): AsrProviderConfig {
  return {
    provider: process.env.VOICE_ASR_PROVIDER || "mock",
    baseUrl: process.env.VOICE_ASR_BASE_URL || "",
    apiKey: process.env.VOICE_ASR_API_KEY || "",
    model: process.env.VOICE_ASR_MODEL || "",
  };
}

/** 判断 TTS 是否可用。
 *  - aliyun-speech: 只需要 provider + apiKey(WebSocket URL 固定)
 *  - 其他 provider: 需要 provider + baseUrl + apiKey
 */
export function isTtsAvailable(): boolean {
  const provider = providerName(process.env.VOICE_TTS_PROVIDER);
  const apiKey = process.env.VOICE_TTS_API_KEY;
  if (!provider || !apiKey) return false;
  if (provider === ALIYUN_SPEECH) return true;
  return Boolean(process.env.VOICE_TTS_BASE_URL);
}

/** 获取 TTS 配置(空值兜底为空串,provider 兜底为 mock) */
export function getTtsConfig(): TtsProviderConfig {
  return {
    provider: process.env.VOICE_TTS_PROVIDER || "mock",
    baseUrl: process.env.VOICE_TTS_BASE_URL || "",
    apiKey: process.env.VOICE_TTS_API_KEY || "",
    model: process.env.VOICE_TTS_MODEL || "",
  };
}

/**
 * 从 baseUrl 拼接完整 ASR 端点。
 *
 * 规则(避免双 `/v1`):
 * 1. 空串 -> 空串
 * 2. 去掉尾部多余 `/`
 * 3. 已经是完整 ASR endpoint(以 `/asr`、`/recognize`、`/recognise`、
 *    `/transcription`、`/transcriptions`、`/transcribe` 结尾) -> 原样返回
 * 4. 以 `/v1` 结尾 -> 拼 `${baseUrl}/audio/transcriptions`
 * 5. 其他 -> 拼 `${baseUrl}/v1/audio/transcriptions`(OpenAI 兼容风格)
 */
export function resolveAsrEndpoint(baseUrl: string): string {
  if (!baseUrl) return "";
  const trimmed = baseUrl.replace(/\/+$/, "");
  // 已经是完整 ASR endpoint
  if (/\/(asr|recogni[sz]e|transcriptions?|transcribe)$/i.test(trimmed)) {
    return trimmed;
  }
  // 以 /v1 结尾:不要再补 /v1,直接补 /audio/transcriptions
  if (/\/v1$/i.test(trimmed)) {
    return `${trimmed}/audio/transcriptions`;
  }
  // 其他:补完整 /v1/audio/transcriptions
  return `${trimmed}/v1/audio/transcriptions`;
}

/**
 * 从 baseUrl 拼接完整 TTS 端点。
 *
 * 规则(避免双 `/v1`):
 * 1. 空串 -> 空串
 * 2. 去掉尾部多余 `/`
 * 3. 已经是完整 TTS endpoint(以 `/tts`、`/speech`、`/synthesize`、
 *    `/synthesise` 结尾) -> 原样返回
 * 4. 以 `/v1` 结尾 -> 拼 `${baseUrl}/audio/speech`
 * 5. 其他 -> 拼 `${baseUrl}/v1/audio/speech`(OpenAI 兼容风格)
 */
export function resolveTtsEndpoint(baseUrl: string): string {
  if (!baseUrl) return "";
  const trimmed = baseUrl.replace(/\/+$/, "");
  // 已经是完整 TTS endpoint
  if (/\/(tts|speech|synthe[sz]i[sz]e)$/i.test(trimmed)) {
    return trimmed;
  }
  // 以 /v1 结尾:不要再补 /v1,直接补 /audio/speech
  if (/\/v1$/i.test(trimmed)) {
    return `${trimmed}/audio/speech`;
  }
  // 其他:补完整 /v1/audio/speech
  return `${trimmed}/v1/audio/speech`;
}
