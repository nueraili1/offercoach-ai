"use client";

import {
  ArrowRight,
  BracketsCurly,
  BugBeetle,
  ChartBar,
  Cpu,
  Database,
  FileText,
  Lightning,
  WarningCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { LoadingCard } from "@/components/common/loading-card";
import { SectionCard } from "@/components/common/section-card";
import { apiClient } from "@/lib/api/client";
import { listCachedReviews } from "@/lib/client/interview-cache";
import { computeAverageScore, mergeReviewHistory } from "@/lib/review/merge-history";
import { InterviewScenario, ReviewHistoryEntry, ReviewReport } from "@/types";
import { QuickStartPanel } from "./quick-start-panel";

const iconMap = {
  "backend-intern": Database,
  "frontend-intern": BracketsCurly,
  "test-development": BugBeetle,
  "ai-application": Cpu,
  "resume-simulation": FileText,
  "general-interview": Lightning,
};

export function HomeDashboard() {
  const [scenarios, setScenarios] = useState<InterviewScenario[]>([]);
  const [mockReviews, setMockReviews] = useState<ReviewHistoryEntry[]>([]);
  const [cachedReviews, setCachedReviews] = useState<ReviewReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [scenarioData, reviewData] = await Promise.all([
          apiClient.getScenarios(),
          apiClient.getReviewHistory(),
        ]);
        setScenarios(scenarioData);
        setMockReviews(reviewData);
        setCachedReviews(listCachedReviews());
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "加载首页失败");
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  const mergedReviews = useMemo(
    () =>
      cachedReviews.length > 0
        ? mergeReviewHistory([], cachedReviews)
        : mockReviews,
    [mockReviews, cachedReviews],
  );
  const latestReview = mergedReviews[0];
  const averageScore = useMemo(() => computeAverageScore(mergedReviews), [mergedReviews]);
  const highlightedScenarios = useMemo(() => scenarios.slice(0, 5), [scenarios]);

  if (loading) {
    return (
      <div className="stack">
        <LoadingCard lines={4} />
        <LoadingCard lines={3} />
        <LoadingCard lines={3} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty-state section-card">
        <WarningCircle size={28} color="#d56a5f" />
        <h3>首页暂时没有成功加载</h3>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="home-grid">
      <QuickStartPanel latestReview={latestReview} />

      <div className="desktop-panel">
        <SectionCard
          title="面试场景"
          description="选择当前投递方向。"
          action={<Link href="/interview/scenarios" className="tag">更多</Link>}
        >
          <div className="list">
            {highlightedScenarios.map((scenario) => {
              const Icon = iconMap[scenario.id];
              return (
                <Link key={scenario.id} href={`/interview/scenarios?pick=${scenario.id}`} className="list-item">
                  <div className="surface-title-row">
                    <div>
                      <strong style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Icon size={18} />
                        {scenario.name}
                      </strong>
                      <p className="section-meta">{scenario.description}</p>
                    </div>
                    <span className="tag">{scenario.durationMinutes} 分钟</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard title="今天可做" description="建议先导入 JD，再开始专项模拟或针对性练题。">
          <div className="metric-grid">
            <Link href="/practice" className="metric">
              <span className="metric-label">题库</span>
              <div className="metric-value">今日 10 题</div>
            </Link>
            <Link href="/job-target" className="metric">
              <span className="metric-label">岗位</span>
              <div className="metric-value">导入 JD 分析</div>
            </Link>
          </div>
        </SectionCard>

        {latestReview ? (
          <SectionCard
            title="最近复盘"
            description={`${latestReview.scenarioName} · ${latestReview.completedAt}`}
            action={
              <Link href={`/review/${latestReview.id}`} className="tag">
                <ArrowRight size={14} />
                查看
              </Link>
            }
          >
            <div className="metric-grid">
              <div className="metric">
                <span className="metric-label">本次分数</span>
                <div className="metric-value">{latestReview.score}</div>
              </div>
              <div className="metric">
                <span className="metric-label">最近平均</span>
                <div className="metric-value">{averageScore || "—"}</div>
              </div>
              <div className="metric">
                <span className="metric-label">下次重点</span>
                <div className="metric-value" style={{ fontSize: "1rem" }}>
                  {latestReview.focus[0]}
                </div>
              </div>
            </div>
            <div className="chip-row" style={{ marginTop: 14 }}>
              {latestReview.focus.map((item) => (
                <span className="chip" key={item}>
                  <ChartBar size={14} />
                  {item}
                </span>
              ))}
            </div>
          </SectionCard>
        ) : (
          <SectionCard title="首次练习" description="建议先完成一轮综合面试。">
            <div className="empty-state" style={{ padding: 0 }}>
              <h3>还没有记录</h3>
              <p>建议从综合面试开始。</p>
            </div>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
