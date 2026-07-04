/**
 * OCR 调用层(server-side only)
 *
 * 复用 LLM_API_KEY / LLM_BASE_URL,通过 OCR_MODEL 指定视觉模型
 * (如阿里云 DashScope 的 qwen-vl-max),走 OpenAI 兼容的 chat/completions 接口。
 *
 * 编码处理:
 * - 响应统一用 response.text() 读取为 UTF-8 字符串再 JSON.parse
 * - 避免某些环境下 response.json() 解码异常导致中文乱码
 */

export interface OcrConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface OcrOptions {
  /** 超时毫秒,超时后抛 AbortError */
  timeoutMs?: number;
}

export interface OcrRawResult {
  text: string;
  blocks?: string[];
}

/** 读取 OCR 配置,未配置时返回 null(调用方走错误态) */
export function getOcrConfig(): OcrConfig | null {
  const apiKey = process.env.LLM_API_KEY;
  const baseUrl = process.env.LLM_BASE_URL;
  const model = process.env.OCR_MODEL;
  if (!apiKey || !baseUrl || !model) {
    return null;
  }
  if (apiKey === "your_dashscope_api_key") {
    return null;
  }
  return { apiKey, baseUrl, model };
}

/** 判断 OCR 是否可用 */
export function isOcrAvailable(): boolean {
  return getOcrConfig() !== null;
}

/**
 * 调用视觉模型提取图片中的文字。
 * 失败或超时抛错,调用方负责返回失败结果给前端。
 */
export async function extractTextFromImage(
  imageBuffer: Buffer,
  mimeType: string,
  options?: OcrOptions,
): Promise<OcrRawResult> {
  const config = getOcrConfig();
  if (!config) {
    throw new Error("OCR 服务未配置,请设置 LLM_API_KEY / LLM_BASE_URL / OCR_MODEL");
  }

  const url = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const base64 = imageBuffer.toString("base64");
  const dataUrl = `data:${mimeType};base64,${base64}`;

  const body = {
    model: config.model,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text:
              "请提取这张招聘截图中的所有文字,按原文顺序输出纯文本,不要添加解释、不要包裹在代码块里。" +
              "如果图里有岗位职责、任职要求、技术栈、加分项等结构,保留换行让结构清晰。",
          },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
    temperature: 0.1,
  };

  const timeoutMs = options?.timeoutMs ?? 20000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(`OCR 请求失败 ${response.status}: ${errorText.slice(0, 200)}`);
    }

    // 用 text() 读取为 UTF-8 字符串再手动 parse,避免乱码
    const rawText = await response.text();
    let data: { choices?: Array<{ message?: { content?: string } }> };
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error(`OCR 响应 JSON 解析失败: ${rawText.slice(0, 200)}`);
    }

    const content = data.choices?.[0]?.message?.content;
    if (!content || !content.trim()) {
      throw new Error("OCR 返回为空");
    }
    return { text: content.trim() };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      const timeoutError = new Error(`OCR 调用超时(${timeoutMs}ms)`);
      timeoutError.name = "OcrTimeoutError";
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}
