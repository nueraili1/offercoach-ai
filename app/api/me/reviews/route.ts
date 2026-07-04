import { NextResponse } from "next/server";

import { getReviewHistory } from "@/lib/mocks/service";

export async function GET() {
  return NextResponse.json(await getReviewHistory());
}
