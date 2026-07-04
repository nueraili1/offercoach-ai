"use client";

import { ArrowRight, Lightning } from "@phosphor-icons/react";
import Link from "next/link";

import { languageLabel } from "@/lib/language/language-label";
import type { JobTargetQuestion, ProgrammingLanguage } from "@/types";

interface Props {
  questions: JobTargetQuestion[];
  packId: string;
  primaryLanguage?: ProgrammingLanguage | null;
  previewCount?: number;
}

export function JobTargetQuestionPreview({
  questions,
  packId,
  primaryLanguage = null,
  previewCount = 5,
}: Props) {
  if (questions.length === 0) {
    return null;
  }

  const previewQuestions = questions.slice(0, previewCount);
  const showLanguageBiasHint = primaryLanguage && primaryLanguage !== "generic";
  const languageName = showLanguageBiasHint ? languageLabel(primaryLanguage) : null;
  const title = languageName ? `${languageName} 岗位专项题预览` : "岗位专项题预览";

  return (
    <section className="section-card job-target-question-preview-section">
      <div className="surface-title-row">
        <div>
          <h2 className="section-title">{title}</h2>
          <p className="section-meta">
            共 {questions.length} 道岗位定制题，这里展示前 {previewQuestions.length} 道。
          </p>
          {showLanguageBiasHint ? (
            <p className="section-meta" style={{ marginTop: 6 }}>
              这套题已按 <strong>{languageName}</strong> 和当前岗位方向做了偏置，
              预览里的前几题会更贴近真实专项面试语气。
            </p>
          ) : null}
        </div>
        <Link href={`/practice/job-pack/${packId}`} className="btn btn-secondary">
          <Lightning size={16} />
          进入岗位专项题训练
        </Link>
      </div>

      <ol className="job-target-question-list">
        {previewQuestions.map((question, index) => (
          <li className="job-target-question-row" key={question.id}>
            <div className="job-target-question-head">
              <span className="job-target-question-index">{index + 1}</span>
              {showLanguageBiasHint ? (
                <span
                  className="tag"
                  style={{ background: "#2f6b46", color: "#fff", borderColor: "#2f6b46" }}
                >
                  {languageName} 专项
                </span>
              ) : null}
              <span className={`tag job-target-question-type tag-${question.type}`}>
                {question.type}
              </span>
              <span className="tag job-target-question-difficulty">{question.difficulty}</span>
              <span className="muted job-target-question-focus">{question.focusArea}</span>
            </div>
            <p className="job-target-question-text">{question.question}</p>
            <div className="job-target-question-why">
              <span className="job-target-question-why-label">为什么会被问</span>
              <span className="muted">{question.whyThisWillBeAsked}</span>
            </div>
            <div className="job-target-question-points">
              <span className="job-target-question-points-label">高分回答需要覆盖</span>
              <div className="chip-row">
                {question.expectedAnswerPoints.map((point) => (
                  <span className="chip" key={point}>
                    {point}
                  </span>
                ))}
              </div>
            </div>
            <Link
              href={`/practice/job-pack/${packId}/${question.id}?from=job-target`}
              className="btn btn-ghost job-target-question-link"
            >
              <ArrowRight size={14} />
              进入这道题
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
