/**
 * 语音识别"继续补录"文本追加工具
 *
 * 用户在 ready 态点"继续补录"后,新一段识别结果要 append 到现有 textarea 末尾,
 * 而不是 replace。拼接时根据前后字符智能补分隔(中文逗号 / 空格),让结果自然。
 *
 * 抽成纯函数便于单元测试(避免依赖 React state)。
 */

/** 中文标点(用于判断 existing 末尾是否已是分隔) */
const CJK_PUNCTUATION = /[，。！？、；：…]/;
/** 中文标点或英文标点 */
const ANY_PUNCTUATION = /[，。！？、；：….,;:!?]/;
/** 中文字符(Unicode 范围) */
const CJK_CHAR = /[\u4e00-\u9fff]/;
/** 英文字母或数字 */
const ALNUM = /[A-Za-z0-9]/;

/**
 * 把 newText 追加到 existing 末尾,根据前后字符智能补分隔。
 *
 * 规则:
 *  1. existing 为空(或全空白) -> 直接返回 trim(newText)
 *  2. newText 为空(或全空白) -> 直接返回 existing(不变)
 *  3. existing 末尾已是分隔(标点/空格/换行) -> 直接拼接
 *  4. newText 开头是标点 -> 直接拼接(不重复加分隔)
 *  5. existing 末尾 + newText 开头都是英文/数字 -> 补空格(英文场景)
 *  6. 其他(含中文) -> 补中文逗号"，"(中文场景更自然)
 *
 * @param existing textarea 当前内容
 * @param newText 新一段识别结果
 * @returns 拼接后的完整文本
 */
export function appendTranscript(existing: string, newText: string): string {
  const trimmedNew = newText.replace(/^\s+/, "");

  // existing 为空或全空白 -> 直接返回 trim(newText)
  if (!existing || !existing.trim()) return trimmedNew.trim();
  // newText 为空或全空白 -> 返回 existing(不变)
  if (!trimmedNew) return existing;

  const lastChar = existing.charAt(existing.length - 1);
  const firstChar = trimmedNew.charAt(0);

  // existing 末尾已是分隔(空格/换行/制表符 或 中/英标点) -> 直接拼接,保留 existing 原样
  if (/\s/.test(lastChar) || CJK_PUNCTUATION.test(lastChar) || ANY_PUNCTUATION.test(lastChar)) {
    return existing + trimmedNew;
  }

  // newText 开头是标点 -> 直接拼接(避免重复加分隔)
  if (ANY_PUNCTUATION.test(firstChar)) {
    return existing + trimmedNew;
  }

  // existing 末尾 + newText 开头都是英文/数字 -> 补空格(英文场景更自然)
  if (ALNUM.test(lastChar) && ALNUM.test(firstChar)) {
    return `${existing} ${trimmedNew}`;
  }

  // 其他(含中文场景) -> 补中文逗号
  return `${existing}，${trimmedNew}`;
}
