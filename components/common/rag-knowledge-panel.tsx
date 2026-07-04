"use client";

import { Database, Target } from "@phosphor-icons/react";

import type { RetrievedKnowledgeDoc } from "@/types";

type Variant = "interview" | "pressure" | "review";

interface Props {
  /** RAG v1:从本地知识库检索到的文档 */
  docs: RetrievedKnowledgeDoc[];
  /** 展示模式:interview(模拟面试)/ pressure(压力追问)/ review(复盘) */
  variant?: Variant;
  /** 最多展示多少条,默认按 variant 自动定 */
  limit?: number;
  /** 可选:副标题覆盖 */
  description?: string;
}

const variantConfig: Record<
  Variant,
  {
    title: string;
    defaultLimit: number;
    defaultDescription: string;
    showPitfalls: boolean;
    pitfallsLabel: string;
    keyPointLabel: string;
  }
> = {
  interview: {
    title: "本轮重点知识点",
    defaultLimit: 3,
    defaultDescription: "系统从知识库检索到的、和这个岗位强相关的知识点。",
    showPitfalls: false,
    pitfallsLabel: "",
    keyPointLabel: "关键点",
  },
  pressure: {
    title: "追问参考知识点",
    defaultLimit: 3,
    defaultDescription: "面试官大概率会继续压这些点,这些地方最容易失分。",
    showPitfalls: true,
    pitfallsLabel: "最容易失分",
    keyPointLabel: "考点",
  },
  review: {
    title: "本轮参考知识点",
    defaultLimit: 4,
    defaultDescription: "系统参考了这些知识点生成本轮题目和复盘依据。",
    showPitfalls: false,
    pitfallsLabel: "",
    keyPointLabel: "关键点",
  },
};

/**
 * RAG 知识点提示模块(轻量、共享)
 *
 * 在模拟面试 / 压力追问 / 复盘页复用,
 * 让评委一眼看出"系统是真的查过知识库,不是乱出题"。
 *
 * 设计原则:
 * - 不做文档阅读器,每条只展示 title + topic + 1 条 keyPoint + (可选)pitfalls
 * - 不同 variant 突出不同字段(压力面突出 pitfalls)
 * - 无 docs 时返回 null,优雅降级
 */
export function RagKnowledgePanel({
  docs,
  variant = "interview",
  limit,
  description,
}: Props) {
  if (docs.length === 0) {
    return null;
  }

  const config = variantConfig[variant];
  const max = limit ?? config.defaultLimit;
  const shown = docs.slice(0, max);

  return (
    <section className={`section-card rag-panel rag-panel-${variant}`}>
      <div className="surface-title-row">
        <div>
          <h2 className="section-title">
            <Database size={16} />
            {config.title}
          </h2>
          <p className="section-meta">{description ?? config.defaultDescription}</p>
        </div>
        <span className="tag rag-panel-tag">
          <Target size={12} />
          RAG
        </span>
      </div>

      <ol className="rag-panel-list">
        {shown.map((doc, index) => {
          const evidenceBadges = [
            doc.matchedBy.includes("direction") ? "岗位方向匹配" : null,
            doc.matchedBy.includes("language") ? "主语言生态" : null,
            doc.matchedBy.includes("commonPitfalls") ? "高频失分点" : null,
          ].filter(Boolean) as string[];

          return (
            <li className="rag-panel-row" key={doc.id}>
              <div className="rag-panel-row-head">
                <span className="rag-panel-index">{index + 1}</span>
                <strong className="rag-panel-title">{doc.title}</strong>
                <span className="rag-panel-topic">#{doc.topic}</span>
              </div>
              {evidenceBadges.length > 0 ? (
                <div className="chip-row" style={{ marginBottom: 8 }}>
                  {evidenceBadges.map((badge) => (
                    <span className="chip" key={`${doc.id}-${badge}`}>
                      {badge}
                    </span>
                  ))}
                </div>
              ) : null}
              {doc.keyPoints.slice(0, 2).map((point, pointIndex) => (
                <p className="rag-panel-keypoint" key={`${doc.id}-point-${pointIndex}`}>
                  <span className="rag-panel-label">
                    {pointIndex === 0 ? `${config.keyPointLabel}:` : "再补一句:"}
                  </span>
                  {point}
                </p>
              ))}
              {config.showPitfalls && doc.commonPitfalls[0] ? (
                <p className="rag-panel-pitfall">
                  <span className="rag-panel-label rag-panel-label-warn">
                    {config.pitfallsLabel}:
                  </span>
                  {doc.commonPitfalls[0]}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
