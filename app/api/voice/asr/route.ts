import { NextRequest, NextResponse } from "next/server";

import { transcribeAudio } from "@/lib/voice/asr";
import type { VoiceRecognitionMode, VoiceScene } from "@/types/voice";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { message: "缺少录音文件" },
        { status: 400 },
      );
    }

    const scene = (formData.get("scene") as VoiceScene | null) ?? "interview";
    // mode=mixed(中英混合)是默认且当前唯一支持的识别模式
    // 老接口的 lang 字段仍兼容:前端不再传 lang,但如果有旧调用传了会被忽略
    const mode = (formData.get("mode") as VoiceRecognitionMode | null) ?? "mixed";

    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = Buffer.from(arrayBuffer);
    const mimeType = file.type || "audio/webm";

    const result = await transcribeAudio(audioBuffer, mimeType, scene, mode);

    return NextResponse.json(result);
  } catch (error) {
    console.error("[api/voice/asr] error:", error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : "语音识别失败",
      },
      { status: 500 },
    );
  }
}
