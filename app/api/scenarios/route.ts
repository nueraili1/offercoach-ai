import { NextResponse } from "next/server";

import { getScenarios } from "@/lib/mocks/service";

export async function GET() {
  return NextResponse.json(await getScenarios());
}
