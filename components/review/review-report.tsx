"use client";

import {
  ArrowRight,
  Camera,
  ChartBar,
  Database,
  FileText,
  Target,
  WarningCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { LoadingCard } from "@/components/common/loading-card";
import { PageHeader } from "@/components/common/page-header";
import { RagKnowledgePanel } from "@/components/common/rag-knowledge-panel";
import { SectionCard } from "@/components/common/section-card";
import { apiClient } from "@/lib/api/client";
import { readCachedReview, readCachedSession, saveCachedReview } from "@/lib/client/interview-cache";
import { loadJobTargetAnalysis, loadJobTargetWorkbench } from "@/lib/client/job-target-cache";
import { buildFocusTags } from "@/lib/practice/focus-mapping";
import { buildReviewActionPlan } from "@/lib/review/action-plan";
import { topMissingKnowledgeDocs } from "@/lib/review/review-rag-linking";
import type { RetrievedKnowledgeDoc, ReviewReport, ScenarioId } from "@/types";

const scenarioNameMap: Record<ScenarioId, string> = {
  "backend-intern": "后端实习",
  "frontend-intern": "前端实习",
  "test-development": "测开",
  "ai-application": "大模型应用",
  "resume-simulation": "简历模拟",
  "general-interview": "综合面试",
};

export function ReviewReportView({ reviewId }: { reviewId: string }) {
  const searchParams = useSearchParams();
  const scenario = (searchParams.get("scenario") as ScenarioId | null) ?? "general-interview";
  const scenarioName = useMemo(() => scenarioNameMap[scenario], [scenario]);
  const [report, setReport] = useState<ReviewReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retrievedDocs, setRetrievedDocs] = useState<RetrievedKnowledgeDoc[]>([]);
  const [jobSourceSummary, setJobSourceSummary] = useState<{
    company: string;
    roleTitle: string;
    direction: string;
    inputSource: "jd-text" | "ocr-image";
  } | null>(null);

  useEffect(() => {
    const workbench = loadJobTargetWorkbench();
    if (workbench?.ragContext.retrievedDocs) {
      setRetrievedDocs(workbench.ragContext.retrievedDocs);
    }

    const analysis = loadJobTargetAnalysis();
    if (analysis) {
      setJobSourceSummary({
        company: workbench?.parsed.company ?? analysis.result.company ?? "",
        roleTitle: analysis.result.roleTitle ?? "",
        direction: workbench?.parsed.direction ?? analysis.result.direction ?? "",
        inputSource: analysis.inputSource ?? "jd-text",
      });
    }
  }, []);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError(null);

        const cachedReport = readCachedReview(reviewId);
        if (cachedReport) {
          setReport(cachedReport);
          return;
        }

        if (reviewId.startsWith("live-")) {
          const sessionId = reviewId.replace(/^live-/, "");
          const cachedSession = readCachedSession(sessionId);

          if (!cachedSession?.messages.length) {
            throw new Error("没有找到这轮面试记录，请先完成一轮对话再生成复盘。");
          }

          const generated = await apiClient.generateReview({
            reviewId,
            sessionId,
            scenarioId: scenario,
            messages: cachedSession.messages,
            retrievedDocs: loadJobTargetWorkbench()?.ragContext.retrievedDocs,
          });

          saveCachedReview(generated);
          setReport(generated);
          return;
        }

        setReport(await apiClient.getReview(reviewId));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "复盘加载失败");
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [reviewId, scenario]);

  const focusTags = useMemo(() => {
    if (!report) return [];
    return buildFocusTags([
      ...report.weaknesses,
      ...report.nextFocus,
      ...report.issues.map((i) => i.title),
    ]);
  }, [report]);

  const missingDocs = useMemo(() => {
    if (!report || retrievedDocs.length === 0) return [];
    return topMissingKnowledgeDocs(report, retrievedDocs, 3);
  }, [report, retrievedDocs]);

  const actionPlan = useMemo(() => (report ? buildReviewActionPlan(report) : []), [report]);

  const extraSuggestedAnswers = useMemo(
    () => (report ? report.suggestedAnswers.slice(actionPlan.length).filter((item) => item.question || item.answer) : []),
    [actionPlan.length, report],
  );

  if (loading) {
    return (
      <div className="stack">
        <LoadingCard lines={4} />
        <LoadingCard lines={4} />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="empty-state section-card">
        <WarningCircle size={28} color="#d56a5f" />
        <h3>这份复盘暂时没有成功加载</h3>
        <p>{error ?? "请稍后再试。"}</p>
      </div>
    );
  }

  return (
    <div className="review-layout">
      <PageHeader
        eyebrow={report.scenarioName || scenarioName}
        title={`${report.overallScore} 分`}
        subtitle={report.summary}
        action={<span className="tag">复盘结果</span>}
      />

      {jobSourceSummary ? (
        <section className="section-card review-job-source" aria-label="岗位来源摘要">
          <div className="review-job-source-head">
            <span
              className={`review-job-source-tag ${
                jobSourceSummary.inputSource === "ocr-image" ? "is-ocr" : "is-jd"
              }`}
            >
              {jobSourceSummary.inputSource === "ocr-image" ? <Camera size={14} /> : <FileText size={14} />}
              {jobSourceSummary.inputSource === "ocr-image" ? "来自岗位截图" : "来自岗位描述"}
            </span>
            <span className="muted">本轮复盘基于你导入的目标岗位生成</span>
          </div>
          <div className="review-job-source-body">
            <strong>{jobSourceSummary.roleTitle || "目标岗位"}</strong>
            {jobSourceSummary.company ? <span className="muted">{jobSourceSummary.company}</span> : null}
            {jobSourceSummary.direction ? <span className="tag">{jobSourceSummary.direction}</span> : null}
          </div>
        </section>
      ) : null}

      <SectionCard title="这轮先抓 3 件事" description="先看最影响下一轮表现的动作，不用一次读完整份复盘。">
        <div className="chip-row" style={{ marginBottom: 12 }}>
          <span className="chip">当前总分 {report.overallScore}</span>
          <span className="chip">优先问题 {actionPlan.length || report.issues.length} 个</span>
          <span className="chip">建议练习标签 {focusTags.length} 个</span>
        </div>
        <div className="list">
          {(actionPlan.length > 0
            ? actionPlan.slice(0, 3)
            : report.issues.slice(0, 3).map((issue, index) => ({
                id: `${issue.title}-${index}`,
                issue,
                nextFocus: report.nextFocus[index] ?? report.nextFocus[0],
              }))
          ).map((item) => (
            <div className="list-item" key={item.id}>
              <div className="surface-title-row">
                <strong>{item.issue.title}</strong>
                {item.nextFocus ? <span className="tag">{item.nextFocus}</span> : null}
              </div>
              <p className="section-meta">{item.issue.suggestion}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="五维评分" description="不只告诉你对错，而是指出你为什么失分。">
        <div className="list">
          {report.dimensionScores.map((item) => (
            <div className="list-item" key={item.label}>
              <div className="surface-title-row">
                <strong>{item.label}</strong>
                <span className="tag">{item.score}</span>
              </div>
              <div className="progress" style={{ margin: "10px 0 12px" }}>
                <span style={{ width: `${item.score}%` }} />
              </div>
              <span className="muted">{item.insight}</span>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="主要失分点" description="如果你时间有限，优先改这几项。">
        <div className="list">
          {report.issues.map((issue) => (
            <div className="list-item" key={issue.title}>
              <strong>{issue.title}</strong>
              <p className="section-meta" style={{ marginBottom: 10 }}>
                {issue.detail}
              </p>
              <span className="tag">{issue.suggestion}</span>
            </div>
          ))}
        </div>
      </SectionCard>

      {actionPlan.length > 0 ? (
        <SectionCard title="下一步怎么改" description="把失分点、改法和练习入口放在一处，照着做就行。">
          <div className="list">
            {actionPlan.map((item) => {
              const itemFocusTags = buildFocusTags([
                item.issue.title,
                item.issue.detail,
                item.issue.suggestion,
                item.nextFocus ?? "",
                item.suggestedAnswer?.question ?? "",
              ]);

              return (
                <div className="list-item" key={item.id}>
                  <div className="surface-title-row">
                    <strong>{item.issue.title}</strong>
                    {item.nextFocus ? <span className="tag">{item.nextFocus}</span> : null}
                  </div>
                  <p className="section-meta" style={{ marginBottom: 10 }}>
                    {item.issue.detail}
                  </p>
                  <p style={{ margin: "0 0 10px" }}>
                    <span className="muted">建议改法：</span>
                    {item.issue.suggestion}
                  </p>
                  {item.suggestedAnswer ? (
                    <div style={{ marginBottom: 12 }}>
                      <strong style={{ display: "block", marginBottom: 6 }}>可直接参考的回答方向</strong>
                      <p className="section-meta" style={{ marginBottom: 6 }}>
                        {item.suggestedAnswer.question}
                      </p>
                      <p className="section-meta">{item.suggestedAnswer.answer}</p>
                    </div>
                  ) : null}
                  <div className="button-row">
                    <Link
                      href={`/practice?focusTags=${encodeURIComponent(itemFocusTags.join(","))}`}
                      className="btn btn-primary"
                    >
                      <ArrowRight size={18} />
                      去练这个问题
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : null}

      {retrievedDocs.length > 0 ? <RagKnowledgePanel docs={retrievedDocs} variant="review" limit={4} /> : null}

      {missingDocs.length > 0 ? (
        <section className="section-card rag-missing-section">
          <div className="surface-title-row">
            <div>
              <h2 className="section-title">
                <Target size={16} />
                你这轮漏掉的关键点
              </h2>
              <p className="section-meta">结合复盘弱项和知识库检索，这些点大概率是你没有讲到位的。</p>
            </div>
            <span className="tag rag-panel-tag">
              <Database size={12} />
              RAG
            </span>
          </div>
          <ol className="rag-panel-list">
            {missingDocs.map((doc, index) => (
              <li className="rag-panel-row rag-missing-row" key={doc.id}>
                <div className="rag-panel-row-head">
                  <span className="rag-panel-index">{index + 1}</span>
                  <strong className="rag-panel-title">{doc.title}</strong>
                  <span className="rag-panel-topic">#{doc.topic}</span>
                </div>
                {doc.keyPoints.slice(0, 2).map((point, pointIndex) => (
                  <p className="rag-panel-keypoint" key={`${doc.id}-point-${pointIndex}`}>
                    <span className="rag-panel-label">{pointIndex === 0 ? "应该讲到:" : "再补一句:"}</span>
                    {point}
                  </p>
                ))}
                {doc.commonPitfalls[0] ? (
                  <p className="rag-panel-pitfall">
                    <span className="rag-panel-label rag-panel-label-warn">常见失分:</span>
                    {doc.commonPitfalls[0]}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {extraSuggestedAnswers.length > 0 ? (
        <SectionCard title="补充参考回答" description="这里保留没有进入上方行动卡片的回答参考。">
          <div className="list">
            {extraSuggestedAnswers.map((item) => (
              <div className="list-item" key={item.question}>
                <strong>{item.question}</strong>
                <p className="section-meta">{item.answer}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}

      <SectionCard title="下次重点" description="下一轮优先补强的方向。">
        <div className="chip-row" style={{ marginBottom: 14 }}>
          {report.nextFocus.map((focus) => (
            <span className="chip" key={focus}>
              <ChartBar size={14} />
              {focus}
            </span>
          ))}
        </div>
        <div className="button-row">
          <Link
            href={`/practice?focusTags=${encodeURIComponent(focusTags.join(","))}`}
            className="btn btn-primary"
          >
            <ArrowRight size={18} />
            去练相关题
          </Link>
          <Link href="/interview/scenarios" className="btn btn-ghost">
            再练一轮
          </Link>
        </div>
      </SectionCard>
    </div>
  );
}
