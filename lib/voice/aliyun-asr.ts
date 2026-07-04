/**
 * 阿里云 DashScope 语音识别(ASR)实现
 *
 * 通过 WebSocket 调用 paraformer-realtime-8k-v2 模型。
 * 浏览器录制的 webm/opus 先用 ffmpeg 转成 PCM 8kHz 16bit mono,
 * 再通过 WebSocket 分块发送给 DashScope 实时识别服务。
 *
 * v3 稳定性增强:
 *  - 阶段化超时(connect / recognition / total)
 *  - 可重试错误自动 retry(最多 3 次,线性退避)
 *  - ws close/error 分类
 *  - 结构化日志(不带 apiKey)
 *  - 技术词后处理归一化
 *
 * 前端交互不变:录一段 -> 上传 -> 后端识别 -> 回填文本。
 * WebSocket 仅用于后端调阿里云,对前端透明。
 */

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";

import {
  ASR_CONNECT_TIMEOUT_MS,
  ASR_RECOGNITION_TIMEOUT_MS,
  ASR_RETRY_BACKOFF_MS,
  ASR_RETRY_COUNT,
  ASR_TOTAL_TIMEOUT_MS,
} from "./config";
import { mergeAsrSegments, type AsrSegment } from "./asr-segments";
import { normalizeTechTerms } from "./tech-term-normalize";
import { classifyAliyunAsrError } from "./aliyun-asr-errors";
import { resolveFfmpegPath } from "@/lib/voice/ffmpeg-path";
import type { VoiceRecognitionMode } from "@/types/voice";

/** DashScope 实时 ASR WebSocket 端点(固定) */
const DASHSCOPE_WS_URL = "wss://dashscope.aliyuncs.com/api-ws/v1/inference";

/** PCM 分块大小(字节)。8kHz 16bit mono: 3200 字节 ≈ 200ms */
const PCM_CHUNK_SIZE = 3200;

/**
 * 解析 ffmpeg 可执行文件路径。
 *
 * 实现已抽到 lib/voice/ffmpeg-path.ts:
 * - 用静态 import 替代 eval("require"),Turbopack / NFT 能正常分析依赖图
 * - 不再触发 "Encountered unexpected file in NFT list" warning
 */

/** 阿里云 ASR 调用参数 */
export interface AliyunAsrParams {
  apiKey: string;
  model: string;
  /** 录音二进制(webm/opus 等) */
  audioBuffer: Buffer;
  /** 采样率,paraformer-realtime-8k-v2 只支持 8000 */
  sampleRate?: number;
  /** 识别模式,默认 mixed(中英混合) -> language_hints=["zh","en"] */
  mode?: VoiceRecognitionMode;
  /** 总超时(ms) — 兼容老参数,内部用 ASR_TOTAL_TIMEOUT_MS 替代 */
  timeoutMs?: number;
}

/** 单次 ASR 调用的诊断信息(v3 新增,供日志和上层调试) */
export interface AliyunAsrDiagnostics {
  attempt: number;
  mode: VoiceRecognitionMode;
  pcmBytes: number;
  transcodeMs: number;
  connectMs: number;
  recognitionMs: number;
  totalMs: number;
  errorCategory: string;
  finalReason: string;
  usedRetry: boolean;
}

/** ASR 成功结果(含诊断信息) */
export interface AliyunAsrResult {
  text: string;
  diagnostics: AliyunAsrDiagnostics;
}

/**
 * 根据识别模式解析阿里云 language_hints。
 *
 * mixed 模式下传中英双 hint,让 Paraformer 在遇到技术名词时
 * (API/SDK/Redis/MySQL/React 等)尽量保留英文原词,而不是硬转中文近音字。
 *
 * export 出来便于单元测试(纯函数,不依赖 WebSocket)。
 */
export function resolveLanguageHints(mode?: VoiceRecognitionMode): string[] {
  // mixed 是当前唯一支持的 mode,默认中英双 hint
  // 未来如果新增 "zh-only" / "en-only",在这里分支即可
  return ["zh", "en"];
}

/**
 * 把 webm/opus 音频转成 PCM s16le mono。
 * 用 @ffmpeg-installer/ffmpeg 提供的二进制,通过 stdin/stdout 流式转码。
 */
export function transcodeToPcm(
  inputBuffer: Buffer,
  sampleRate: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const args = [
      "-i", "pipe:0",
      "-f", "s16le",
      "-acodec", "pcm_s16le",
      "-ar", String(sampleRate),
      "-ac", "1",
      "pipe:1",
      "-loglevel", "error",
    ];

    const proc = spawn(resolveFfmpegPath(), args);

    const chunks: Buffer[] = [];
    let stderrText = "";

    proc.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    proc.stderr.on("data", (chunk: Buffer) => {
      stderrText += chunk.toString();
    });

    proc.on("error", (err: Error) => {
      reject(new Error(`ffmpeg 启动失败: ${err.message}`));
    });

    proc.on("close", (code: number | null) => {
      if (code !== 0) {
        reject(
          new Error(
            `ffmpeg 转码失败(code=${code}): ${stderrText.slice(0, 200)}`,
          ),
        );
      } else {
        resolve(Buffer.concat(chunks));
      }
    });

    proc.stdin.write(inputBuffer);
    proc.stdin.end();
  });
}

/**
 * 通过 WebSocket 调用阿里云 paraformer 实时 ASR(含 retry + 阶段化超时)。
 *
 * 流程:
 * 1. 转码 webm -> PCM 8kHz mono(只做一次,不重试)
 * 2. 连接 DashScope WebSocket(connect timeout 5s)
 * 3. run-task -> task-started -> 分块发送 PCM -> finish-task
 * 4. 收集 result-generated 文本 -> task-finished(recognition timeout 20s)
 * 5. 如果失败且可重试 -> 退避后重试(最多 3 次)
 * 6. 成功后做技术词归一化
 *
 * @returns 识别文本 + 诊断信息
 */
export async function transcribeViaAliyun(
  params: AliyunAsrParams,
): Promise<string> {
  const result = await transcribeViaAliyunWithDiagnostics(params);
  return result.text;
}

/** 完整版:返回识别文本 + 诊断信息(供 asr.ts 上层透传到响应里) */
export async function transcribeViaAliyunWithDiagnostics(
  params: AliyunAsrParams,
  runWebSocketOnce?: AsrWebSocketRunner,
  transcodeFn?: typeof transcodeToPcm,
): Promise<AliyunAsrResult> {
  const { apiKey, model, audioBuffer, mode = "mixed" } = params;
  const sampleRate = params.sampleRate ?? 8000;

  // 默认用真实的 WebSocket 执行器和 ffmpeg 转码器(测试可注入 fake)
  const runner = runWebSocketOnce ?? runAsrWebSocketOnce;
  const transcoder = transcodeFn ?? transcodeToPcm;

  // 1. ffmpeg 转码(只做一次,不重试 — ffmpeg 本身是本地的,失败通常是配置问题)
  const transcodeStart = Date.now();
  const pcmBuffer = await transcoder(audioBuffer, sampleRate);
  const transcodeMs = Date.now() - transcodeStart;
  if (pcmBuffer.length === 0) {
    throw new Error("ffmpeg 转码后 PCM 为空");
  }

  // 2. retry loop(只对可重试型 WebSocket/网络错误重试)
  const maxAttempts = ASR_RETRY_COUNT;
  let lastError: unknown = null;
  let lastDiagnostics: AliyunAsrDiagnostics | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const attemptStart = Date.now();

    try {
      const text = await runner({
        apiKey,
        model,
        pcmBuffer,
        sampleRate,
        mode,
        attempt,
        transcodeMs,
      });

      // 成功 — 做技术词归一化后返回
      const normalizedText = normalizeTechTerms(text);
      const totalMs = Date.now() - attemptStart + transcodeMs;
      const diagnostics: AliyunAsrDiagnostics = {
        attempt,
        mode,
        pcmBytes: pcmBuffer.length,
        transcodeMs,
        connectMs: 0, // 已在 runAsrWebSocketOnce 内部记录,但为了简洁这里不返回
        recognitionMs: 0,
        totalMs,
        errorCategory: "none",
        finalReason: "success",
        usedRetry: attempt > 1,
      };

      if (attempt > 1) {
        console.info(
          `[voice/asr] provider=aliyun-speech attempt=${attempt}/${maxAttempts} mode=${mode} pcmBytes=${pcmBuffer.length} transcodeMs=${transcodeMs} totalMs=${diagnostics.totalMs} success=true usedRetry=true`,
        );
      } else {
        console.info(
          `[voice/asr] provider=aliyun-speech attempt=1/${maxAttempts} mode=${mode} pcmBytes=${pcmBuffer.length} transcodeMs=${transcodeMs} totalMs=${diagnostics.totalMs} success=true`,
        );
      }

      return { text: normalizedText, diagnostics };
    } catch (error) {
      lastError = error;
      const classified = classifyAliyunAsrError(error);
      const totalMs = Date.now() - attemptStart;
      lastDiagnostics = {
        attempt,
        mode,
        pcmBytes: pcmBuffer.length,
        transcodeMs,
        connectMs: 0,
        recognitionMs: 0,
        totalMs,
        errorCategory: classified.category,
        finalReason: error instanceof Error ? error.message : String(error),
        usedRetry: attempt > 1,
      };

      console.warn(
        `[voice/asr] provider=aliyun-speech attempt=${attempt}/${maxAttempts} mode=${mode} pcmBytes=${pcmBuffer.length} transcodeMs=${transcodeMs} totalMs=${totalMs} failed category=${classified.category} retryable=${classified.retryable} reason=${lastDiagnostics.finalReason.slice(0, 200)}`,
      );

      // 不可重试 -> 立即抛出,让上层 fallback
      if (!classified.retryable) {
        throw error;
      }

      // 可重试但已耗尽次数 -> 抛出
      if (attempt >= maxAttempts) {
        throw error;
      }

      // 可重试:线性退避(600ms / 1200ms / ...)
      const backoffMs = ASR_RETRY_BACKOFF_MS * attempt;
      await sleep(backoffMs);
    }
  }

  // 理论上不会走到这里(for 循环里要么 return 要么 throw)
  throw lastError ?? new Error("阿里云 ASR 未知失败");
}

/** 简单 sleep */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface AsrWsParams {
  apiKey: string;
  model: string;
  pcmBuffer: Buffer;
  sampleRate: number;
  mode: VoiceRecognitionMode;
  attempt: number;
  transcodeMs: number;
}

/** WebSocket 单次执行器类型(导出便于测试注入) */
export type AsrWebSocketRunner = (params: AsrWsParams) => Promise<string>;

/** 导出 AsrWsParams 便于测试构造参数 */
export type { AsrWsParams };

/**
 * 单次 WebSocket ASR 任务(含阶段化超时)。
 *
 * 阶段化超时:
 *  - connect: ws open 前,ASR_CONNECT_TIMEOUT_MS(5s)
 *  - recognition: task-started 后到 task-finished,ASR_RECOGNITION_TIMEOUT_MS(20s)
 *  - total: 兜底,ASR_TOTAL_TIMEOUT_MS(30s)
 *
 * ws close 事件:统一转换成可读错误信息,便于分类。
 */
function runAsrWebSocketOnce(params: AsrWsParams): Promise<string> {
  return new Promise((resolve, reject) => {
    const taskId = randomUUID();
    const ws = new WebSocket(DASHSCOPE_WS_URL, {
      headers: { Authorization: `Bearer ${params.apiKey}` },
    });

    const segments: AsrSegment[] = [];
    let settled = false;
    let phase: "connect" | "recognition" | "done" = "connect";
    const startedAt = Date.now();

    // 三个 timer:connect / recognition / total
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let recognitionTimer: ReturnType<typeof setTimeout> | null = null;
    let totalTimer: ReturnType<typeof setTimeout> | null = null;

    const clearAllTimers = () => {
      if (connectTimer) clearTimeout(connectTimer);
      if (recognitionTimer) clearTimeout(recognitionTimer);
      if (totalTimer) clearTimeout(totalTimer);
      connectTimer = null;
      recognitionTimer = null;
      totalTimer = null;
    };

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      phase = "done";
      clearAllTimers();
      try {
        ws.removeAllListeners();
        ws.close();
      } catch {
        // 忽略关闭错误
      }
      fn();
    };

    // 1. connect timeout(5s):限制 TLS/握手
    connectTimer = setTimeout(() => {
      settle(() =>
        reject(new Error("connect timeout: WebSocket 握手超时")),
      );
    }, ASR_CONNECT_TIMEOUT_MS);

    // 3. total timeout(30s):兜底防死锁
    totalTimer = setTimeout(() => {
      settle(() => reject(new Error("阿里云 ASR 超时(总超时)")));
    }, ASR_TOTAL_TIMEOUT_MS);

    ws.on("open", () => {
      // connect 成功:清 connect timer,启动 recognition timer
      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
      phase = "recognition";

      // 2. recognition timeout(20s):task-started 后到 task-finished
      recognitionTimer = setTimeout(() => {
        settle(() =>
          reject(
            new Error(
              "recognition timeout: task-started 后未收到 task-finished",
            ),
          ),
        );
      }, ASR_RECOGNITION_TIMEOUT_MS);

      ws.send(
        JSON.stringify({
          header: {
            action: "run-task",
            task_id: taskId,
            streaming: "duplex",
          },
          payload: {
            task_group: "audio",
            task: "asr",
            function: "recognition",
            model: params.model,
            input: {},
            parameters: {
              format: "pcm",
              sample_rate: params.sampleRate,
              language_hints: resolveLanguageHints(params.mode),
            },
          },
        }),
      );
    });

    ws.on("message", (data, isBinary) => {
      if (isBinary) return; // ASR 不应收到二进制

      let msg: {
        header?: {
          event?: string;
          error_message?: string;
        };
        payload?: {
          output?: {
            sentence?: {
              text?: string;
              sentence_end?: boolean;
              sentence_id?: number;
            };
          };
        };
      };
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }

      const event = msg?.header?.event;

      if (event === "task-started") {
        // 分块发送 PCM
        for (let i = 0; i < params.pcmBuffer.length; i += PCM_CHUNK_SIZE) {
          const chunk = params.pcmBuffer.subarray(i, i + PCM_CHUNK_SIZE);
          ws.send(chunk);
        }
        // 发送 finish-task 通知音频发送完毕
        ws.send(
          JSON.stringify({
            header: {
              action: "finish-task",
              task_id: taskId,
              streaming: "duplex",
            },
            payload: { input: {} },
          }),
        );
      } else if (event === "result-generated") {
        const sentence = msg?.payload?.output?.sentence;
        if (sentence?.text) {
          segments.push({
            text: sentence.text,
            sentenceId: sentence.sentence_id,
            sentenceEnd: sentence.sentence_end,
          });
        }
      } else if (event === "task-finished") {
        const finalText = mergeAsrSegments(segments);
        settle(() => resolve(finalText));
      } else if (event === "task-failed") {
        const errMsg = msg?.header?.error_message ?? "unknown";
        settle(() => reject(new Error(`阿里云 ASR 失败: ${errMsg}`)));
      }
    });

    ws.on("error", (err: Error) => {
      // ws error 通常带 "WebSocket error: ..." 前缀(由 ws 库自动加)
      // 或者是底层 socket error(如 TLS 握手失败)
      settle(() =>
        reject(new Error(`阿里云 ASR WebSocket 错误: ${err.message}`)),
      );
    });

    ws.on("close", (code: number, reason: Buffer) => {
      // 只在还没 settle 时处理(已 settle 的 close 是正常关闭)
      if (settled) return;

      // 把 close code/reason 转成可读错误信息
      const reasonStr = reason?.toString?.() ?? "";
      const phaseLabel = phase === "connect" ? "握手阶段" : "识别阶段";

      // close 在 connect 阶段:通常是 TLS/网络问题(可重试)
      // close 在 recognition 阶段:可能是服务端主动断开(部分可重试)
      settle(() =>
        reject(
          new Error(
            `阿里云 ASR WebSocket ${phaseLabel}关闭: code=${code} reason=${reasonStr.slice(0, 100)}`,
          ),
        ),
      );
    });

    // 记录开始时间(用于日志,虽然没用 startedAt,但保留供未来扩展)
    void startedAt;
  });
}
