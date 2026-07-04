import { ArrowRight } from "@phosphor-icons/react";
import Link from "next/link";

import type { PredictedQuestion } from "@/lib/job-target/battle-plan";

interface Props {
  questions: PredictedQuestion[];
  packId?: string;
  packQuestionIds?: string[];
}

export function JobTargetPredictedQuestions({ questions, packId, packQuestionIds }: Props) {
  if (questions.length === 0) {
    return null;
  }

  return (
    <section className="section-card job-target-predicted-section">
      <h2 className="section-title">最可能被问的 5 道题</h2>
      <p className="section-meta">这个岗位真的会怎么问你，点击进入答题卡学习。</p>
      <ol className="predicted-list">
        {questions.map((item, index) => {
          const questionId = packQuestionIds?.[index];
          const href = packId && questionId ? `/practice/job-pack/${packId}/${questionId}` : null;
          const content = (
            <>
              <span className="predicted-index">{index + 1}</span>
              <div className="predicted-body">
                <span className={`predicted-tag tag-${item.type}`}>{item.type}</span>
                <p className="predicted-question">{item.question}</p>
              </div>
              {href ? <ArrowRight size={18} className="training-arrow" /> : null}
            </>
          );
          return href ? (
            <Link href={href} className="predicted-row predicted-row-link" key={`${item.type}-${index}`}>
              {content}
            </Link>
          ) : (
            <li className="predicted-row" key={`${item.type}-${index}`}>
              {content}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
