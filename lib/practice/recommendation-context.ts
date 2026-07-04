/**
 * 题库推荐上下文 v1
 *
 * 把"当前岗位缓存 -> 推荐上下文"做成纯函数,方便单测,也避免 UI 组件塞满缓存读取逻辑。
 *
 * 推荐优先级:
 * 1. role + primaryLanguage 都有 -> 最强约束
 * 2. 只有 role -> 不按语言倾斜
 * 3. 只有 primaryLanguage -> 跨 role 按语言倾斜
 * 4. 都没有 -> 退回通用 today 10 questions 逻辑
 */

import type { PersistedJobTargetAnalysis } from "@/lib/client/job-target-cache";
import type { PracticeRole, ProgrammingLanguage } from "@/types";

// ============================================================
// 类型定义
// ============================================================

export interface PracticeRecommendationContext {
  /** 当前岗位方向(英文字面量),无法识别时为 null */
  role: PracticeRole | null;
  /** 当前主语言,未指定时为 null */
  primaryLanguage: ProgrammingLanguage | null;
  /** 是否有任何上下文(role 或 primaryLanguage 至少有一个) */
  hasContext: boolean;
}

// ============================================================
// 中文 direction -> 英文 PracticeRole 映射
// ============================================================

/**
 * 把岗位解析里的中文 direction 映射成 PracticeRole 英文字面量。
 * "综合" / "其他" / 未知方向不强映射,返回 null。
 *
 * 与 lib/practice/question-filter.ts 的 ROLE_LABEL 是反向映射。
 */
export function mapDirectionToRole(direction: string | undefined | null): PracticeRole | null {
  if (!direction) {
    return null;
  }
  // 规范化:去首尾空格 + 全角空格 + 大小写不敏感
  const normalized = direction
    .trim()
    .replace(/\s+/g, "")
    .toLowerCase();

  if (!normalized) {
    return null;
  }

  // 后端
  if (normalized === "后端" || normalized === "backend") {
    return "backend";
  }
  // 前端
  if (normalized === "前端" || normalized === "frontend") {
    return "frontend";
  }
  // AI 应用(支持各种变体)
  if (
    normalized === "ai应用" ||
    normalized === "ai-application" ||
    normalized === "aiapplication" ||
    normalized === "ai应用开发" ||
    normalized === "ai开发"
  ) {
    return "ai-application";
  }
  // 测开
  if (
    normalized === "测开" ||
    normalized === "测试开发" ||
    normalized === "test-development" ||
    normalized === "测试"
  ) {
    return "test-development";
  }
  // 计算机基础
  if (
    normalized === "计算机基础" ||
    normalized === "computer-fundamentals" ||
    normalized === "基础"
  ) {
    return "computer-fundamentals";
  }

  // 综合 / 其他 / 未知 -> null(不强映射)
  return null;
}

// ============================================================
// 从缓存构造推荐上下文
// ============================================================

/**
 * 从 PersistedJobTargetAnalysis 提取推荐上下文。
 *
 * 主语言优先级:
 * 1. manualLanguage(用户手动选)非 auto / 非 generic / 非 null 时,覆盖推断结果
 * 2. 否则用 result.primaryLanguage(可能是 LLM 推断的)
 *
 * @param cache 岗位分析缓存,null / undefined 时返回空 context
 */
export function buildRecommendationContextFromCache(
  cache: PersistedJobTargetAnalysis | null | undefined,
): PracticeRecommendationContext {
  if (!cache || !cache.result) {
    return { role: null, primaryLanguage: null, hasContext: false };
  }

  const role = mapDirectionToRole(cache.result.direction);

  // 主语言:manualLanguage 优先(auto / generic / null 退回推断)
  let primaryLanguage: ProgrammingLanguage | null = cache.result.primaryLanguage ?? null;
  const manual = cache.manualLanguage;
  if (manual && manual !== "auto" && manual !== "generic") {
    primaryLanguage = manual;
  }

  const hasContext = role !== null || primaryLanguage !== null;

  return { role, primaryLanguage, hasContext };
}

/**
 * 空 context 常量,UI 在缓存未命中时直接复用,避免重复构造。
 */
export const EMPTY_CONTEXT: PracticeRecommendationContext = {
  role: null,
  primaryLanguage: null,
  hasContext: false,
};
