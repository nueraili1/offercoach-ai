import type { RiskPoint } from "@/lib/job-target/battle-plan";

interface Props {
  risks: RiskPoint[];
}

export function JobTargetRiskPanel({ risks }: Props) {
  if (risks.length === 0) {
    return null;
  }

  return (
    <section className="section-card job-target-risk-section">
      <h2 className="section-title">这类岗位最容易挂的点</h2>
      <p className="section-meta">面试官为什么会扣分。</p>
      <div className="risk-list">
        {risks.map((risk, index) => (
          <div className="risk-row" key={`${risk.title}-${index}`}>
            <span className="risk-marker">{index + 1}</span>
            <div className="risk-body">
              <strong>{risk.title}</strong>
              <p className="section-meta">{risk.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
