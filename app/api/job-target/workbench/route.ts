import { NextRequest, NextResponse } from "next/server";

import { buildWorkbenchResult } from "@/lib/job-target/workbench";
import type { JobTargetGeneratedFrom, JobTargetParseResult } from "@/types";

interface WorkbenchRequestBody {
  parsed?: JobTargetParseResult;
  jobTargetId?: string;
  packId?: string;
  sourceType?: JobTargetGeneratedFrom;
  rawInput?: string;
  ocrText?: string;
  seedQuestionId?: string;
  seedQuestionText?: string;
  normalizedText?: string;
}

/**
 * POST /api/job-target/workbench
 *
 * 在服务端组装岗位工作台结果(含 RAG 检索)。
 *
 * 必须放服务端的原因:
 * - lib/rag/knowledge-loader.ts 通过 node:fs 读取本地知识库 JSON
 * - 客户端组件无法 import node:fs,Next.js 会在 build 时报错
 *
 * 客户端组件(components/job-target/job-target-workbench.tsx)通过
 * apiClient.buildWorkbench() 调用本接口,把"现场重建 workbench"的能力
 * 留在服务端,避免把 fs 引入客户端 bundle。
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as WorkbenchRequestBody;

    if (!body.parsed) {
      return NextResponse.json({ message: "缺少 parsed 字段" }, { status: 400 });
    }
    if (!body.jobTargetId || !body.packId || !body.rawInput) {
      return NextResponse.json(
        { message: "缺少 jobTargetId / packId / rawInput" },
        { status: 400 },
      );
    }

    const sourceType: JobTargetGeneratedFrom =
      body.sourceType === "ocr-image" ? "ocr-image" : "jd-text";

    const workbench = await buildWorkbenchResult(body.parsed, {
      jobTargetId: body.jobTargetId,
      packId: body.packId,
      sourceType,
      rawInput: body.rawInput,
      ocrText: body.ocrText,
      seedQuestionId: body.seedQuestionId,
      seedQuestionText: body.seedQuestionText,
      normalizedText: body.normalizedText,
    });

    return NextResponse.json(workbench);
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "工作台组装失败" },
      { status: 500 },
    );
  }
}
