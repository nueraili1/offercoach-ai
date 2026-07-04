import { NextRequest, NextResponse } from "next/server";

import { generateNextQuestion } from "@/lib/ai/interview-service";
import type {
  InterviewMessage,
  JobTargetInterviewContext,
  JobTargetKnowledgeHint,
  RetrievedKnowledgeDoc,
  ScenarioId,
} from "@/types";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await params;
    const body = (await request.json()) as {
      scenarioId?: ScenarioId;
      answer?: string;
      currentQuestionIndex?: number;
      messages?: InterviewMessage[];
      /** 岗位定制上下文(结构化对象或字符串) */
      jobContext?: JobTargetInterviewContext | string;
      /** RAG 知识提示块(为后续真实 RAG 预埋) */
      knowledgeHints?: JobTargetKnowledgeHint[];
      /** RAG v1:从知识库检索到的完整文档,注入 system prompt */
      retrievedDocs?: RetrievedKnowledgeDoc[];
    };

    if (!body.scenarioId) {
      return NextResponse.json({ message: "缺少面试场景信息" }, { status: 400 });
    }

    if (!Array.isArray(body.messages) || !body.messages.length) {
      return NextResponse.json({ message: "缺少对话上下文" }, { status: 400 });
    }

    return NextResponse.json(
      await generateNextQuestion({
        scenarioId: body.scenarioId,
        currentQuestionIndex: body.currentQuestionIndex ?? 0,
        messages: body.messages,
        jobContext: body.jobContext,
        knowledgeHints: body.knowledgeHints,
        retrievedDocs: body.retrievedDocs,
      }),
    );
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "下一题生成失败" },
      { status: 500 },
    );
  }
}
