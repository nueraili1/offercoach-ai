"use client";

import { BookmarkSimple, ChatCircleDots, Eye, WarningCircle, XCircle } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import Link from "next/link";

import { LoadingCard } from "@/components/common/loading-card";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { apiClient } from "@/lib/api/client";
import { isFavorite, isWrong, toggleFavorite, toggleWrong } from "@/lib/client/practice-cache";
import { languageLabel } from "@/lib/language/language-label";
import { difficultyLabel, questionTypeLabel, roleLabel } from "@/lib/practice/question-filter";
import { PracticeQuestion } from "@/types";

export function PracticeQuestionDetail({ questionId }: { questionId: string }) {
  const [question, setQuestion] = useState<PracticeQuestion | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [favorite, setFavorite] = useState(false);
  const [wrong, setWrong] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setQuestion(await apiClient.getPracticeQuestion(questionId));
        setFavorite(isFavorite(questionId));
        setWrong(isWrong(questionId));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "题目加载失败");
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [questionId]);

  if (loading) {
    return <LoadingCard lines={4} />;
  }

  if (error || !question) {
    return (
      <div className="empty-state section-card">
        <WarningCircle size={28} color="#d56a5f" />
        <h3>这道题暂时没有打开成功</h3>
        <p>{error ?? "请稍后再试。"}</p>
        <div className="button-row">
          <Link href="/practice" className="btn btn-ghost">
            返回题库
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="stack practice-question-detail">
      <PageHeader eyebrow={question.category} title={question.title} subtitle="先想，再看参考答案。" />

      <SectionCard title="题目标签" description="用于快速定位考点。">
        <div className="chip-row">
          <span className="chip">{roleLabel(question.role)}</span>
          <span className="chip">{questionTypeLabel(question.questionType)}</span>
          <span className="chip">{difficultyLabel(question.difficulty)}</span>
          {question.tags.map((tag) => (
            <span className="chip" key={tag}>
              {tag}
            </span>
          ))}
        </div>
        {/* 多语言能力 v1:展示题目适用的主语言 */}
        {question.languages && question.languages.length > 0 ? (
          <div
            className="chip-row language-chip-row"
            style={{ marginTop: 8, flexWrap: "wrap", gap: 6, alignItems: "center" }}
          >
            <span className="muted" style={{ fontSize: "0.75rem" }}>
              适用语言:
            </span>
            {question.languages.map((lang) => (
              <span
                className="chip language-chip"
                key={lang}
                style={{
                  background: lang === "generic" ? "transparent" : "#2f6b46",
                  color: lang === "generic" ? "inherit" : "#fff",
                  borderColor: lang === "generic" ? "var(--border, #e5e7eb)" : "#2f6b46",
                  fontSize: "0.72rem",
                }}
              >
                {languageLabel(lang)}
              </span>
            ))}
          </div>
        ) : null}
      </SectionCard>

      <SectionCard
        title="参考答案"
        description={showAnswer ? "参考表达。" : "先自己组织一遍思路，再展开会更像真实练习。"}
      >
        {showAnswer ? (
          <p className="practice-answer-text">{question.answer}</p>
        ) : (
          <p className="practice-answer-hint">
            先花 30 秒在脑子里组织一遍：结论、背景、方案、结果。想清楚再展开答案。
          </p>
        )}
        <div className="button-row" style={{ marginTop: 14 }}>
          <button className="btn btn-primary" onClick={() => setShowAnswer((current) => !current)}>
            <Eye size={18} />
            {showAnswer ? "收起答案" : "查看参考答案"}
          </button>
          <button
            className={favorite ? "btn btn-secondary" : "btn btn-ghost"}
            onClick={() => setFavorite(toggleFavorite(questionId))}
          >
            <BookmarkSimple size={18} />
            {favorite ? "已收藏" : "收藏"}
          </button>
          <button
            className={wrong ? "btn btn-secondary" : "btn btn-ghost"}
            onClick={() => setWrong(toggleWrong(questionId))}
          >
            {wrong ? <XCircle size={18} /> : <WarningCircle size={18} />}
            {wrong ? "已加入错题本" : "加入错题本"}
          </button>
        </div>
      </SectionCard>

      <SectionCard title="常见追问" description="继续往下练。">
        <div className="list">
          {question.followups.map((followup) => (
            <div className="list-item" key={followup}>
              <strong style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <ChatCircleDots size={18} />
                {followup}
              </strong>
            </div>
          ))}
        </div>
        <div className="button-row" style={{ marginTop: 14 }}>
          <Link href="/practice" className="btn btn-ghost">
            返回题库
          </Link>
        </div>
      </SectionCard>
    </div>
  );
}
