import { NextRequest, NextResponse } from "next/server";

import { getPracticeQuestions } from "@/lib/mocks/service";
import type { ProgrammingLanguage } from "@/types";

const VALID_LANGUAGES: ProgrammingLanguage[] = [
  "java",
  "python",
  "go",
  "typescript",
  "javascript",
  "cpp",
  "generic",
];

export async function GET(request: NextRequest) {
  const category = request.nextUrl.searchParams.get("category") ?? "all";
  const languageRaw = request.nextUrl.searchParams.get("language") ?? "all";
  const language: ProgrammingLanguage | "all" =
    VALID_LANGUAGES.includes(languageRaw as ProgrammingLanguage)
      ? (languageRaw as ProgrammingLanguage)
      : "all";
  return NextResponse.json(await getPracticeQuestions(category, language));
}
