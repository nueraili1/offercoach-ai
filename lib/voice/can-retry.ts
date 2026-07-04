/**
 * 语音识别"重新识别一次"按钮的可重试纯逻辑。
 *
 * 抽成纯函数,便于单元测试,避免组件内联三元表达式导致 UI 行为不可验证。
 *
 * 决策依据:
 *  - 必须存在 lastRecordedBlob(即用户确实录过音,且 blob 仍保留)
 *  - 当前状态必须是 error(只有识别失败时才需要"重新识别一次")
 *  - 失败必须发生在识别阶段,而不是录音阶段(录音阶段失败没有 blob 可重试)
 */

/** 失败发生阶段 */
export type FailurePhase = "recording" | "transcription" | "unknown";

/** "重新识别一次"按钮的可见性判断参数 */
export interface RetryTranscriptionVisibilityParams {
  /** 当前语音状态 */
  voiceState: "idle" | "recording" | "paused" | "processing" | "ready" | "error";
  /** 是否存在最近一次录音的 blob */
  hasLastRecordedBlob: boolean;
  /** 失败发生阶段(recording / transcription / unknown) */
  failurePhase: FailurePhase;
}

/**
 * 判断是否应该显示"重新识别一次"按钮。
 *
 * 规则:
 *  - 只有 error 态才显示(其他状态显示无意义)
 *  - 必须有 lastRecordedBlob(没有 blob 无法重发)
 *  - 失败必须发生在识别阶段(录音失败没有 blob 可重试,且方向不对)
 *
 * @returns true 表示应该显示"重新识别一次"按钮
 */
export function shouldShowRetryTranscription(
  params: RetryTranscriptionVisibilityParams,
): boolean {
  if (params.voiceState !== "error") return false;
  if (!params.hasLastRecordedBlob) return false;
  // 录音阶段失败(如 mic 权限拒绝、MediaRecorder 启动失败)没有 blob 可重试
  // 只有 transcription 阶段失败(网络/TLS/超时/空响应)才能"重新识别一次"
  return params.failurePhase === "transcription";
}

/**
 * 根据失败阶段和是否有 blob,推断用户应该看到的恢复提示文案。
 *
 * 用于 error 态的产品化文案:
 *  - 有 blob 且识别失败 -> "网络波动,建议重新识别一次"
 *  - 录音阶段失败 -> "录音启动失败,可直接文字作答"
 *  - 未知/无 blob -> 通用"识别失败,可再试一次或直接文字作答"
 */
export function getErrorHintForPhase(params: {
  failurePhase: FailurePhase;
  hasLastRecordedBlob: boolean;
}): string {
  if (params.failurePhase === "recording") {
    return "录音启动失败，可直接使用文字作答";
  }
  if (params.failurePhase === "transcription" && params.hasLastRecordedBlob) {
    // 识别阶段失败 + 有 blob:建议重新识别一次
    return "当前网络有些波动，建议重新识别一次，或重新录音";
  }
  // 通用兜底
  return "识别失败了，你可以再试一次，或直接修改上方文字后继续提交";
}
