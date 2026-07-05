"use client";

import { ArrowRight, Briefcase, ChatTeardropText, Lightning } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { apiClient } from "@/lib/api/client";
import { ReviewHistoryEntry } from "@/types";

export function QuickStartPanel({ latestReview }: { latestReview?: ReviewHistoryEntry }) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  async function handleQuickStart() {
    try {
      setStarting(true);
      setStartError(null);
      const session = await apiClient.createSession({ scenarioId: "general-interview" });
      router.push(`/interview/session/${session.id}?scenario=${session.scenarioId}`);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : "创建会话失败，请稍后再试");
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="hero-card">
      <span className="page-eyebrow">今日练习</span>
      <h1 className="page-title" style={{ marginTop: 12 }}>
        面试工作台
      </h1>
      <p className="page-subtitle">
        开始一轮面试，完成后查看复盘和补弱题目。
      </p>
      <div className="metric-grid" style={{ marginTop: 18 }}>
        <div className="metric">
          <span className="metric-label">今日建议</span>
          <div className="metric-value">20 分钟</div>
        </div>
        <div className="metric">
          <span className="metric-label">最近成绩</span>
          <div className="metric-value">{latestReview ? `${latestReview.score} 分` : "暂无记录"}</div>
        </div>
      </div>
      <div className="button-row" style={{ marginTop: 18 }}>
        <button className="btn btn-primary" onClick={handleQuickStart} disabled={starting}>
          <Lightning size={18} weight="fill" />
          {starting ? "正在进入..." : "开始练习"}
        </button>
        <Link className="btn btn-secondary" href="/job-target">
          <Briefcase size={18} />
          岗位导入 / JD分析
        </Link>
      </div>
      <p className="section-meta" style={{ marginTop: 10 }}>
        建议先导入 JD，再开始专项模拟，系统会按岗位方向和主语言定制题目。
      </p>
      <div className="button-row" style={{ marginTop: 12 }}>
        <Link className="btn btn-ghost" href="/practice">
          <ChatTeardropText size={18} />
          练习题库
        </Link>
        {latestReview ? (
          <Link className="btn btn-ghost" href={`/review/${latestReview.id}`}>
            <ArrowRight size={18} />
            上次复盘
          </Link>
        ) : null}
      </div>
      {startError ? (
        <p className="section-meta" style={{ marginTop: 12, color: "#d56a5f" }}>
          {startError}
        </p>
      ) : null}
      <div
        className="chip-row"
        style={{ marginTop: 14, alignItems: "center" }}
        aria-label="练习路径提示"
      >
        <span className="tag">练习路径</span>
        <span className="section-meta">
          3 步跑完整流程：开始练习 → 回答问题 → 查看复盘
        </span>
      </div>
    </div>
  );
}
