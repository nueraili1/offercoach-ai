import { SectionCard } from "@/components/common/section-card";
import type { KeywordGroup } from "@/lib/job-target/battle-plan";

interface Props {
  groups: KeywordGroup;
}

export function JobTargetKeywordGroups({ groups }: Props) {
  const hasTechnical = groups.technical.length > 0;
  const hasEngineering = groups.engineering.length > 0;

  if (!hasTechnical && !hasEngineering) {
    return null;
  }

  return (
    <section className="section-card job-target-keyword-section">
      <h2 className="section-title">技术栈与关键词</h2>
      <p className="section-meta">这个岗位的核心技术词汇，按硬技能和工程化分两组。</p>

      {hasTechnical ? (
        <div className="keyword-group">
          <span className="keyword-group-label">硬技能</span>
          <div className="chip-row">
            {groups.technical.map((keyword) => (
              <span className="chip" key={keyword}>
                {keyword}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {hasEngineering ? (
        <div className="keyword-group">
          <span className="keyword-group-label">业务 / 工程化</span>
          <div className="chip-row">
            {groups.engineering.map((keyword) => (
              <span className="chip" key={keyword}>
                {keyword}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
