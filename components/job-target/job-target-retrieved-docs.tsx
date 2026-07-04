"use client";

import { Database, Sparkle } from "@phosphor-icons/react";

import type { RetrievedKnowledgeDoc } from "@/types";

interface Props {
  /** RAG v1:从本地知识库真实检索到的文档 */
  docs: RetrievedKnowledgeDoc[];
}

const fieldLabelMap: Record<string, string> = {
  direction: "岗位方向匹配",
  title: "标题命中岗位关键词",
  tags: "标签匹配岗位技术栈",
  keywords: "关键词命中",
  summary: "摘要命中",
  keyPoints: "知识点命中",
  commonPitfalls: "覆盖常见易错点",
  interviewQuestions: "命中面试真题",
};

/** 根据 matchedBy 生成"为什么这条和岗位相关"的简短解释 */
function buildWhyRelevant(matchedBy: string[]): string {
  if (matchedBy.length === 0) return "与岗位关键词相关。";
  const labels = matchedBy.map((field) => fieldLabelMap[field] ?? field);
  return `相关依据:${labels.join("、")}。`;
}

/**
 * 系统检索到的面试重点(RAG v1)
 *
 * 和 JobTargetKnowledgeHints 的区别:
 * - KnowledgeHints 是精简提示块(标题 + whyRelevant),给"该补什么"的指引
 * - RetrievedDocs 是完整检索结果,展示 title + summary + tags + 相关依据,
 *   让用户看出系统是真的查过知识库,而不是凭空生成
 *
 * 设计原则:
 * - 每条只展示标题 + 一句摘要 + tags + 相关依据,不做文档阅读器
 * - 不太大块,重点增强"可信感"和"系统感"
 * - 比赛时可向评委讲:这就是 RAG v1 的检索依据
 */
export function JobTargetRetrievedDocs({ docs }: Props) {
  if (docs.length === 0) {
    return null;
  }

  return (
    <section className="section-card job-target-retrieved-docs-section">
      <div className="surface-title-row">
        <div>
          <h2 className="section-title">
            <Database size={16} />
            系统检索到的面试重点
          </h2>
          <p className="section-meta">
            本轮专项题 / 模拟面试 / 压力追问 / 复盘都参考了这些知识点。
          </p>
        </div>
        <span className="tag">
          <Sparkle size={12} />
          RAG v1
        </span>
      </div>

      <ol className="job-target-retrieved-docs-list">
        {docs.map((doc, index) => (
          <li className="job-target-retrieved-doc-row" key={doc.id}>
            <div className="job-target-retrieved-doc-head">
              <span className="job-target-retrieved-doc-index">{index + 1}</span>
              <strong className="job-target-retrieved-doc-title">{doc.title}</strong>
              <span className="job-target-retrieved-doc-score">相关度 {doc.score}</span>
            </div>
            <p className="job-target-retrieved-doc-summary">{doc.summary}</p>
            <p className="job-target-retrieved-doc-why muted">
              {buildWhyRelevant(doc.matchedBy)}
            </p>
            <div className="chip-row">
              {doc.tags.map((tag) => (
                <span className="chip" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
