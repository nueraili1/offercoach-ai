import { NextResponse } from "next/server";

import { getReview } from "@/lib/mocks/service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return NextResponse.json(await getReview(id));
}
