/**
 * 岗位解析结果归一化
 *
 * 用途:
 * - 让旧缓存(只有基础字段)和新结构(带 technicalKeywords / weakPoints 等)都能正常用
 * - 给 LLM 返回的脏数据兜底,过滤空字符串和无效项
 * - 统一标记 generatedFrom 来源
 */

import { inferPrimaryLanguage, resolvePrimaryLanguage } from "@/lib/language/language-inference";
import type {
  JobTargetGeneratedFrom,
  JobTargetParseResult,
  JobTargetSourceMeta,
  JobTargetWeakPoint,
  LanguageSource,
  ProgrammingLanguage,
} from "@/types";

export interface NormalizeOptions {
  /** 调用方明确指定的来源,优先于默认推断 */
  generatedFrom?: JobTargetGeneratedFrom;
  /** 多语言能力 v1:用户手动选择的主语言(auto 表示自动推断,null 表示未传) */
  manualLanguage?: ProgrammingLanguage | null;
  /** 多语言能力 v1:是否基于 raw input 重新推断语言(默认 true)
   *  如果调用方已经预先推断过,可传 false 跳过 */
  inferLanguageFromInput?: boolean;
}

/**
 * 把任意 JobTargetParseResult(可能来自 LLM、mock、旧缓存)
 * 归一化为带全字段的对象,缺字段填安全默认值。
 */
export function normalizeParseResult(
  raw: JobTargetParseResult,
  options?: NormalizeOptions,
): JobTargetParseResult {
  const technicalKeywords = cleanStringArray(raw.technicalKeywords);
  const engineeringKeywords = cleanStringArray(raw.engineeringKeywords);
  const keywords = cleanStringArray(raw.keywords) ?? [];
  const focusAreas = cleanStringArray(raw.focusAreas) ?? [];
  const practiceTopics = cleanStringArray(raw.practiceTopics) ?? [];

  const weakPoints = cleanWeakPoints(raw.weakPoints);

  const generatedFrom = resolveGeneratedFrom(raw, options?.generatedFrom);

  const sourceMeta: JobTargetSourceMeta | undefined = raw.sourceMeta
    ? {
        ...(typeof raw.sourceMeta.ocrConfidence === "number"
          ? { ocrConfidence: raw.sourceMeta.ocrConfidence }
          : {}),
        ...(typeof raw.sourceMeta.originalTextLength === "number"
          ? { originalTextLength: raw.sourceMeta.originalTextLength }
          : {}),
      }
    : undefined;

  // 多语言能力 v1:推断或合并主语言
  const languageInfo = resolveLanguageInfo(raw, options);

  return {
    company: raw.company ?? "",
    roleTitle: raw.roleTitle ?? "",
    keywords,
    focusAreas,
    suggestedScenarios: raw.suggestedScenarios ?? [],
    practiceTopics,
    isMockFallback: raw.isMockFallback,
    technicalKeywords,
    engineeringKeywords,
    direction: raw.direction ?? "",
    difficultyLevel: raw.difficultyLevel ?? "",
    interviewStyle: raw.interviewStyle ?? "",
    weakPoints,
    generatedFrom,
    sourceMeta,
    primaryLanguage: languageInfo.primary,
    matchedLanguages: languageInfo.matched,
    languageSource: languageInfo.source,
  };
}

/**
 * 计算最终主语言:
 * - 若 raw 已带 primaryLanguage + languageSource=manual,直接用(从缓存恢复)
 * - 否则按 manualLanguage -> inferred -> unknown 优先级合并
 */
function resolveLanguageInfo(
  raw: JobTargetParseResult,
  options?: NormalizeOptions,
): {
  primary: ProgrammingLanguage | null;
  matched: ProgrammingLanguage[];
  source: LanguageSource;
} {
  // 已从缓存恢复的 manual 语言,直接用
  if (raw.languageSource === "manual" && raw.primaryLanguage) {
    const matched = raw.matchedLanguages && raw.matchedLanguages.length > 0
      ? raw.matchedLanguages
      : [raw.primaryLanguage];
    return {
      primary: raw.primaryLanguage,
      matched,
      source: "manual",
    };
  }

  const preference = options?.manualLanguage ?? null;
  const shouldInfer = options?.inferLanguageFromInput !== false;
  // 推断需要 raw input,但 normalize 拿不到原 JD 文本,
  // 由调用方(parse route)用 inferPrimaryLanguage 单独推断后传进来。
  // 这里只看 raw 上是否已经带推断结果(由调用方填入)
  const inferred = shouldInfer ? (raw.primaryLanguage ?? null) : null;

  const { primary, source } = resolvePrimaryLanguage({
    preference,
    inferred,
  });

  const matched = raw.matchedLanguages && raw.matchedLanguages.length > 0
    ? raw.matchedLanguages
    : primary
      ? [primary]
      : [];

  return {
    primary,
    matched,
    source,
  };
}

function cleanStringArray(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function cleanWeakPoints(arr: unknown): JobTargetWeakPoint[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is JobTargetWeakPoint => {
      if (!item || typeof item !== "object") return false;
      const obj = item as { title?: unknown; detail?: unknown };
      return (
        typeof obj.title === "string" &&
        obj.title.trim().length > 0 &&
        typeof obj.detail === "string" &&
        obj.detail.trim().length > 0
      );
    })
    .map((item) => ({
      title: (item.title as string).trim(),
      detail: (item.detail as string).trim(),
    }));
}

function resolveGeneratedFrom(
  raw: JobTargetParseResult,
  explicit?: JobTargetGeneratedFrom,
): JobTargetGeneratedFrom {
  if (explicit) return explicit;
  if (raw.generatedFrom) return raw.generatedFrom;
  if (raw.isMockFallback) return "mock";
  return "jd-text";
}
