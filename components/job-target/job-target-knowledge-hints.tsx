"use client";

import { BookOpen, Sparkle } from "@phosphor-icons/react";

import type { JobTargetKnowledgeHint } from "@/types";

interface Props {
  /** RAG mock 检索返回的知识提示块 */
  hints: JobTargetKnowledgeHint[];
}

/**
 * 检索增强预览(RAG 预埋)
 *
 * 展示"这个岗位建议重点掌握的知识点",每条不是文章,
 * 而是知识提示块(标题 + 为什么相关 + 标签)。
 *
 * 设计原则:
 * - 像面试前高频准备清单,不像学课程
 * - 不太大块,不要太学术化
 * - 下一轮接真实 RAG 后,只需替换 hints 数据源,组件不变
 */
export function JobTargetKnowledgeHints({ hints }: Props) {
  if (hints.length === 0) {
    return null;
  }

  return (
    <section className="section-card job-target-knowledge-hints-section">
      <div className="surface-title-row">
        <div>
          <h2 className="section-title">
            <BookOpen size={16} />
            这个岗位最该补的知识点
          </h2>
          <p className="section-meta">面试前建议重点准备,不是课程,是高频准备清单。</p>
        </div>
        <span className="tag">
          <Sparkle size={12} />
          检索增强预览
        </span>
      </div>

      <ol className="job-target-knowledge-hints-list">
        {hints.map((hint, index) => (
          <li className="job-target-knowledge-hint-row" key={hint.id}>
            <div className="job-target-knowledge-hint-head">
              <span className="job-target-knowledge-hint-index">{index + 1}</span>
              <strong className="job-target-knowledge-hint-title">{hint.title}</strong>
            </div>
            <p className="job-target-knowledge-hint-topic muted">{hint.topic}</p>
            <p className="job-target-knowledge-hint-why">{hint.whyRelevant}</p>
            <div className="chip-row">
              {hint.tags.map((tag) => (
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
