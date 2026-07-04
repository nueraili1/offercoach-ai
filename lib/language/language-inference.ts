/**
 * JD 主语言推断(纯函数)
 *
 * 根据 JD 文本关键词推断主语言。
 * - 命中 java / spring / mybatis / jvm 等 -> java
 * - 命中 python / django / flask / fastapi 等 -> python
 * - 命中 go / golang / gin / gorm / goroutine 等 -> go
 * - 命中 typescript / ts + react 等 -> typescript
 * - 命中 javascript / js / node / express 等 -> javascript
 * - 命中 c++ / cpp / stl 等 -> cpp
 * - 都不明确 -> null
 *
 * 多语言同时命中时按固定优先级返回 primary + matched 列表。
 * 优先级:java > python > go > typescript > javascript > cpp
 * (按常见度排序,具体场景如有冲突由调用方手动覆盖)
 */

import type { LanguagePreference, ProgrammingLanguage } from "@/types";

interface LanguageRule {
  lang: ProgrammingLanguage;
  keywords: string[];
  /** 单词边界正则(避免 "ai" 误命中 "available" 之类) */
  wordRegex?: RegExp[];
}

const RULES: LanguageRule[] = [
  {
    lang: "java",
    keywords: ["java", "spring", "spring boot", "spring-boot", "mybatis", "jvm", "maven", "gradle"],
    wordRegex: [/\bjava\b/i, /\bjvm\b/i],
  },
  {
    lang: "python",
    keywords: ["python", "django", "flask", "fastapi", "celery", "pandas", "numpy", "pytest", "asyncio"],
  },
  {
    lang: "go",
    // 短词 "go" / "gin" 不放 keywords,避免 includes("go") 命中 "going"/"good"、
    // includes("gin") 命中 "begin"/"engine"。这些短词只走 wordRegex(词边界)。
    keywords: ["golang", "goroutine", "channel", "gorm"],
    wordRegex: [/\bgo\b/i, /\bgolang\b/i, /\bgin\b/i, /\bgorm\b/i],
  },
  {
    lang: "typescript",
    keywords: ["typescript", "ts ", "ts,", "ts.", "ts/", "react + ts", "next.js + ts", "tsx"],
    wordRegex: [/\btypescript\b/i, /\btsx?\b/i],
  },
  {
    lang: "javascript",
    keywords: ["javascript", "js ", "js,", "js.", "js/", "node.js", "node", "express", "koa", "nuxt", "vue", "next.js"],
    wordRegex: [/\bjavascript\b/i, /\bnode\.?js\b/i, /\bexpress\b/i, /\bkoa\b/i, /\bvue\b/i],
  },
  {
    lang: "cpp",
    keywords: ["c++", "cpp", "stl", "boost", "qt", "mfc"],
    wordRegex: [/\bc\+\+\b/i, /\bcpp\b/i, /\bstl\b/i],
  },
];

export interface InferResult {
  /** 推断出的主语言(优先级最高的),未命中返回 null */
  primary: ProgrammingLanguage | null;
  /** 所有命中的语言(按优先级排序) */
  matched: ProgrammingLanguage[];
}

/**
 * 从 JD 文本推断主语言。
 *
 * @param input JD 原文(任意长度)
 * @returns 推断结果,primary 为 null 表示未识别
 */
export function inferPrimaryLanguage(input: string): InferResult {
  if (!input || typeof input !== "string") {
    return { primary: null, matched: [] };
  }

  const normalized = input.toLowerCase();
  const matched: ProgrammingLanguage[] = [];

  for (const rule of RULES) {
    const isHit = matchRule(normalized, rule);
    if (isHit) {
      matched.push(rule.lang);
    }
  }

  if (matched.length === 0) {
    return { primary: null, matched: [] };
  }

  return {
    primary: matched[0], // RULES 已按优先级排序
    matched,
  };
}

function matchRule(normalized: string, rule: LanguageRule): boolean {
  // 优先用 wordRegex(更精确)
  if (rule.wordRegex && rule.wordRegex.length > 0) {
    for (const re of rule.wordRegex) {
      if (re.test(normalized)) {
        return true;
      }
    }
  }
  // 兜底用 includes(关键词列表)
  for (const kw of rule.keywords) {
    if (normalized.includes(kw)) {
      return true;
    }
  }
  return false;
}

/**
 * 解析最终主语言:手动覆盖优先于推断。
 *
 * 优先级:
 * 1. 用户手动选择(非 auto)
 * 2. JD 推断
 * 3. null(未知)
 */
export function resolvePrimaryLanguage(params: {
  preference: LanguagePreference | null | undefined;
  inferred: ProgrammingLanguage | null;
}): {
  primary: ProgrammingLanguage | null;
  source: "manual" | "inferred" | "unknown";
} {
  if (params.preference && params.preference !== "generic" && params.preference !== "auto") {
    return { primary: params.preference, source: "manual" };
  }
  if (params.inferred) {
    return { primary: params.inferred, source: "inferred" };
  }
  return { primary: null, source: "unknown" };
}
