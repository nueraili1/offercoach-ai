import { NextRequest, NextResponse } from "next/server";

import { parseJobTarget as parseJobTargetWithAi } from "@/lib/ai/interview-service";
import { inferPrimaryLanguage } from "@/lib/language/language-inference";
import { normalizeParseResult } from "@/lib/job-target/normalize";
import { parseJobTarget as parseJobTargetMock } from "@/lib/mocks/service";
import type { JobTargetGeneratedFrom, ProgrammingLanguage } from "@/types";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      input?: string;
      generatedFrom?: string;
      manualLanguage?: string;
    };
    const input = body.input ?? "";
    const generatedFrom = normalizeGeneratedFromBody(body.generatedFrom);
    const manualLanguage = normalizeManualLanguage(body.manualLanguage);

    // 多语言能力 v1:在 raw input 上推断主语言,传入 normalize 让它和 manualLanguage 合并
    const inferred = inferPrimaryLanguage(input);

    try {
      const result = await parseJobTargetWithAi(input);
      // 让来源标记由调用方决定(OCR 来的文本也应标记为 jd-text 解析路径,
      // 这里只在 mock fallback 时覆盖为 mock)
      // 把推断结果塞到 raw 上,normalize 会读 primaryLanguage
      const rawWithInferred = {
        ...result,
        primaryLanguage: inferred.primary,
        matchedLanguages: inferred.matched,
      };
      const normalized = normalizeParseResult(rawWithInferred, {
        generatedFrom,
        manualLanguage,
      });
      return NextResponse.json(normalized);
    } catch (aiError) {
      console.warn("[job-target/parse] AI 解析失败，回退到 mock：", aiError);
      const fallback = await parseJobTargetMock(input);
      const rawWithInferred = {
        ...fallback,
        primaryLanguage: inferred.primary,
        matchedLanguages: inferred.matched,
      };
      const normalized = normalizeParseResult(rawWithInferred, {
        generatedFrom: "mock",
        manualLanguage,
      });
      return NextResponse.json({ ...normalized, isMockFallback: true });
    }
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "岗位解析失败" },
      { status: 400 },
    );
  }
}

function normalizeGeneratedFromBody(value: unknown): JobTargetGeneratedFrom | undefined {
  if (value === "jd-text" || value === "ocr-image") return value;
  return undefined;
}

const VALID_LANGUAGES: ProgrammingLanguage[] = [
  "java",
  "python",
  "go",
  "typescript",
  "javascript",
  "cpp",
  "generic",
];

function normalizeManualLanguage(value: unknown): ProgrammingLanguage | null {
  if (typeof value !== "string") return null;
  if (value === "auto" || value === "") return null;
  return VALID_LANGUAGES.includes(value as ProgrammingLanguage)
    ? (value as ProgrammingLanguage)
    : null;
}
