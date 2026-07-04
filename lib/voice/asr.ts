/**
 * 语音识别(ASR)服务
 *
 * 真实 provider 可用时调真实服务,失败或未配置时走 mock fallback。
 * mock 文本尽量像真实面试回答,而不是"这是一段测试文本"。
 *
 * 兼容多种 provider 响应格式:
 * - OpenAI Whisper 风格: `{ text: "..." }`
 * - DashScope 风格: `{ output: { text: "..." } }`
 * - 通用 style: `{ result / transcript / data.text }`
 */

import { transcribeViaAliyunWithDiagnostics } from "./aliyun-asr";
import {
  ASR_TIMEOUT_MS,
  getAsrConfig,
  isAliyunAsrProvider,
  isAsrAvailable,
  resolveAsrEndpoint,
} from "./config";
import { classifyAliyunAsrError } from "./aliyun-asr-errors";
import { normalizeTechTerms } from "./tech-term-normalize";
import type {
  VoiceAsrResponse,
  VoiceRecognitionMode,
  VoiceScene,
} from "@/types/voice";

/** mock 场景对应的兜底回答文本 */
const mockAnswers: Record<VoiceScene, string[]> = {
  interview: [
    "我在上一个项目里主要负责接口开发和数据库设计，用了 Spring Boot 和 MyBatis，数据库用的 MySQL，缓存用的 Redis。",
    "这个项目的核心挑战是高并发场景下的数据一致性，我通过引入 Redis 分布式锁和消息队列来保证最终一致性。",
    "我选择这个方案是因为它在性能和复杂度之间比较平衡，实际上线后接口响应时间从 300ms 降到了 80ms。",
    "线上出过一次缓存雪崩的问题，后来通过过期时间打散和多级缓存解决了，之后就没再出现过类似问题。",
    "我的角色是后端开发实习生，主要负责用户模块和订单模块的接口开发，日均处理大概 50 万次请求。",
  ],
  pressure: [
    "当时线上接口突然变慢，我先看了监控发现是数据库慢查询导致的，然后通过 EXPLAIN 分析发现有全表扫描，加了联合索引后恢复了。",
    "技术选型上我们对比了 Kafka 和 RabbitMQ，最终选了 Kafka 因为吞吐量更高，而且团队有运维经验。",
    "量化结果方面，优化后接口 P99 从 800ms 降到了 120ms，日均错误率从 0.3% 降到了 0.01%。",
  ],
};

/**
 * 语音识别入口
 *
 * @param audioBlob 录音二进制
 * @param mimeType 录音 mime,如 audio/webm
 * @param scene 场景,影响 mock 文本选择
 * @param mode 识别模式,默认 mixed(中英混合),兼容老接口 lang 字段
 */
export async function transcribeAudio(
  audioBlob: Buffer,
  mimeType: string,
  scene: VoiceScene = "interview",
  mode: VoiceRecognitionMode = "mixed",
): Promise<VoiceAsrResponse> {
  if (!isAsrAvailable()) {
    return mockTranscribe(scene);
  }

  const config = getAsrConfig();
  const startedAt = Date.now();

  try {
    let text: string;
    let attemptCount = 1;
    let usedRetry = false;

    if (isAliyunAsrProvider()) {
      // 阿里云 aliyun-speech: WebSocket + ffmpeg 转码 + retry + 阶段化超时
      // mixed 模式下 provider 内部会用中英双 language_hints
      // 返回的 diagnostics 含 attempt/usedRetry 等调试信息
      const result = await transcribeViaAliyunWithDiagnostics({
        apiKey: config.apiKey,
        model: config.model || "paraformer-realtime-8k-v2",
        audioBuffer: audioBlob,
        sampleRate: 8000,
        mode,
      });
      text = result.text;
      attemptCount = result.diagnostics.attempt;
      usedRetry = result.diagnostics.usedRetry;
    } else {
      // OpenAI 兼容: HTTP multipart 上传
      // mixed 模式等价于不强制单语,语言由模型自动判别(Whisper 原生支持中英混合)
      // 这里仍传 language=zh 让 Whisper 偏向中文主语,但允许英文术语
      text = await callRealAsr(config, audioBlob, mimeType, "zh");
      // OpenAI 兼容分支也做技术词归一化(保持一致性)
      text = normalizeTechTerms(text);
    }
    const durationMs = Date.now() - startedAt;

    if (!text || !text.trim()) {
      // 真实 ASR 返回空文本,也走 mock,避免页面 unusable
      console.warn(
        `[voice/asr] provider=${config.provider} 返回空文本,降级到 mock`,
      );
      return mockTranscribe(scene);
    }

    return {
      text: text.trim(),
      durationMs,
      provider: config.provider,
      isMockFallback: false,
      recognitionMode: mode,
      attemptCount,
      usedRetry,
    };
  } catch (error) {
    // 真实 ASR 失败(retry 耗尽或不可重试),降级到 mock
    const reason =
      error instanceof Error ? error.message : "unknown error";
    const classified = classifyAliyunAsrError(error);
    console.warn(
      `[voice/asr] provider=${config.provider} 失败(retry 耗尽),降级到 mock: category=${classified.category} reason=${reason.slice(0, 200)}`,
    );
    const fallback = mockTranscribe(scene);
    return {
      ...fallback,
      recognitionMode: mode,
      failureReason: reason,
      errorCategory: classified.category,
    };
  }
}

/**
 * 调真实 ASR provider。
 *
 * 默认以 multipart/form-data 形式上传 file + model + language。
 * 兼容 OpenAI Whisper / DashScope paraformer 等常见 HTTP ASR 接口。
 */
async function callRealAsr(
  config: ReturnType<typeof getAsrConfig>,
  audioBlob: Buffer,
  mimeType: string,
  lang: string,
): Promise<string> {
  const endpoint = resolveAsrEndpoint(config.baseUrl);
  const fileName = mimeType.includes("webm") ? "audio.webm" : "audio.mp4";

  // 用 Blob 构造 multipart(Node 18+ 支持 Blob/File global)
  const blob = new Blob([new Uint8Array(audioBlob)], { type: mimeType });
  const form = new FormData();
  form.append("file", blob, fileName);
  form.append("model", config.model || "whisper-1");
  if (lang) form.append("language", lang);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ASR_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: form,
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      const snippet = await safeReadSnippet(response);
      throw new Error(
        `ASR HTTP ${response.status}${snippet ? `: ${snippet}` : ""}`,
      );
    }

    // 优先按 JSON 解析(大多数 ASR 返回 JSON)
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const json = (await response.json()) as Record<string, unknown>;
      return extractTextFromJson(json);
    }

    // 兜底:纯文本响应
    const text = await response.text();
    return text.trim();
  } finally {
    clearTimeout(timer);
  }
}

/** 从 JSON 响应里容错提取识别文本(兼容多种字段路径) */
function extractTextFromJson(json: Record<string, unknown>): string {
  // 1. 顶层常见字段
  const direct = pickString(json, ["text", "result", "transcript", "output", "data"]);
  if (direct) return direct;

  // 2. output.xxx (DashScope 风格)
  if (json.output && typeof json.output === "object") {
    const fromOutput = pickString(json.output as Record<string, unknown>, [
      "text",
      "result",
      "transcript",
      "sentence",
    ]);
    if (fromOutput) return fromOutput;
  }

  // 3. data.xxx (部分通用 style)
  if (json.data && typeof json.data === "object") {
    const fromData = pickString(json.data as Record<string, unknown>, [
      "text",
      "result",
      "transcript",
    ]);
    if (fromData) return fromData;
  }

  return "";
}

/** 从对象的多个候选字段里挑第一个非空字符串 */
function pickString(
  obj: Record<string, unknown>,
  keys: string[],
): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) {
      return v.trim();
    }
  }
  return "";
}

/** 安全读取错误响应片段(避免大日志) */
async function safeReadSnippet(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.slice(0, 200);
  } catch {
    return "";
  }
}

/** mock 语音识别 */
function mockTranscribe(scene: VoiceScene): VoiceAsrResponse {
  const answers = mockAnswers[scene];
  const text = answers[Math.floor(Math.random() * answers.length)];

  return {
    text,
    durationMs: Math.floor(2000 + Math.random() * 8000),
    provider: "mock",
    isMockFallback: true,
  };
}
