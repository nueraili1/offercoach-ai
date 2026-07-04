/**
 * 主语言标签映射 + 选项常量(UI 展示用)
 *
 * 数据层保持英文字面量(ProgrammingLanguage),
 * UI 展示时通过本模块映射成中文。
 */

import type { LanguagePreference, ProgrammingLanguage } from "@/types";

/** 主语言中文标签 */
const LANGUAGE_LABEL: Record<ProgrammingLanguage, string> = {
  java: "Java",
  python: "Python",
  go: "Go",
  typescript: "TypeScript",
  javascript: "JavaScript",
  cpp: "C++",
  generic: "通用",
};

/** 主语言中文标签(带描述,用于下拉选项) */
const LANGUAGE_OPTION: Record<ProgrammingLanguage, string> = {
  java: "Java",
  python: "Python",
  go: "Go",
  typescript: "TypeScript",
  javascript: "JavaScript",
  cpp: "C++",
  generic: "通用",
};

/** 把 ProgrammingLanguage 映射成中文展示 */
export function languageLabel(lang: ProgrammingLanguage | null | undefined): string {
  if (!lang) return "未指定";
  return LANGUAGE_LABEL[lang] ?? lang;
}

/** 把 LanguagePreference 映射成中文展示(auto -> 自动识别) */
export function languagePreferenceLabel(pref: LanguagePreference): string {
  if (pref === "auto") return "自动识别";
  return LANGUAGE_LABEL[pref] ?? pref;
}

/** UI 选择器可选值:auto + 6 种主流语言 */
export const LANGUAGE_PREFERENCE_OPTIONS: { value: LanguagePreference; label: string }[] = [
  { value: "auto", label: "自动识别" },
  { value: "java", label: LANGUAGE_OPTION.java },
  { value: "python", label: LANGUAGE_OPTION.python },
  { value: "go", label: LANGUAGE_OPTION.go },
  { value: "typescript", label: LANGUAGE_OPTION.typescript },
  { value: "javascript", label: LANGUAGE_OPTION.javascript },
  { value: "cpp", label: LANGUAGE_OPTION.cpp },
];

/** 题库筛选可选值:"all" + 6 种语言(不含 generic,generic 题会在对应方向筛选时自动命中) */
export const PRACTICE_LANGUAGE_FILTER_OPTIONS: { value: "all" | ProgrammingLanguage; label: string }[] = [
  { value: "all", label: "不限" },
  { value: "java", label: LANGUAGE_OPTION.java },
  { value: "python", label: LANGUAGE_OPTION.python },
  { value: "go", label: LANGUAGE_OPTION.go },
  { value: "typescript", label: LANGUAGE_OPTION.typescript },
  { value: "javascript", label: LANGUAGE_OPTION.javascript },
  { value: "cpp", label: LANGUAGE_OPTION.cpp },
];
