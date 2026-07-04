/**
 * 阿里云 DashScope 语音合成(TTS)实现
 *
 * 通过 WebSocket 调用 sambert-zhida-v1 模型。
 * 一次性发送全部文本,接收二进制音频流,拼接成 Buffer 返回。
 *
 * 前端交互不变:点击播放 -> 后端合成 -> 返回音频流。
 * WebSocket 仅用于后端调阿里云,对前端透明。
 */

import { randomUUID } from "node:crypto";
import WebSocket from "ws";

import { TTS_TIMEOUT_MS } from "./config";

/** DashScope WebSocket 端点(固定,旧域名仍可用) */
const DASHSCOPE_WS_URL = "wss://dashscope.aliyuncs.com/api-ws/v1/inference";

/** 阿里云 TTS 调用参数 */
export interface AliyunTtsParams {
  apiKey: string;
  model: string;
  text: string;
  /** 音频格式 */
  format?: "mp3" | "wav" | "pcm";
  /** 采样率 */
  sampleRate?: number;
  /** 总超时(ms) */
  timeoutMs?: number;
}

/** 阿里云 TTS 返回结果 */
export interface AliyunTtsResult {
  audioBuffer: Buffer;
  mimeType: string;
}

/**
 * 通过 WebSocket 调用阿里云 sambert TTS。
 *
 * 流程:
 * 1. 连接 DashScope WebSocket
 * 2. run-task(一次性发送全部文本,streaming=out)
 * 3. 接收二进制音频帧 + result-generated 事件
 * 4. task-finished -> 拼接音频 Buffer 返回
 */
export async function synthesizeViaAliyun(
  params: AliyunTtsParams,
): Promise<AliyunTtsResult> {
  const format = params.format ?? "mp3";
  const sampleRate = params.sampleRate ?? 16000;
  const timeoutMs = params.timeoutMs ?? TTS_TIMEOUT_MS;

  return await runTtsWebSocket({
    apiKey: params.apiKey,
    model: params.model,
    text: params.text,
    format,
    sampleRate,
    timeoutMs,
  });
}

interface TtsWsParams {
  apiKey: string;
  model: string;
  text: string;
  format: string;
  sampleRate: number;
  timeoutMs: number;
}

/** 通过 WebSocket 跑一轮完整 TTS 任务 */
function runTtsWebSocket(params: TtsWsParams): Promise<AliyunTtsResult> {
  return new Promise((resolve, reject) => {
    const taskId = randomUUID();
    const ws = new WebSocket(DASHSCOPE_WS_URL, {
      headers: { Authorization: `Bearer ${params.apiKey}` },
    });

    const chunks: Buffer[] = [];
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // 忽略关闭错误
      }
      fn();
    };

    timer = setTimeout(() => {
      settle(() => reject(new Error("阿里云 TTS 超时")));
    }, params.timeoutMs);

    ws.on("open", () => {
      ws.send(
        JSON.stringify({
          header: {
            action: "run-task",
            task_id: taskId,
            streaming: "out",
          },
          payload: {
            task_group: "audio",
            task: "tts",
            function: "SpeechSynthesizer",
            model: params.model,
            input: { text: params.text },
            parameters: {
              text_type: "PlainText",
              format: params.format,
              sample_rate: params.sampleRate,
            },
          },
        }),
      );
    });

    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        // 二进制音频数据帧
        chunks.push(Buffer.from(data as Buffer));
        return;
      }

      let msg: {
        header?: {
          event?: string;
          error_message?: string;
        };
      };
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }

      const event = msg?.header?.event;

      if (event === "task-finished") {
        const audioBuffer = Buffer.concat(chunks);
        if (audioBuffer.length === 0) {
          settle(() => reject(new Error("阿里云 TTS 返回空音频")));
          return;
        }
        const mimeType =
          params.format === "wav" ? "audio/wav" : "audio/mpeg";
        settle(() => resolve({ audioBuffer, mimeType }));
      } else if (event === "task-failed") {
        const errMsg = msg?.header?.error_message ?? "unknown";
        settle(() => reject(new Error(`阿里云 TTS 失败: ${errMsg}`)));
      }
      // task-started / result-generated 可忽略(音频在二进制帧里)
    });

    ws.on("error", (err: Error) => {
      settle(() =>
        reject(new Error(`阿里云 TTS WebSocket 错误: ${err.message}`)),
      );
    });
  });
}
