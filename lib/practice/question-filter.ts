/**
 * 题库筛选纯函数模块
 *
 * 把"今日 10 题 / 方向 / 难度 / focusTags / 收藏 / 错题"等筛题逻辑收敛到这里,
 * 方便单测,也避免组件里塞一堆 if-else。
 *
 * tags 全部英文 kebab-case,与 lib/mocks/data.ts 的 practiceQuestions.tags 风格一致。
 */

import {
  PracticeDifficulty,
  PracticeQuestion,
  PracticeQuestionType,
  PracticeRole,
  ProgrammingLanguage,
} from "@/types";
import type { PracticeRecommendationContext } from "./recommendation-context";

// ============================================================
// 标签映射:英文 -> 中文(仅 UI 展示用)
// ============================================================

const DIFFICULTY_LABEL: Record<PracticeDifficulty, string> = {
  basic: "基础",
  advanced: "进阶",
  "high-frequency": "高频",
};

const ROLE_LABEL: Record<PracticeRole, string> = {
  backend: "后端",
  frontend: "前端",
  "ai-application": "AI 应用",
  "test-development": "测开",
  "computer-fundamentals": "计算机基础",
};

const QUESTION_TYPE_LABEL: Record<PracticeQuestionType, string> = {
  foundation: "基础题",
  project: "项目题",
  scenario: "场景题",
  troubleshooting: "排障题",
  design: "设计题",
};

export function difficultyLabel(difficulty: PracticeDifficulty): string {
  return DIFFICULTY_LABEL[difficulty] ?? difficulty;
}

export function roleLabel(role: PracticeRole): string {
  return ROLE_LABEL[role] ?? role;
}

export function questionTypeLabel(type: PracticeQuestionType): string {
  return QUESTION_TYPE_LABEL[type] ?? type;
}

// ============================================================
// 排序优先级(数值小优先)
// ============================================================

const DIFFICULTY_PRIORITY: Record<PracticeDifficulty, number> = {
  "high-frequency": 0,
  basic: 1,
  advanced: 2,
};

// 题型优先级:基础题 / 场景题 / 项目题 / 排障题 / 设计题
// 今日推荐优先放基础题和场景题,让用户快速热身
const QUESTION_TYPE_PRIORITY: Record<PracticeQuestionType, number> = {
  foundation: 0,
  scenario: 1,
  project: 2,
  troubleshooting: 3,
  design: 4,
};

// 5 个方向的轮询顺序,保证今日题不偏科
const ROLE_ORDER: PracticeRole[] = [
  "backend",
  "frontend",
  "ai-application",
  "test-development",
  "computer-fundamentals",
];

// ============================================================
// 单维度筛选
// ============================================================

export function filterByRole(questions: PracticeQuestion[], role: PracticeRole): PracticeQuestion[] {
  return questions.filter((q) => q.role === role);
}

export function filterByDifficulty(
  questions: PracticeQuestion[],
  difficulty: PracticeDifficulty,
): PracticeQuestion[] {
  return questions.filter((q) => q.difficulty === difficulty);
}

export function filterByQuestionType(
  questions: PracticeQuestion[],
  type: PracticeQuestionType,
): PracticeQuestion[] {
  return questions.filter((q) => q.questionType === type);
}

/**
 * 按语言筛选。
 * - "all" 返回全部
 * - 指定具体语言(java/python/go/...):命中该语言 OR 命中 generic(通用题对所有语言可见)
 * - "generic" 单独筛选:只返回 languages 包含 generic 的题(不反向带出所有具体语言)
 * - 空结果由调用方兜底(不在本函数内 fallback,保持纯函数)
 */
export function filterByLanguage(
  questions: PracticeQuestion[],
  language: "all" | ProgrammingLanguage,
): PracticeQuestion[] {
  if (language === "all") {
    return questions;
  }
  if (language === "generic") {
    return questions.filter((q) => q.languages.includes("generic"));
  }
  return questions.filter(
    (q) => q.languages.includes(language) || q.languages.includes("generic"),
  );
}

/**
 * focusTags 过滤:任一 tag 命中即返回。
 * 兼容大小写,避免映射层和题库层大小写不一致导致空页面。
 */
export function filterByFocusTags(questions: PracticeQuestion[], tags: string[]): PracticeQuestion[] {
  if (!tags || tags.length === 0) {
    return [];
  }
  const normalized = tags.map((t) => t.toLowerCase());
  return questions.filter((q) => q.tags.some((tag) => normalized.includes(tag.toLowerCase())));
}

export function filterFavorites(questions: PracticeQuestion[], ids: string[]): PracticeQuestion[] {
  if (!ids || ids.length === 0) {
    return [];
  }
  const set = new Set(ids);
  return questions.filter((q) => set.has(q.id));
}

export function filterWrong(questions: PracticeQuestion[], ids: string[]): PracticeQuestion[] {
  if (!ids || ids.length === 0) {
    return [];
  }
  const set = new Set(ids);
  return questions.filter((q) => set.has(q.id));
}

// ============================================================
// 组合筛选:今日 N 题
// ============================================================

/**
 * 构造"今日 N 题"。
 *
 * 无 context:走原逻辑(高频优先 + 5 role 轮询 + 题型分散 + 稳定)。
 * 有 context:在原约束基础上按 role × primaryLanguage 倾斜,
 *  但仍保持题型分散、不重复、稳定、generic 题可补位。
 *
 * @param questions 全量题库
 * @param count 期望题数,默认 10
 * @param context 可选推荐上下文(role + primaryLanguage)
 */
export function buildTodayQuestions(
  questions: PracticeQuestion[],
  count = 10,
  context?: PracticeRecommendationContext,
): PracticeQuestion[] {
  if (questions.length === 0 || count <= 0) {
    return [];
  }

  // 无 context(role 和 primaryLanguage 都没有):走原逻辑(保持向后兼容)
  const hasContext =
    context !== undefined && (context.role !== null || context.primaryLanguage !== null);
  if (!hasContext) {
    return buildTodayQuestionsLegacy(questions, count);
  }

  return buildTodayQuestionsWithContext(questions, count, context);
}

/**
 * 原今日 N 题逻辑(无 context 时使用,保持向后兼容)。
 *
 * 策略:
 * 1. 优先 high-frequency
 * 2. 5 role 轮询,每 role 最多 2 道
 * 3. 同 role 内按题型优先级排序
 * 4. 不足时从剩余题按 difficulty 优先级补足
 * 5. 稳定(不随机)
 */
function buildTodayQuestionsLegacy(
  questions: PracticeQuestion[],
  count: number,
): PracticeQuestion[] {
  // 1. 高频题优先池
  const highFreqPool = questions.filter((q) => q.difficulty === "high-frequency");

  // 2. 按 role 分组
  const groupedByRole: Record<PracticeRole, PracticeQuestion[]> = {
    backend: [],
    frontend: [],
    "ai-application": [],
    "test-development": [],
    "computer-fundamentals": [],
  };
  for (const q of highFreqPool) {
    groupedByRole[q.role].push(q);
  }

  // 3. 每 role 内按题型优先级排序,再按原顺序兜底(稳定)
  for (const role of ROLE_ORDER) {
    groupedByRole[role].sort(
      (a, b) => QUESTION_TYPE_PRIORITY[a.questionType] - QUESTION_TYPE_PRIORITY[b.questionType],
    );
  }

  // 4. 轮询每 role 取 2 道,直到达到 count
  const picked: PracticeQuestion[] = [];
  const pickedIds = new Set<string>();
  const perRoleMax = 2;

  for (const role of ROLE_ORDER) {
    if (picked.length >= count) break;
    const group = groupedByRole[role];
    let taken = 0;
    for (const q of group) {
      if (taken >= perRoleMax) break;
      if (picked.length >= count) break;
      if (pickedIds.has(q.id)) continue;
      picked.push(q);
      pickedIds.add(q.id);
      taken++;
    }
  }

  // 5. 高频不足时,从剩余题按 (difficulty 优先级, 原顺序) 补足
  if (picked.length < count) {
    const remaining = questions
      .filter((q) => !pickedIds.has(q.id))
      .sort((a, b) => DIFFICULTY_PRIORITY[a.difficulty] - DIFFICULTY_PRIORITY[b.difficulty]);
    for (const q of remaining) {
      if (picked.length >= count) break;
      picked.push(q);
      pickedIds.add(q.id);
    }
  }

  return picked;
}

/**
 * 带 context 的今日 N 题逻辑。
 *
 * 策略(在原高频 + 稳定约束基础上加倾斜):
 * 1. 按 role × language 命中度把【全部题】分 6 个桶(不只 high-freq,保证 role 题量):
 *    a. role 命中 + 语言命中(非 generic)
 *    b. role 命中 + generic
 *    c. role 命中 + 不命中语言
 *    d. role 不命中 + 语言命中(非 generic)
 *    e. role 不命中 + generic
 *    f. role 不命中 + 不命中语言
 * 2. 每桶内稳定排序:high-freq 优先 → 题型优先级(foundation 优先)→ 难度优先级 → 原序
 * 3. 分两阶段取题(避免轮询导致 role 题被稀释):
 *    阶段 1:role 命中桶(A/B/C)优先,取够 count 的 70%(如 7 道)
 *    阶段 2:跨 role 桶(D/E/F)补足剩余 30%(如 3 道)
 * 4. 每题型最多 maxPerType 道(避免 10 道全是 foundation)
 * 5. 桶不足时放宽 maxPerType,重新从所有桶按优先级补足
 * 6. 仍不足时按 difficulty 优先级兜底
 */
function buildTodayQuestionsWithContext(
  questions: PracticeQuestion[],
  count: number,
  context: PracticeRecommendationContext,
): PracticeQuestion[] {
  if (questions.length === 0 || count <= 0) {
    return [];
  }

  // 1. 按 role × language 命中度分 6 个桶(全部题,不只是 high-freq)
  const bucketA: PracticeQuestion[] = []; // role+lang(非 generic)
  const bucketB: PracticeQuestion[] = []; // role+generic
  const bucketC: PracticeQuestion[] = []; // role+不命中语言
  const bucketD: PracticeQuestion[] = []; // !role+lang(非 generic)
  const bucketE: PracticeQuestion[] = []; // !role+generic
  const bucketF: PracticeQuestion[] = []; // !role+不命中语言

  for (const q of questions) {
    const roleMatch = context.role !== null && q.role === context.role;
    const langMatch =
      context.primaryLanguage !== null && q.languages.includes(context.primaryLanguage);
    const genericMatch = q.languages.includes("generic");

    if (roleMatch && langMatch) bucketA.push(q);
    else if (roleMatch && genericMatch) bucketB.push(q);
    else if (roleMatch) bucketC.push(q);
    else if (langMatch) bucketD.push(q);
    else if (genericMatch) bucketE.push(q);
    else bucketF.push(q);
  }

  // 2. 每桶内稳定排序:high-freq 优先 → 题型优先级 → 难度优先级 → 原序
  const sortByRelevance = (arr: PracticeQuestion[]): PracticeQuestion[] =>
    arr
      .map((q, idx) => ({ q, idx }))
      .sort((a, b) => {
        const aHF = a.q.difficulty === "high-frequency" ? 0 : 1;
        const bHF = b.q.difficulty === "high-frequency" ? 0 : 1;
        if (aHF !== bHF) return aHF - bHF;
        const aType = QUESTION_TYPE_PRIORITY[a.q.questionType];
        const bType = QUESTION_TYPE_PRIORITY[b.q.questionType];
        if (aType !== bType) return aType - bType;
        const aDiff = DIFFICULTY_PRIORITY[a.q.difficulty];
        const bDiff = DIFFICULTY_PRIORITY[b.q.difficulty];
        if (aDiff !== bDiff) return aDiff - bDiff;
        return a.idx - b.idx;
      })
      .map((x) => x.q);

  const buckets = [
    sortByRelevance(bucketA),
    sortByRelevance(bucketB),
    sortByRelevance(bucketC),
    sortByRelevance(bucketD),
    sortByRelevance(bucketE),
    sortByRelevance(bucketF),
  ];
  const cursors = buckets.map(() => 0);

  const picked: PracticeQuestion[] = [];
  const pickedIds = new Set<string>();
  const typeCount: Record<PracticeQuestionType, number> = {
    foundation: 0,
    project: 0,
    scenario: 0,
    troubleshooting: 0,
    design: 0,
  };
  // 单题型上限:ceil(count/2),保证至少 2 种题型
  const maxPerType = Math.max(2, Math.ceil(count / 2));

  // 3. 从指定桶集合轮询取题(尊重 maxPerType)
  const pickFromBuckets = (bucketIndices: number[], targetCount: number) => {
    let advanced = true;
    while (picked.length < targetCount && advanced) {
      advanced = false;
      for (const idx of bucketIndices) {
        const bucket = buckets[idx];
        while (cursors[idx] < bucket.length) {
          const q = bucket[cursors[idx]];
          cursors[idx]++;
          if (pickedIds.has(q.id)) continue;
          if (typeCount[q.questionType] >= maxPerType) continue;
          picked.push(q);
          pickedIds.add(q.id);
          typeCount[q.questionType]++;
          advanced = true;
          break;
        }
        if (picked.length >= targetCount) break;
      }
    }
  };

  // 阶段 1:role 命中桶(A/B/C)优先,目标取够 count 的 70%
  if (context.role !== null) {
    const phase1Target = Math.max(1, Math.ceil(count * 0.7));
    pickFromBuckets([0, 1, 2], phase1Target);
  }

  // 阶段 2:跨 role 桶(D/E/F)补足到 count
  if (picked.length < count) {
    pickFromBuckets([3, 4, 5], count);
  }

  // 4. 放宽 maxPerType,重新从所有桶按优先级补足(优先补 role 桶)
  if (picked.length < count) {
    const relaxedMax = count;
    for (const idx of [0, 1, 2, 3, 4, 5]) {
      const bucket = buckets[idx];
      for (const q of bucket) {
        if (picked.length >= count) break;
        if (pickedIds.has(q.id)) continue;
        if (typeCount[q.questionType] >= relaxedMax) continue;
        picked.push(q);
        pickedIds.add(q.id);
        typeCount[q.questionType]++;
      }
      if (picked.length >= count) break;
    }
  }

  // 5. 最终兜底:按难度优先级补足(不限制桶/题型)
  if (picked.length < count) {
    const remaining = questions
      .filter((q) => !pickedIds.has(q.id))
      .sort((a, b) => DIFFICULTY_PRIORITY[a.difficulty] - DIFFICULTY_PRIORITY[b.difficulty]);
    for (const q of remaining) {
      if (picked.length >= count) break;
      picked.push(q);
      pickedIds.add(q.id);
    }
  }

  return picked;
}

// ============================================================
// 语言相关度排序:用于 focusTags 命中后二次排序,让命中 primaryLanguage 的题优先
// ============================================================

/**
 * 按 primaryLanguage 相关度稳定排序。
 *
 * 优先级:
 * 1. 命中 primaryLanguage(包括多语言题)
 * 2. generic(通用题对所有语言可见,排第二)
 * 3. 其他语言
 *
 * language=null 时保持原顺序(不倾斜)。
 * 稳定排序:同优先级保持原顺序。
 */
export function sortByLanguageRelevance(
  questions: PracticeQuestion[],
  language: ProgrammingLanguage | null,
): PracticeQuestion[] {
  if (!language) {
    return questions.slice();
  }

  const priority = (q: PracticeQuestion): number => {
    if (q.languages.includes(language)) return 0;
    if (q.languages.includes("generic")) return 1;
    return 2;
  };

  // 稳定排序:同优先级按原 idx 升序
  return questions
    .map((q, idx) => ({ q, idx }))
    .sort((a, b) => priority(a.q) - priority(b.q) || a.idx - b.idx)
    .map((x) => x.q);
}
