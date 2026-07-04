/** 语音识别(ASR)响应 */
export interface VoiceAsrResponse {
  /** 识别出的文字 */
  text: string;
  /** 音频时长(ms) */
  durationMs: number;
  /** 使用的 provider,如 "mock" / "dashscope" */
  provider: string;
  /** 是否为 mock 兜底 */
  isMockFallback?: boolean;
  // ---- v3 稳定性增强:可选调试元信息(前端可忽略,日志/诊断用) ----
  /** 识别模式,默认 mixed */
  recognitionMode?: "mixed";
  /** 实际尝试次数(含重试),1 表示首次成功 */
  attemptCount?: number;
  /** 是否使用了重试 */
  usedRetry?: boolean;
  /** 最终失败原因(provider 失败时填,便于联调) */
  failureReason?: string;
  /** 错误分类(retryable-network / timeout / auth / provider / unknown) */
  errorCategory?: string;
}

/** 语音合成(TTS)请求 */
export interface VoiceTtsRequest {
  /** 要合成的文字 */
  text: string;
  /** 场景:interview / pressure */
  scene?: "interview" | "pressure";
  /** 音色,可选 */
  voice?: string;
}

/** 语音合成(TTS)响应元信息 */
export interface VoiceTtsResponseMeta {
  provider: string;
  mimeType: string;
  durationMs?: number;
  isMockFallback?: boolean;
}

/** ASR 场景 */
export type VoiceScene = "interview" | "pressure";

/**
 * ASR 识别模式
 *  - mixed:中英混合(默认),中文为主,技术名词保留英文原词
 *  兼容老接口的 lang 字段:lang=zh-CN 等价于 mixed(中文为主,允许英文术语)
 */
export type VoiceRecognitionMode = "mixed";