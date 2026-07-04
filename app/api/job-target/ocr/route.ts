import { NextRequest, NextResponse } from "next/server";

import { ocrImageFile } from "@/lib/ocr/service";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8MB

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        {
          success: false,
          text: "",
          source: "ocr" as const,
          message: "请选择一张图片文件。",
        },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          text: "",
          source: "ocr" as const,
          message: `图片过大(${(file.size / 1024 / 1024).toFixed(1)}MB),请压缩到 8MB 以内再上传。`,
        },
        { status: 400 },
      );
    }

    const result = await ocrImageFile(file, { timeoutMs: 25000 });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        text: "",
        source: "ocr" as const,
        message: error instanceof Error ? error.message : "OCR 识别失败,请重试。",
      },
      { status: 500 },
    );
  }
}
