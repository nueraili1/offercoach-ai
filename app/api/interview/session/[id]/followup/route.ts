import { NextRequest, NextResponse } from "next/server";

import { generatePressureFollowup } from "@/lib/ai/interview-service";
import type {
  InterviewMessage,
  JobTargetPressureContext,
  RetrievedKnowledgeDoc,
  ScenarioId,
} from "@/types";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = (await request.json()) as {
      scenarioId?: ScenarioId;
      answer?: string;
      messages?: InterviewMessage[];
      /** 岗位定制压力追问上下文 */
      pressureContext?: JobTargetPressureContext;
      /** RAG v1:从知识库检索到的完整文档,注入追问 prompt */
      retrievedDocs?: RetrievedKnowledgeDoc[];
    };

    if (!body.scenarioId) {
      return NextResponse.json({ message: "缺少面试场景信息" }, { status: 400 });
    }

    if (!Array.isArray(body.messages) || !body.messages.length) {
      return NextResponse.json({ message: "缺少对话上下文" }, { status: 400 });
    }

    return NextResponse.json(
      await generatePressureFollowup({
        sessionId: id,
        scenarioId: body.scenarioId,
        answer: body.answer ?? "",
        messages: body.messages,
        pressureContext: body.pressureContext,
        retrievedDocs: body.retrievedDocs,
      }),
    );
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "追问生成失败" },
      { status: 500 },
    );
  }
}
