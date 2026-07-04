import { NextResponse } from "next/server";

import { getPracticeQuestion } from "@/lib/mocks/service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    return NextResponse.json(await getPracticeQuestion(id));
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "题目不存在" },
      { status: 404 },
    );
  }
}
