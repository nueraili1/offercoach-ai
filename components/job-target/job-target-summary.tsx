import type { JobSnapshot } from "@/lib/job-target/battle-plan";

interface Props {
  snapshot: JobSnapshot;
}

export function JobTargetSummary({ snapshot }: Props) {
  return (
    <section className="section-card job-snapshot job-target-summary-section">
      <div className="snapshot-headline">
        <div>
          <div className="snapshot-company">{snapshot.company}</div>
          <h2 className="snapshot-role">{snapshot.roleTitle}</h2>
        </div>
        <span className="tag">{snapshot.direction}</span>
      </div>
      <div className="snapshot-grid">
        <div className="snapshot-cell">
          <span className="snapshot-label">面试风格</span>
          <span className="snapshot-value">{snapshot.style}</span>
        </div>
        <div className="snapshot-cell">
          <span className="snapshot-label">难度提示</span>
          <span className="snapshot-value">{snapshot.difficulty}</span>
        </div>
      </div>
    </section>
  );
}
