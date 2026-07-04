import { NextRequest, NextResponse } from "next/server";

import { createSession } from "@/lib/ai/interview-service";
import type {
  JobTargetInterviewContext,
  JobTargetKnowledgeHint,
  RetrievedKnowledgeDoc,
  ScenarioId,
} from "@/types";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    scenarioId?: ScenarioId;
    /** 岗位定制上下文(结构化对象或字符串) */
    jobContext?: JobTargetInterviewContext | string;
    /** RAG 知识提示块(为后续真实 RAG 预埋) */
    knowledgeHints?: JobTargetKnowledgeHint[];
    /** RAG v1:从知识库检索到的完整文档,注入 system prompt */
    retrievedDocs?: RetrievedKnowledgeDoc[];
  };
  if (!body.scenarioId) {
    return NextResponse.json({ message: "缺少场景 ID" }, { status: 400 });
  }

  return NextResponse.json(
    await createSession(
      body.scenarioId,
      body.jobContext,
      body.knowledgeHints,
      body.retrievedDocs,
    ),
  );
}
