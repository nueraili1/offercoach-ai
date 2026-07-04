"use client";

import {
  ArrowLeft,
  ArrowRight,
  BookmarkSimple,
  ChatCircleDots,
  Eye,
  Lightning,
  ListChecks,
  WarningCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { LoadingCard } from "@/components/common/loading-card";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { loadJobPack } from "@/lib/client/job-pack-cache";
import type { JobPackQuestion, JobQuestionPack } from "@/lib/job-target/battle-plan";

const typeClass: Record<string, string> = {
  专项: "tag-专项",
  项目: "tag-项目",
  追问: "tag-追问",
  补弱: "tag-补弱",
};

export function JobPackQuestionDetail({
  packId,
  questionId,
}: {
  packId: string;
  questionId: string;
}) {
  const [pack, setPack] = useState<JobQuestionPack | null>(null);
  const [question, setQuestion] = useState<JobPackQuestion | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAnswer, setShowAnswer] = useState(false);

  useEffect(() => {
    const found = loadJobPack(packId);
    if (found) {
      setPack(found);
      const target = found.questions.find((q) => q.id === questionId) ?? null;
      setQuestion(target);
    }
    setLoading(false);
  }, [packId, questionId]);

  if (loading) {
    return <LoadingCard lines={4} />;
  }

  if (!pack || !question) {
    return (
      <div className="empty-state section-card">
        <WarningCircle size={28} color="#d56a5f" />
        <h3>这道题已失效</h3>
        <p>题单可能已过期或被清空，请回到岗位分析重新生成。</p>
        <div className="button-row" style={{ justifyContent: "center", marginTop: 14 }}>
          <Link href="/job-target" className="btn btn-primary">
            <ArrowRight size={18} />
            返回岗位分析
          </Link>
        </div>
      </div>
    );
  }

  const currentIndex = pack.questions.findIndex((q) => q.id === questionId);
  const prevQuestion = currentIndex > 0 ? pack.questions[currentIndex - 1] : null;
  const nextQuestion =
    currentIndex < pack.questions.length - 1 ? pack.questions[currentIndex + 1] : null;

  return (
    <div className="stack">
      <PageHeader
        eyebrow={`${pack.roleTitle} / 第 ${currentIndex + 1} 题`}
        title={question.question}
        subtitle="先想，再看参考答案。"
        action={
          <div className="button-row">
            <Link href="/job-target" className="btn btn-ghost">
              <ArrowLeft size={18} />
              返回岗位分析
            </Link>
            <Link href={`/practice/job-pack/${packId}`} className="btn btn-ghost">
              <ListChecks size={18} />
              返回题单
            </Link>
          </div>
        }
      />

      <section className="section-card question-meta-row">
        <span className={`predicted-tag ${typeClass[question.type] ?? ""}`}>{question.type}</span>
        <span className="tag">难度：{question.difficulty}</span>
        <span className="tag">{pack.direction}</span>
      </section>

      <SectionCard title="为什么会问这题" description="面试官的考察意图。">
        <p className="answer-card-text">{question.whyAsked}</p>
      </SectionCard>

      <SectionCard title="回答结构建议" description="按这个顺序组织答案更稳。">
        <ol className="answer-structure-list">
          {question.answerStructure.map((step, index) => (
            <li className="answer-structure-item" key={index}>
              <span className="risk-marker">{index + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </SectionCard>

      <SectionCard
        title="参考答案"
        description={showAnswer ? "高分示例回答。" : "先自己组织一遍思路，再展开会更像真实练习。"}
      >
        {showAnswer ? (
          <p className="answer-card-text">{question.sampleAnswer}</p>
        ) : (
          <p className="practice-answer-hint">
            先花 30 秒在脑子里组织一遍：结论、背景、方案、结果。想清楚再展开答案。
          </p>
        )}
        <div className="button-row" style={{ marginTop: 14 }}>
          <button className="btn btn-primary" onClick={() => setShowAnswer((current) => !current)}>
            <Eye size={18} />
            {showAnswer ? "收起答案" : "展开参考答案"}
          </button>
          <button className="btn btn-ghost">
            <BookmarkSimple size={18} />
            加入本次岗位题单
          </button>
        </div>
      </SectionCard>

      <SectionCard title="常见追问" description="被追问时这样接。">
        <div className="list">
          {question.followups.map((followup, index) => (
            <div className="list-item" key={index}>
              <strong style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <ChatCircleDots size={18} />
                {followup}
              </strong>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="容易失分点" description="面试官为什么会扣分。">
        <div className="risk-list">
          {question.risks.map((risk, index) => (
            <div className="risk-row" key={index}>
              <span className="risk-marker">{index + 1}</span>
              <div className="risk-body">
                <p className="section-meta" style={{ margin: 0 }}>
                  {risk}
                </p>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      <section className="section-card battle-cta">
        <div className="button-row">
          {prevQuestion ? (
            <Link
              href={`/practice/job-pack/${packId}/${prevQuestion.id}`}
              className="btn btn-ghost"
            >
              <ArrowLeft size={18} />
              上一题
            </Link>
          ) : (
            <Link href={`/practice/job-pack/${packId}`} className="btn btn-ghost">
              <ListChecks size={18} />
              题单
            </Link>
          )}
          <Link
            href={`/interview/session/job-target/live?questionId=${encodeURIComponent(question.id)}&focus=${encodeURIComponent(question.question)}`}
            className="btn btn-secondary"
          >
            <Lightning size={18} />
            围绕这题模拟回答
          </Link>
          {nextQuestion ? (
            <Link
              href={`/practice/job-pack/${packId}/${nextQuestion.id}`}
              className="btn btn-primary"
            >
              下一题
              <ArrowRight size={18} />
            </Link>
          ) : (
            <Link
              href={`/interview/session/job-target/live?questionId=${encodeURIComponent(question.id)}&focus=${encodeURIComponent(question.question)}`}
              className="btn btn-primary"
            >
              <ArrowRight size={18} />
              开始岗位模拟
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
