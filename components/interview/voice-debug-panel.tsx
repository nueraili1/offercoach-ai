"use client";

/**
 * 语音轻量诊断面板(仅调试用,默认不渲染)。
 *
 * 父页面通过 isVoiceDebugEnabled() 控制 debug 开关;
 * 开关关闭时本组件 return null,页面视觉零变化。
 *
 * 展示 ASR + TTS 两小节,每行 key-value,简洁信息块。
 * 所有敏感信息(apiKey / baseUrl / 完整堆栈)不会在这里展示:
 *  - failureReason 在数据源端已经过 clipDebugText 截断
 *  - 不接收任何 provider 配置字段
 */

import {
  asrResultSourceLabel,
  clipDebugText,
  formatDebugTime,
  ttsResultLabel,
  type VoiceAsrDebugInfo,
  type VoiceTtsDebugInfo,
} from "@/lib/voice/voice-debug";

export interface VoiceDebugPanelProps {
  /** 调试开关;false 时直接 return null */
  enabled: boolean;
  /** ASR 诊断信息;无数据时显示"暂无" */
  asrDebug?: VoiceAsrDebugInfo | null;
  /** TTS 诊断信息;无数据时显示"暂无" */
  ttsDebug?: VoiceTtsDebugInfo | null;
  /** 可选标题,默认"语音调试信息" */
  title?: string;
}

function AsrRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="voice-debug-row">
      <span className="voice-debug-key">{label}</span>
      <span className="voice-debug-val">{value}</span>
    </div>
  );
}

function TtsRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="voice-debug-row">
      <span className="voice-debug-key">{label}</span>
      <span className="voice-debug-val">{value}</span>
    </div>
  );
}

export function VoiceDebugPanel({
  enabled,
  asrDebug,
  ttsDebug,
  title = "语音调试信息",
}: VoiceDebugPanelProps) {
  // 默认静默:开关关闭时不渲染任何东西
  if (!enabled) return null;

  const asr = asrDebug;
  const tts = ttsDebug;

  return (
    <section className="section-card voice-debug-panel" aria-label="语音调试信息">
      <div className="surface-title-row" style={{ marginBottom: 10 }}>
        <h3 className="section-title" style={{ fontSize: 15 }}>{title}</h3>
        <span className="tag voice-debug-tag">DEV</span>
      </div>

      <div className="voice-debug-grid">
        <div className="voice-debug-section">
          <div className="voice-debug-section-title">ASR</div>
          {!asr ? (
            <p className="muted voice-debug-empty">暂无</p>
          ) : (
            <>
              <AsrRow label="状态" value={asr.state ?? "-"} />
              <AsrRow label="结果来源" value={asrResultSourceLabel(asr.resultSource)} />
              <AsrRow label="识别模式" value={asr.recognitionMode ?? "-"} />
              <AsrRow
                label="重试"
                value={
                  asr.usedRetry === undefined
                    ? "-"
                    : asr.usedRetry
                      ? `是(${asr.attemptCount ?? 1} 次)`
                      : "否"
                }
              />
              <AsrRow label="失败阶段" value={asr.failurePhase ?? "-"} />
              <AsrRow label="失败分类" value={asr.errorCategory ?? "-"} />
              <AsrRow
                label="失败原因"
                value={clipDebugText(asr.failureReason, 120) || "-"}
              />
              <AsrRow
                label="耗时"
                value={asr.durationMs !== undefined ? `${asr.durationMs}ms` : "-"}
              />
              <AsrRow label="输入长度" value={String(asr.inputLength ?? 0)} />
              <AsrRow label="更新时间" value={formatDebugTime(asr.updatedAt)} />
            </>
          )}
        </div>

        <div className="voice-debug-section">
          <div className="voice-debug-section-title">TTS</div>
          {!tts ? (
            <p className="muted voice-debug-empty">暂无</p>
          ) : (
            <>
              <TtsRow label="播放状态" value={tts.playState ?? "-"} />
              <TtsRow label="最近动作" value={tts.lastAction ?? "-"} />
              <TtsRow label="结果" value={ttsResultLabel(tts.result)} />
              <TtsRow label="文本长度" value={String(tts.textLength ?? 0)} />
              <TtsRow label="场景" value={tts.scene ?? "-"} />
              <TtsRow label="更新时间" value={formatDebugTime(tts.updatedAt)} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
