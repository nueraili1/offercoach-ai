"use client";

import { ArrowRight, Lightning, WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { LoadingCard } from "@/components/common/loading-card";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { loadJobPack } from "@/lib/client/job-pack-cache";
import type { JobQuestionPack } from "@/lib/job-target/battle-plan";

const typeClass: Record<string, string> = {
  专项: "tag-专项",
  项目: "tag-项目",
  追问: "tag-追问",
  补弱: "tag-补弱",
};

export function JobPackList({ packId }: { packId: string }) {
  const [pack, setPack] = useState<JobQuestionPack | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const found = loadJobPack(packId);
    setPack(found);
    setLoading(false);
  }, [packId]);

  if (loading) {
    return <LoadingCard lines={4} />;
  }

  if (!pack) {
    return (
      <div className="empty-state section-card">
        <WarningCircle size={28} color="#d56a5f" />
        <h3>这份岗位题单已失效</h3>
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

  return (
    <div className="stack">
      <PageHeader
        eyebrow={`${pack.direction} / 岗位专项题单`}
        title={`${pack.roleTitle} 常问 10 题`}
        subtitle="按答题卡学一遍再练，比直接刷题更接近面试。"
        action={
          <Link href="/job-target" className="btn btn-ghost">
            返回岗位分析
          </Link>
        }
      />

      <SectionCard
        title="按顺序练习"
        description="从第 1 题开始，按答题卡学一遍。"
      >
        <div className="button-row">
          <Link href={`/practice/job-pack/${packId}/${pack.questions[0].id}`} className="btn btn-primary">
            <Lightning size={18} />
            开始按顺序练习
          </Link>
        </div>
      </SectionCard>

      <SectionCard title="题目列表" description="点击进入单题答题卡。">
        <ol className="pack-list">
          {pack.questions.map((question, index) => (
            <Link
              href={`/practice/job-pack/${packId}/${question.id}`}
              className="pack-row"
              key={question.id}
            >
              <span className="pack-index">{index + 1}</span>
              <div className="pack-row-main">
                <div className="surface-title-row">
                  <strong>{question.question}</strong>
                  <span className={`predicted-tag ${typeClass[question.type] ?? ""}`}>
                    {question.type}
                  </span>
                </div>
                <span className="muted">难度：{question.difficulty}</span>
              </div>
              <ArrowRight size={18} className="training-arrow" />
            </Link>
          ))}
        </ol>
      </SectionCard>
    </div>
  );
}
