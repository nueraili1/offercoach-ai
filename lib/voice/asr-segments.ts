/**
 * ASR 多段识别结果累积器
 *
 * Paraformer-realtime 协议下,WebSocket 会持续推送 `result-generated` 事件:
 *  - 同一个句子在识别过程中会多次推送(sentence.text 实时更新,文本越来越长)
 *  - sentence_end=true 表示该句已结束,下一段属于新句子
 *  - sentence_id 可用于唯一标识句子(协议若提供)
 *
 * 直接 `finalText = sentence.text` 会覆盖前面的句子,导致长回答只剩最后一句。
 * 本模块按 sentence_id / sentence_end 正确累积,返回完整文本。
 *
 * 抽成纯函数便于单元测试(避免依赖 WebSocket)。
 */

export interface AsrSegment {
  /** 当前句子的累积文本(同句会多次更新,越来越长) */
  text: string;
  /** 句子 ID(协议若提供则用于精确去重,同 id 取最新) */
  sentenceId?: number;
  /** 是否句子已结束(结束后的下一段属于新句子) */
  sentenceEnd?: boolean;
}

/**
 * 把多段 ASR result-generated 事件合并成完整文本。
 *
 * 策略:
 *  1. 优先按 sentenceId 索引(同 id 取最新,避免同句多次更新被重复累加)
 *  2. 没有 sentenceId 时按 sentenceEnd 切分句子
 *  3. 空文本过滤
 *  4. 最终直接拼接(中文场景不需要空格分隔)
 */
export function mergeAsrSegments(segments: AsrSegment[]): string {
  if (segments.length === 0) return "";

  // 优先策略:有 sentenceId 时按 id 索引
  //  - 同 id 取最新(同一句识别过程中会多次推送,只保留最终版)
  //  - 最终按 sentenceId 数值升序拼接,避免 WebSocket 乱序到达导致句子顺序错乱
  const hasSentenceId = segments.some((s) => s.sentenceId !== undefined);
  if (hasSentenceId) {
    const map = new Map<number, string>();
    for (const seg of segments) {
      if (!seg.text || !seg.text.trim()) continue;
      const id = seg.sentenceId ?? -1;
      map.set(id, seg.text.trim());
    }
    // 按 sentenceId 升序排序后再拼接
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, text]) => text)
      .join("");
  }

  // 退化策略:按 sentenceEnd 切分
  // 同一句子在识别过程中会多次推送(text 越来越长),
  // 直到 sentenceEnd=true 表示该句最终文本。
  const finalized: string[] = [];
  let currentText = "";

  for (const seg of segments) {
    if (!seg.text || !seg.text.trim()) continue;
    const text = seg.text.trim();
    if (seg.sentenceEnd) {
      // 句子结束:把最终文本加入,清空 current
      finalized.push(text);
      currentText = "";
    } else {
      // 实时更新:只记录最新(不加入 finalized,等 sentenceEnd)
      currentText = text;
    }
  }

  // 收尾:如果最后一段没有 sentenceEnd,也把 currentText 加上
  if (currentText) {
    finalized.push(currentText);
  }

  return finalized.join("");
}
