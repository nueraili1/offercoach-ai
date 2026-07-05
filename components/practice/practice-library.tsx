"use client";

import { BookmarkSimple, Lightning, MagnifyingGlass, WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { LoadingCard } from "@/components/common/loading-card";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { apiClient } from "@/lib/api/client";
import { loadJobTargetAnalysis } from "@/lib/client/job-target-cache";
import { getFavorites, getWrongQuestions } from "@/lib/client/practice-cache";
import { languageLabel, PRACTICE_LANGUAGE_FILTER_OPTIONS } from "@/lib/language/language-label";
import {
  buildRecommendationContextFromCache,
  EMPTY_CONTEXT,
  type PracticeRecommendationContext,
} from "@/lib/practice/recommendation-context";
import {
  buildTodayQuestions,
  difficultyLabel,
  filterByDifficulty,
  filterByFocusTags,
  filterByLanguage,
  filterByRole,
  filterFavorites,
  filterWrong,
  roleLabel,
  sortByLanguageRelevance,
} from "@/lib/practice/question-filter";
import { getFallbackTags } from "@/lib/practice/focus-mapping";
import { PracticeQuestion, ProgrammingLanguage } from "@/types";

const filters = [
  { key: "all", label: "今日 10 题" },
  { key: "高频", label: "高频题" },
  { key: "后端", label: "后端专项题" },
  { key: "favorite", label: "收藏题" },
  { key: "wrong", label: "错题重练" },
];

export function PracticeLibrary() {
  const searchParams = useSearchParams();
  const focusTagsParam = searchParams.get("focusTags");
  const filterParam = searchParams.get("filter");
  const focusTags = useMemo(
    () =>
      (focusTagsParam ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [focusTagsParam],
  );

  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const validKeys = ["all", "高频", "后端", "favorite", "wrong"];
  const [filter, setFilter] = useState<string>(validKeys.includes(filterParam ?? "") ? (filterParam as string) : "all");
  // 多语言能力 v1:语言筛选,默认 "all"(不限)
  const [languageFilter, setLanguageFilter] = useState<"all" | ProgrammingLanguage>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  // 题库推荐按主语言倾斜 v1:从岗位缓存提取推荐上下文
  const [recommendationContext, setRecommendationContext] = useState<PracticeRecommendationContext>(EMPTY_CONTEXT);

  // URL query filter 变化时同步 state,保证直达链接和刷新后状态正确
  useEffect(() => {
    if (focusTags.length > 0) return; // focusTags 模式优先,不覆盖
    setFilter(validKeys.includes(filterParam ?? "") ? (filterParam as string) : "all");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterParam]);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setQuestions(await apiClient.getPracticeQuestions("all"));
        setFavoriteIds(getFavorites());
        setWrongIds(getWrongQuestions());
        // 题库推荐按主语言倾斜 v1:读取岗位缓存构造推荐上下文
        setRecommendationContext(buildRecommendationContextFromCache(loadJobTargetAnalysis()));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "题库加载失败");
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  const { filtered, focusFallback } = useMemo(() => {
    if (focusTags.length > 0) {
      const matched = filterByFocusTags(questions, focusTags);
      if (matched.length > 0) {
        // 题库推荐按主语言倾斜 v1:focusTags 命中后按主语言相关度排序
        const sorted = sortByLanguageRelevance(matched, recommendationContext.primaryLanguage);
        return { filtered: filterByLanguage(sorted, languageFilter), focusFallback: false };
      }
      // 优雅降级：映射后仍无结果，回退到高频题
      const fallback = filterByFocusTags(questions, getFallbackTags());
      const sortedFallback = sortByLanguageRelevance(fallback, recommendationContext.primaryLanguage);
      const base = sortedFallback.length > 0 ? sortedFallback : buildTodayQuestions(questions, 10, recommendationContext);
      return {
        filtered: filterByLanguage(base, languageFilter),
        focusFallback: true,
      };
    }

    let baseList: PracticeQuestion[];
    if (filter === "all" && languageFilter !== "all") {
      baseList = filterByLanguage(questions, languageFilter);
      return { filtered: baseList, focusFallback: false };
    } else if (filter === "all") {
      // 今日 10 题:传入推荐上下文按 role + primaryLanguage 倾斜
      baseList = buildTodayQuestions(questions, 10, recommendationContext);
    } else if (filter === "高频") {
      baseList = filterByDifficulty(questions, "high-frequency");
    } else if (filter === "favorite") {
      baseList = filterFavorites(questions, favoriteIds);
    } else if (filter === "wrong") {
      baseList = filterWrong(questions, wrongIds);
    } else if (filter === "后端") {
      baseList = filterByRole(questions, "backend");
    } else {
      baseList = buildTodayQuestions(questions, 10, recommendationContext);
    }
    // 多语言能力 v1:统一在最后按语言过滤
    return { filtered: filterByLanguage(baseList, languageFilter), focusFallback: false };
  }, [filter, focusTags, questions, favoriteIds, wrongIds, languageFilter, recommendationContext]);

  const activeFocus = focusTags.length > 0;
  const isLanguageLibraryMode = !activeFocus && filter === "all" && languageFilter !== "all";
  const activeLanguageLabel = languageFilter === "all" ? "不限" : languageLabel(languageFilter);

  // 题库推荐按主语言倾斜 v1:轻量 UI 提示,只在有推荐上下文时显示
  const recommendationHint = useMemo(() => {
    if (!recommendationContext.hasContext) return null;
    const parts: string[] = [];
    if (recommendationContext.primaryLanguage) {
      parts.push(languageLabel(recommendationContext.primaryLanguage));
    }
    if (recommendationContext.role) {
      parts.push(roleLabel(recommendationContext.role));
    }
    if (parts.length === 0) return null;
    return `已按 ${parts.join(" ")} 优先推荐`;
  }, [recommendationContext]);

  return (
    <div className="practice-layout">
      <PageHeader
        eyebrow="题库练习"
        title="练习题库"
        subtitle={activeFocus ? `按复盘弱项筛选：${focusTags.join("、")}` : "按面试目标整理题目。"}
      />

      {recommendationHint && !isLanguageLibraryMode ? (
        <p
          className="section-meta"
          style={{ fontSize: "0.78rem", color: "var(--muted, #6b7280)", marginBottom: 4 }}
        >
          {recommendationHint}
        </p>
      ) : null}

      {activeFocus ? (
        <SectionCard
          title={focusFallback ? "已为你切到高频题" : "弱项筛选"}
          description={
            focusFallback
              ? "原弱项暂无精确匹配题目，先练高频题保持手感。"
              : "来自上一轮复盘的弱项映射出的题目标签。"
          }
        >
          <div className="chip-row">
            {focusTags.map((focus) => (
              <span className="chip" key={focus}>
                <Lightning size={14} />
                {focus}
              </span>
            ))}
            <Link href="/practice" className="btn btn-ghost">
              清除筛选
            </Link>
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="练习入口" description="按今天的目标开始练习。">
          <div className="chip-row">
            {filters.map((item) => (
              <button
                key={item.key}
                className={`btn ${filter === item.key ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setFilter(item.key)}
              >
                <Lightning size={16} />
                {item.label}
              </button>
            ))}
          </div>
          {/* 多语言能力 v1:轻量语言筛选,默认不限 */}
          <div
            className="chip-row language-filter-row"
            style={{ marginTop: 10, flexWrap: "wrap", gap: 6 }}
            aria-label="按主语言筛选"
          >
            <span className="muted" style={{ fontSize: "0.78rem", alignSelf: "center" }}>
              语言:
            </span>
            {PRACTICE_LANGUAGE_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`chip chip-button ${languageFilter === opt.value ? "chip-button-active" : ""}`}
                onClick={() => setLanguageFilter(opt.value)}
                style={{
                  cursor: "pointer",
                  padding: "3px 10px",
                  background: languageFilter === opt.value ? "#2f6b46" : "transparent",
                  color: languageFilter === opt.value ? "#fff" : "inherit",
                  border:
                    languageFilter === opt.value
                      ? "1px solid #2f6b46"
                      : "1px solid var(--border, #e5e7eb)",
                  borderRadius: 14,
                  fontSize: "0.75rem",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {isLanguageLibraryMode ? (
            <p className="section-meta" style={{ marginTop: 10 }}>
              已切到 {activeLanguageLabel} 全部题目，不再只看今日 10 题。
            </p>
          ) : null}
        </SectionCard>
      )}

      {loading ? (
        <>
          <LoadingCard lines={3} />
          <LoadingCard lines={3} />
        </>
      ) : error ? (
        <div className="empty-state section-card">
          <WarningCircle size={28} color="#d56a5f" />
          <h3>题库没有成功加载</h3>
          <p>{error}</p>
        </div>
      ) : (
        <SectionCard
          title="题目"
          description={
            isLanguageLibraryMode
              ? `当前是 ${activeLanguageLabel} 语言题库，共 ${filtered.length} 道题。`
              : filter === "favorite"
              ? favoriteIds.length === 0
                ? "还没有收藏题，看到想反复练的题先收藏起来。"
                : `共 ${filtered.length} 道收藏题。`
              : filter === "wrong"
                ? wrongIds.length === 0
                  ? "错题本还是空的，在题目详情页加入错题后会出现在这里。"
                  : `共 ${filtered.length} 道错题。`
                : `共 ${filtered.length} 道题。`
          }
        >
          {filtered.length === 0 ? (
            <div className="empty-state">
              <WarningCircle size={28} color="#9ca3af" />
              <h3>
                {languageFilter !== "all"
                  ? "当前语言筛选下没有题目"
                  : "这个分类暂时还没有题目"}
              </h3>
              <p>
                {languageFilter !== "all"
                  ? "试试把语言切回「不限」,或换个分类。"
                  : "换个分类看看，或者先去今日 10 题刷一遍。"}
              </p>
              {languageFilter !== "all" ? (
                <button
                  className="btn btn-ghost"
                  type="button"
                  onClick={() => setLanguageFilter("all")}
                >
                  清除语言筛选
                </button>
              ) : null}
            </div>
          ) : (
            <div className="list">
              {filtered.map((question) => (
                <Link href={`/practice/${question.id}`} className="list-item" key={question.id}>
                  <div className="surface-title-row">
                    <strong>{question.title}</strong>
                    <span className="tag">{difficultyLabel(question.difficulty)}</span>
                  </div>
                  <p className="section-meta" style={{ marginBottom: 12 }}>
                    {question.summary}
                  </p>
                  <div className="chip-row">
                    <span className="chip">
                      <MagnifyingGlass size={14} />
                      {question.category}
                    </span>
                    {question.tags.map((tag) => (
                      <span className="chip" key={tag}>
                        <BookmarkSimple size={14} />
                        {tag}
                      </span>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
