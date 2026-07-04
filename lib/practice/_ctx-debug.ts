import { practiceQuestions } from "@/lib/mocks/data";
import { buildTodayQuestions } from "@/lib/practice/question-filter";
import type { PracticeRecommendationContext } from "@/lib/practice/recommendation-context";

function debug(ctx: PracticeRecommendationContext, label: string) {
  const result = buildTodayQuestions(practiceQuestions, 10, ctx);
  console.log(`\n=== ${label} ===`);
  console.log(`context: role=${ctx.role}, primaryLanguage=${ctx.primaryLanguage}`);
  console.log(`picked: ${result.length} 道`);
  for (const q of result) {
    console.log(
      `  ${q.id.padEnd(35)} | ${q.role.padEnd(22)} | ${q.questionType.padEnd(14)} | langs=${q.languages.join(",")}`,
    );
  }
  const types = new Set(result.map((q) => q.questionType));
  console.log(`题型数: ${types.size} (${Array.from(types).join(", ")})`);
  console.log(`backend 题数: ${result.filter((q) => q.role === "backend").length}`);
  console.log(`frontend 题数: ${result.filter((q) => q.role === "frontend").length}`);
  console.log(`java 命中: ${result.filter((q) => q.languages.includes("java")).length}`);
  console.log(`typescript 命中: ${result.filter((q) => q.languages.includes("typescript")).length}`);
}

debug({ role: "backend", primaryLanguage: "java", hasContext: true }, "backend + java");
debug({ role: "backend", primaryLanguage: "python", hasContext: true }, "backend + python");
debug({ role: "frontend", primaryLanguage: "typescript", hasContext: true }, "frontend + typescript");
debug({ role: "backend", primaryLanguage: null, hasContext: true }, "only role (backend)");
debug({ role: null, primaryLanguage: "go", hasContext: true }, "only language (go)");
