/**
 * OCR 服务层:把前端上传的图片文件转成可读文本。
 *
 * 职责:
 * - 校验文件类型和大小
 * - 调用 lib/ocr/client.ts 提取文本
 * - 把成功/失败统一包成 OcrServiceResult 返回给 API 路由
 *
 * 设计原则:
 * - 永远不抛错,所有失败都通过 success: false + message 返回
 * - 前端能据此展示 retry 入口
 */

import { extractTextFromImage } from "./client";

export interface OcrServiceResult {
  success: boolean;
  text: string;
  blocks?: string[];
  source: "ocr";
  message?: string;
}

const ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8MB

/**
 * 处理上传的图片文件,返回 OCR 结果。
 * 任何失败都返回 success: false,不抛错。
 */
export async function ocrImageFile(
  file: Blob,
  options?: { timeoutMs?: number },
): Promise<OcrServiceResult> {
  const mimeType = file.type ?? "";

  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    return {
      success: false,
      text: "",
      source: "ocr",
      message: `不支持的图片格式: ${mimeType || "未知"}。仅支持 png / jpg / jpeg / webp。`,
    };
  }

  if (file.size === 0) {
    return {
      success: false,
      text: "",
      source: "ocr",
      message: "图片为空,请重新选择。",
    };
  }

  if (file.size > MAX_FILE_SIZE) {
    return {
      success: false,
      text: "",
      source: "ocr",
      message: `图片过大(${(file.size / 1024 / 1024).toFixed(1)}MB),请压缩到 8MB 以内再上传。`,
    };
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const result = await extractTextFromImage(buffer, mimeType, options);
    return {
      success: true,
      text: result.text,
      blocks: result.blocks,
      source: "ocr",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "OCR 识别失败,请重试。";
    return {
      success: false,
      text: "",
      source: "ocr",
      message,
    };
  }
}
