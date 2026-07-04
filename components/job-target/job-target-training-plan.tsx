import { ArrowRight, Clock, Fire, Lightning } from "@phosphor-icons/react";
import Link from "next/link";

import type { TrainingPlanEntry } from "@/lib/job-target/battle-plan";

interface Props {
  plan: TrainingPlanEntry[];
}

const modeIcon = {
  warmup: Lightning,
  mock: ArrowRight,
  pressure: Fire,
} as const;

export function JobTargetTrainingPlan({ plan }: Props) {
  if (plan.length === 0) {
    return null;
  }

  return (
    <section className="section-card job-target-training-section">
      <h2 className="section-title">推荐训练方案</h2>
      <p className="section-meta">现在先从哪开始练。</p>
      <div className="training-list">
        {plan.map((entry) => {
          const Icon = modeIcon[entry.mode];
          return (
            <Link href={entry.href} className="training-row" key={entry.mode}>
              <div className="training-row-main">
                <div className="surface-title-row">
                  <strong>
                    <Icon size={18} />
                    {entry.title}
                  </strong>
                  <span className="tag">
                    <Clock size={12} />
                    {entry.duration}
                  </span>
                </div>
                <span className="muted">{entry.description}</span>
              </div>
              <ArrowRight size={18} className="training-arrow" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
