"use client";

import { ArrowLeft, BracketsCurly, Info, Lightning, WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { loadJobTargetAnalysis } from "@/lib/client/job-target-cache";
import { languageLabel } from "@/lib/language/language-label";
import {
  buildHeatmap,
  buildJobSnapshot,
  buildPredictedQuestions,
  buildTrainingPlan,
} from "@/lib/job-target/battle-plan";
import type { PersistedJobTargetAnalysis } from "@/lib/client/job-target-cache";

export function JobTargetInterview() {
  const [analysis, setAnalysis] = useState<PersistedJobTargetAnalysis | null>(null);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    setAnalysis(loadJobTargetAnalysis());
    setRestored(true);
  }, []);

  const context = useMemo(() => {
    if (!analysis) {
      return null;
    }
    return {
      snapshot: buildJobSnapshot(analysis.result),
      heatmap: buildHeatmap(analysis.result),
      predicted: buildPredictedQuestions(analysis.result),
      trainingPlan: buildTrainingPlan(analysis.result, analysis.packId),
    };
  }, [analysis]);

  if (!restored) {
    return null;
  }

  if (!analysis || !context) {
    return (
      <div className="empty-state section-card">
        <WarningCircle size={28} color="#d56a5f" />
        <h3>还没有岗位分析</h3>
        <p>先导入目标岗位，再开始岗位模拟。</p>
        <div className="button-row" style={{ justifyContent: "center", marginTop: 14 }}>
          <Link href="/job-target" className="btn btn-primary">
            <ArrowLeft size={18} />
            返回岗位分析
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow={`${context.snapshot.direction} / 岗位模拟`}
        title={`${context.snapshot.roleTitle} 岗位模拟`}
        subtitle="基于你导入的 JD，按岗位重点走一轮模拟面试。"
        action={
          <Link href="/job-target" className="btn btn-ghost">
            <ArrowLeft size={18} />
            返回岗位分析
          </Link>
        }
      />

      <section className="section-card imported-bar">
        <div className="imported-bar-main">
          <span className="tag">来自岗位分析</span>
          <strong>{context.snapshot.roleTitle}</strong>
          <span className="muted">{context.snapshot.company}</span>
          <span className="muted">面试风格：{context.snapshot.style}</span>
          {/* 多语言能力 v1:有主语言就显示轻量 badge */}
          {analysis.result.primaryLanguage && analysis.result.primaryLanguage !== "generic" ? (
            <span
              className="tag imported-bar-language-tag"
              style={{ background: "#2f6b46", color: "#fff", borderColor: "#2f6b46" }}
            >
              {languageLabel(analysis.result.primaryLanguage)}
            </span>
          ) : null}
        </div>
      </section>

      <SectionCard title="这轮模拟会覆盖" description="基于 JD 分析的岗位重点。">
        <div className="chip-row">
          {context.heatmap.map((item) => (
            <span className="chip" key={item.title}>
              <Lightning size={14} />
              {item.title}
            </span>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="预测开场题" description="这轮模拟会从这几题切入。">
        <ol className="predicted-list">
          {context.predicted.slice(0, 3).map((item, index) => (
            <li className="predicted-row" key={`${item.type}-${index}`}>
              <span className="predicted-index">{index + 1}</span>
              <div className="predicted-body">
                <span className={`predicted-tag tag-${item.type}`}>{item.type}</span>
                <p className="predicted-question">{item.question}</p>
              </div>
            </li>
          ))}
        </ol>
      </SectionCard>

      {analysis.result.isMockFallback ? (
        <div className="mock-hint">
          <Info size={16} />
          <span>当前岗位分析使用内置示例。配置模型后，模拟会基于真实 JD 内容。</span>
        </div>
      ) : null}

      <section className="section-card battle-cta">
        <div className="button-row">
          <Link href="/interview/session/job-target/live" className="btn btn-primary">
            <BracketsCurly size={18} />
            立即开始岗位模拟
          </Link>
          <Link href={context.trainingPlan[0]?.href ?? "/practice"} className="btn btn-ghost">
            先练岗位专项题
          </Link>
        </div>
      </section>
    </div>
  );
}
