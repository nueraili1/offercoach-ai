"use client";

import { ArrowRight, WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { LoadingCard } from "@/components/common/loading-card";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { apiClient } from "@/lib/api/client";
import { listCachedReviews } from "@/lib/client/interview-cache";
import { computeAverageScore, computeTopWeakness, mergeReviewHistory } from "@/lib/review/merge-history";
import { ReviewHistoryEntry, ReviewReport } from "@/types";

export function ReviewHistoryView() {
  const [mockHistory, setMockHistory] = useState<ReviewHistoryEntry[]>([]);
  const [cachedReviews, setCachedReviews] = useState<ReviewReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setMockHistory(await apiClient.getReviewHistory());
        setCachedReviews(listCachedReviews());
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "历史记录加载失败");
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  const mergedHistory = useMemo(
    () =>
      cachedReviews.length > 0
        ? mergeReviewHistory([], cachedReviews)
        : mockHistory,
    [mockHistory, cachedReviews],
  );
  const averageScore = useMemo(() => computeAverageScore(mergedHistory), [mergedHistory]);
  const topWeakness = useMemo(() => computeTopWeakness(mergedHistory), [mergedHistory]);

  if (loading) {
    return (
      <div className="stack">
        <LoadingCard lines={3} />
        <LoadingCard lines={3} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty-state section-card">
        <WarningCircle size={28} color="#d56a5f" />
        <h3>复盘历史暂时没加载成功</h3>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="review-history-layout">
      <PageHeader
        eyebrow="我的复盘"
        title="复盘记录"
        subtitle="查看最近表现，决定下一轮练什么。"
      />

      <SectionCard title="最近成绩" description="基于最近练习动态计算。">
        <div className="metric-grid">
          <div className="metric">
            <span className="metric-label">最近平均分</span>
            <div className="metric-value">{averageScore || "—"}</div>
          </div>
          <div className="metric">
            <span className="metric-label">最常失分项</span>
            <div className="metric-value" style={{ fontSize: "1rem" }}>
              {topWeakness || "暂无数据"}
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="历史记录" description="每次点进去都能回到完整复盘。">
        <div className="list">
          {mergedHistory.map((item) => (
            <Link key={item.id} href={`/review/${item.id}`} className="list-item">
              <div className="surface-title-row">
                <strong>{item.scenarioName}</strong>
                <span className="tag">{item.score} 分</span>
              </div>
              <p className="section-meta" style={{ marginBottom: 10 }}>
                {item.completedAt}
              </p>
              <div className="chip-row" style={{ marginBottom: 10 }}>
                {item.focus.map((focus) => (
                  <span key={focus} className="chip">
                    {focus}
                  </span>
                ))}
              </div>
              <span className="tag">
                <ArrowRight size={12} />
                查看复盘
              </span>
            </Link>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="继续练习" description="进入题库补弱。">
        <div className="button-row">
          <Link className="btn btn-secondary" href="/practice?filter=favorite">
            去看收藏题
          </Link>
          <Link className="btn btn-ghost" href="/practice?filter=wrong">
            去练错题
          </Link>
        </div>
      </SectionCard>
    </div>
  );
}
