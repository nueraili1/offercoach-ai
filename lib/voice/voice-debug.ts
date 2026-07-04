/**
 * 语音轻量诊断面板 / 调试开关(v1)
 *
 * 目标:在开发 / 联调 / 验收期间提供"默认静默、显式开启"的语音诊断能力。
 * 不影响正式用户体验,不引入新依赖,不与具体组件耦合。
 *
 * 开启方式(优先级从高到低):
 *  1. URL query `?voiceDebug=1` 强制开启
 *  2. URL query `?voiceDebug=0` 强制关闭
 *  3. localStorage flag `offercoach:voice-debug=1` 开启
 *  4. 默认关闭
 */

/** ASR 诊断信息(从 VoiceAnswerBox 上报到父页面) */
export interface VoiceAsrDebugInfo {
  /** 当前状态 */
  state: "idle" | "recording" | "paused" | "processing" | "ready" | "error";
  /** 结果来源:真实识别 / mock 降级 / 无 */
  resultSource?: "real" | "mock" | "none";
  /** 识别模式,默认 mixed */
  recognitionMode?: string;
  /** 实际尝试次数(含重试),1 表示首次成功 */
  attemptCount?: number;
  /** 是否使用了重试 */
  usedRetry?: boolean;
  /** 失败阶段:录音失败 / 识别失败 / 未知 */
  failurePhase?: "recording" | "transcription" | "unknown";
  /** 错误分类:retryable-network / timeout / auth / provider / unknown / none */
  errorCategory?: string;
  /** 失败原因(已截断,不暴露敏感信息) */
  failureReason?: string;
  /** 本次 ASR 请求耗时(ms) */
  durationMs?: number;
  /** 当前 textarea 输入长度(便于看有没有回填成功) */
  inputLength?: number;
  /** 最近一次更新时间(ISO) */
  updatedAt?: string;
}

/** TTS 诊断信息(从 VoicePlayButton 上报到父页面) */
export interface VoiceTtsDebugInfo {
  /** 当前播放状态 */
  playState: "idle" | "loading" | "playing" | "error" | "hidden";
  /** 最近一次动作 */
  lastAction?:
    | "replay"
    | "fetch"
    | "abort"
    | "hidden-by-501"
    | "error"
    | "success"
    | "empty-audio"
    | "reset";
  /** 最近一次结果 */
  result?: "success" | "aborted" | "hidden" | "empty-audio" | "failed" | "none";
  /** 当前 text 长度 */
  textLength?: number;
  /** 场景 */
  scene?: "interview" | "pressure";
  /** 最近一次更新时间(ISO) */
  updatedAt?: string;
}

const DEBUG_QUERY_KEY = "voiceDebug";
const DEBUG_STORAGE_KEY = "offercoach:voice-debug";

/**
 * 判断是否启用语音调试面板。
 *
 * 优先级:
 *  1. query `voiceDebug=1` -> true
 *  2. query `voiceDebug=0` -> false
 *  3. localStorage `offercoach:voice-debug=1` -> true
 *  4. 默认 false
 *
 * 任何异常(如 localStorage 不可用)都静默降级为 false,不影响页面正常使用。
 *
 * @param searchParams 可选,传入当前页面的 URLSearchParams;不传则只读 localStorage
 */
export function isVoiceDebugEnabled(searchParams?: URLSearchParams | null): boolean {
  // 1. 优先读 query
  if (searchParams) {
    try {
      const query = searchParams.get(DEBUG_QUERY_KEY);
      if (query === "1") return true;
      if (query === "0") return false;
    } catch {
      // searchParams 异常,继续走 localStorage
    }
  }

  // 2. 再读 localStorage
  try {
    const storage =
      typeof globalThis !== "undefined"
        ? (globalThis as unknown as { localStorage?: Storage }).localStorage
        : undefined;
    if (!storage) return false;
    return storage.getItem(DEBUG_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * 截断调试文本,避免超长技术错误铺满 UI。
 *
 * @param text 原始文本
 * @param maxLen 最大长度,默认 120
 * @returns 截断后的文本(超长会带 "…")
 */
export function clipDebugText(text: string | undefined | null, maxLen = 120): string {
  if (!text) return "";
  const str = String(text);
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen) + "…";
}

/**
 * 把 ISO 时间戳格式化为 HH:MM:SS(便于人眼快速看刷新时间)。
 * 解析失败时返回原值。
 */
export function formatDebugTime(iso: string | undefined): string {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  } catch {
    return iso;
  }
}

/**
 * 给 ASR 诊断信息打标签(用于面板展示的简短中文标签)。
 */
export function asrResultSourceLabel(source: VoiceAsrDebugInfo["resultSource"]): string {
  switch (source) {
    case "real":
      return "真实识别";
    case "mock":
      return "mock 降级";
    case "none":
      return "无";
    default:
      return "-";
  }
}

/**
 * 给 TTS 最近一次结果打中文标签。
 */
export function ttsResultLabel(result: VoiceTtsDebugInfo["result"]): string {
  switch (result) {
    case "success":
      return "成功";
    case "aborted":
      return "已取消";
    case "hidden":
      return "已隐藏(501)";
    case "empty-audio":
      return "空音频";
    case "failed":
      return "失败";
    case "none":
      return "无";
    default:
      return "-";
  }
}
