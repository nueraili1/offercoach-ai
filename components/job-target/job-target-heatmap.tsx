import type { HeatmapItem } from "@/lib/job-target/battle-plan";

interface Props {
  items: HeatmapItem[];
}

const intensityClass: Record<HeatmapItem["intensity"], string> = {
  高: "intensity-high",
  中高: "intensity-mid-high",
  中: "intensity-mid",
};

export function JobTargetHeatmap({ items }: Props) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section className="section-card job-target-heatmap-section">
      <h2 className="section-title">面试考察热区</h2>
      <p className="section-meta">这个岗位最看重什么。</p>
      <div className="heatmap-list">
        {items.map((item) => (
          <div className="heatmap-row" key={item.title}>
            <div className="heatmap-row-main">
              <div className="surface-title-row">
                <strong>{item.title}</strong>
                <span className={`intensity-tag ${intensityClass[item.intensity]}`}>
                  {item.intensity}
                </span>
              </div>
              <span className="muted">{item.note}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
