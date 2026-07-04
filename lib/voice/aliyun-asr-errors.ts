/**
 * 阿里云 ASR 错误分类(v3 稳定性增强)
 *
 * 把 WebSocket / 网络 / 鉴权 / provider 错误统一分类,
 * 让上层 retry loop 只对"可重试型瞬时错误"重试,
 * 避免对鉴权错误、参数错误做无意义重试。
 *
 * 抽成纯函数便于单元测试(不依赖 WebSocket)。
 */

export type AliyunAsrErrorCategory =
  | "retryable-network"
  | "timeout"
  | "auth"
  | "provider"
  | "unknown";

export interface ClassifiedAsrError {
  category: AliyunAsrErrorCategory;
  /** 是否应该重试(retryable-network / timeout 为 true,其他为 false) */
  retryable: boolean;
}

/**
 * 把阿里云 ASR 错误归类。
 *
 * 分类规则(按检查优先级):
 *  1. timeout:错误信息含 "超时" / "timeout" -> 可重试
 *  2. auth:含 "401" / "InvalidApiKey" / "ApiKey" / "Unauthorized" / "鉴权" -> 不可重试
 *  3. provider:含 "InvalidParameter" / "UnsupportedOperation" / "ModelNotFound" / "NotFound" -> 不可重试
 *  4. retryable-network:含 TLS / ECONNRESET / ETIMEDOUT / EHOSTUNREACH / socket hang up /
 *     socket disconnected / connect failed / network -> 可重试
 *  5. 其他 -> unknown(保守,不重试)
 *
 * @param error 原始错误(可以是 ws error / Error / string)
 */
export function classifyAliyunAsrError(error: unknown): ClassifiedAsrError {
  const msg = extractMessage(error).toLowerCase();

  // 1. timeout(优先检查,避免被网络类规则吞掉)
  if (
    msg.includes("超时") ||
    msg.includes("timeout") ||
    msg.includes("timed out")
  ) {
    return { category: "timeout", retryable: true };
  }

  // 2. auth(鉴权类,不可重试)
  if (
    msg.includes("401") ||
    msg.includes("403") ||
    msg.includes("invalidapikey") ||
    msg.includes("apikey") && msg.includes("invalid") ||
    msg.includes("unauthorized") ||
    msg.includes("鉴权")
  ) {
    return { category: "auth", retryable: false };
  }

  // 3. provider(参数/模型错误,不可重试)
  if (
    msg.includes("invalidparameter") ||
    msg.includes("unsupportedoperation") ||
    msg.includes("modelnotfound") ||
    msg.includes("notfound") ||
    msg.includes("invalid model")
  ) {
    return { category: "provider", retryable: false };
  }

  // 4. retryable-network(瞬时网络错误,可重试)
  if (
    msg.includes("tls") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("ehostunreach") ||
    msg.includes("enetunreach") ||
    msg.includes("econnrefused") ||
    msg.includes("socket hang up") ||
    msg.includes("socket disconnected") ||
    msg.includes("disconnected before") ||
    msg.includes("network socket") ||
    msg.includes("connect failed") ||
    msg.includes("network error") ||
    msg.includes("eai_again")
  ) {
    return { category: "retryable-network", retryable: true };
  }

  // 5. unknown(保守,不重试)
  return { category: "unknown", retryable: false };
}

/** 是否为可重试错误(retryable-network 或 timeout) */
export function isRetryableError(error: unknown): boolean {
  return classifyAliyunAsrError(error).retryable;
}

/** 从 unknown error 提取 message(支持 Error / string / 其他) */
function extractMessage(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const msg = (error as { message: unknown }).message;
    if (typeof msg === "string") return msg;
  }
  return String(error);
}
