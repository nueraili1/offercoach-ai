/**
 * 统一的 LLM 调用层(server-side only)
 *
 * 从环境变量读取配置,兼容 OpenAI 风格接口(阿里云 DashScope 等)。
 * - chatText:调用模型返回纯文本,支持 timeout(AbortController)
 * - chatJson:调用模型并解析 JSON,对脏返回有 4 级容错
 *
 * 编码处理:
 * - 响应统一用 response.text() 读取为 UTF-8 字符串再 JSON.parse
 * - 避免某些环境下 response.json() 解码异常导致中文乱码
 */

export interface LLMConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  temperature?: number;
  /** 超时毫秒,超时后抛 AbortError,调用方走 fallback */
  timeoutMs?: number;
}

/** 读取 LLM 配置,未配置时返回 null(调用方走 mock fallback) */
export function getLLMConfig(): LLMConfig | null {
  const apiKey = process.env.LLM_API_KEY;
  const baseUrl = process.env.LLM_BASE_URL;
  const model = process.env.LLM_MODEL;
  if (!apiKey || !baseUrl || !model) {
    return null;
  }
  if (apiKey === "your_dashscope_api_key") {
    return null;
  }
  return { apiKey, baseUrl, model };
}

/** 判断 LLM 是否可用 */
export function isLLMAvailable(): boolean {
  return getLLMConfig() !== null;
}

/**
 * 调用 LLM 并返回纯文本。
 * 失败或超时抛错,调用方负责 fallback。
 *
 * 超时通过 AbortController 实现,超时后 fetch 会被 abort,
 * 抛出名为 "AbortError" 的 Error。
 */
export async function chatText(messages: ChatMessage[], options?: ChatOptions): Promise<string> {
  const config = getLLMConfig();
  if (!config) {
    throw new Error("LLM 未配置");
  }

  const url = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const body = {
    model: config.model,
    messages,
    temperature: options?.temperature ?? 0.7,
  };

  // 超时控制:默认 30s,可由调用方覆盖
  const timeoutMs = options?.timeoutMs ?? 30000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        // 显式声明 charset=utf-8,避免某些网关用非 UTF-8 解码
        "Content-Type": "application/json; charset=utf-8",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(`LLM 请求失败 ${response.status}: ${errorText.slice(0, 200)}`);
    }

    // 关键:用 text() 读取为 UTF-8 字符串再手动 parse
    // 某些环境下 response.json() 会用错误编码解码,导致中文乱码
    const rawText = await response.text();
    let data: { choices?: Array<{ message?: { content?: string } }> };
    try {
      data = JSON.parse(rawText);
    } catch (parseError) {
      throw new Error(`LLM 响应 JSON 解析失败: ${rawText.slice(0, 200)}`);
    }

    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("LLM 返回为空");
    }
    return content;
  } catch (error) {
    // 把 AbortError 统一包装成可识别的错误名
    if (error instanceof Error && error.name === "AbortError") {
      const timeoutError = new Error(`LLM 调用超时(${timeoutMs}ms)`);
      timeoutError.name = "LLMTimeoutError";
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * 调用 LLM 并解析 JSON 输出。
 *
 * 容错策略:
 * 1. 直接 JSON.parse
 * 2. 失败则提取 ```json ... ``` 代码块再 parse
 * 3. 失败则提取第一个 { 到最后一个 } 再 parse
 * 4. 全部失败则抛错,调用方走 mock fallback
 */
export async function chatJson<T>(messages: ChatMessage[], options?: ChatOptions): Promise<T> {
  const raw = await chatText(messages, options);
  return parseJsonLoose<T>(raw);
}

/** 宽松 JSON 解析:尝试多种策略提取 JSON */
export function parseJsonLoose<T>(raw: string): T {
  // 策略 1:直接 parse
  try {
    return JSON.parse(raw) as T;
  } catch {
    // 继续
  }

  // 策略 2:提取 ```json ... ``` 代码块
  const codeBlockMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim()) as T;
    } catch {
      // 继续
    }
  }

  // 策略 3:提取第一个 { 到最后一个 }
  const firstBrace = raw.indexOf("{");
  const lastBrace = raw.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const extracted = raw.slice(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(extracted) as T;
    } catch {
      // 继续
    }
  }

  // 策略 4:提取第一个 [ 到最后一个 ](数组情况)
  const firstBracket = raw.indexOf("[");
  const lastBracket = raw.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    const extracted = raw.slice(firstBracket, lastBracket + 1);
    try {
      return JSON.parse(extracted) as T;
    } catch {
      // 继续
    }
  }

  throw new Error(`JSON 解析失败,原始输出: ${raw.slice(0, 200)}`);
}
