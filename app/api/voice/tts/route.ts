import { NextRequest, NextResponse } from "next/server";

import { synthesizeSpeech } from "@/lib/voice/tts";
import type { VoiceTtsRequest } from "@/types/voice";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as VoiceTtsRequest;

    if (!body.text || !body.text.trim()) {
      return NextResponse.json(
        { message: "缺少要合成的文本" },
        { status: 400 },
      );
    }

    const result = await synthesizeSpeech({
      text: body.text.trim(),
      scene: body.scene ?? "interview",
      voice: body.voice,
    });

    if (!result) {
      // TTS provider 未配置,返回 501 让前端优雅降级
      return NextResponse.json(
        {
          message: "语音合成服务暂不可用，请使用文字模式。",
          isMockFallback: true,
        },
        { status: 501 },
      );
    }

    return new NextResponse(new Uint8Array(result.audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": result.mimeType,
        "Content-Disposition": 'inline; filename="tts.mp3"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[api/voice/tts] error:", error);
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : "语音合成失败",
      },
      { status: 500 },
    );
  }
}
