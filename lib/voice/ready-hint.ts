/**
 * 语音识别完成后的 ready / error 态提示文案。
 *
 * 必须区分:
 *  - 真实识别成功(isMockFallback=false): 正常"识别完成"文案
 *  - mock fallback 降级(isMockFallback=true): 明确告知用户当前为演示文本
 *
 * 原则:
 *  - 不在正式 UI 里暴露底层报错(TLS / WebSocket / timeout / socket / provider)
 *  - 失败时给用户"下一步怎么继续"的恢复路径,而不是吓人的故障单
 *  - 演示场景下 mock fallback 要更像"优雅降级",而不是"系统坏了"
 *
 * 抽成纯函数便于单元测试,避免组件内联三元表达式导致 UI 行为不可验证。
 */

/** 真实识别成功时的提示文案 */
export const REAL_ASR_READY_HINT =
  "识别完成，可在上方修改后提交";

/** mock fallback 降级时的提示文案(克制、稳定,适合演示) */
export const MOCK_FALLBACK_READY_HINT =
  "当前语音识别暂时不稳定，已为你填入演示文本，可修改后继续提交";

/** 识别失败时给用户的恢复提示(不暴露底层技术错误) */
export const ASR_ERROR_HINT =
  "识别失败了，你可以再试一次，或直接修改上方文字后继续提交";

/** 当前网络波动时的恢复提示 */
export const ASR_NETWORK_UNSTABLE_HINT =
  "当前网络有些波动，建议重新识别一次，或重新录音";

/** 处理中文案 */
export const PROCESSING_HINT = "正在识别这段回答…";

/** 录音中文案 */
export const RECORDING_HINT = "录音中…随时可暂停整理思路";

/** 暂停中文案 */
export const PAUSED_HINT = "已暂停，你可以整理一下思路";

/** idle 提示 */
export const IDLE_HINT = "支持中英混合技术名词识别";

/**
 * 根据 isMockFallback 返回对应的 ready 态提示文案。
 *
 * @param usedMockFallback 是否走了 mock 降级
 * @returns 提示文案(真实识别 / 演示降级)
 */
export function getReadyHintText(usedMockFallback: boolean): string {
  return usedMockFallback ? MOCK_FALLBACK_READY_HINT : REAL_ASR_READY_HINT;
}
