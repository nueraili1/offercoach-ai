import { NextRequest, NextResponse } from "next/server";

import { generateInterviewReview } from "@/lib/ai/interview-service";
import { InterviewMessage, RetrievedKnowledgeDoc, ScenarioId } from "@/types";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      reviewId?: string;
      sessionId?: string;
      scenarioId?: ScenarioId;
      messages?: InterviewMessage[];
      /** RAG v1:从知识库检索到的完整文档,注入复盘 prompt */
      retrievedDocs?: RetrievedKnowledgeDoc[];
    };

    if (!body.reviewId || !body.sessionId || !body.scenarioId) {
      return NextResponse.json({ message: "缺少复盘生成参数" }, { status: 400 });
    }

    if (!Array.isArray(body.messages) || !body.messages.length) {
      return NextResponse.json({ message: "缺少面试对话内容" }, { status: 400 });
    }

    return NextResponse.json(
      await generateInterviewReview({
        reviewId: body.reviewId,
        scenarioId: body.scenarioId,
        messages: body.messages,
        retrievedDocs: body.retrievedDocs,
      }),
    );
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "复盘生成失败" },
      { status: 500 },
    );
  }
}
