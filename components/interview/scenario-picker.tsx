"use client";

import { ArrowRight, Briefcase, Clock, Sparkle, WarningCircle } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { LoadingCard } from "@/components/common/loading-card";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { apiClient } from "@/lib/api/client";
import { InterviewScenario } from "@/types";

export function ScenarioPicker() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pickId = searchParams.get("pick");

  const [scenarios, setScenarios] = useState<InterviewScenario[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setScenarios(await apiClient.getScenarios());
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "场景加载失败");
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  // 把 pick 选中的场景置顶，让用户感受到"系统知道我想进哪个场景"
  const orderedScenarios = useMemo(() => {
    if (!pickId) return scenarios;
    const picked = scenarios.find((s) => s.id === pickId);
    if (!picked) return scenarios;
    return [picked, ...scenarios.filter((s) => s.id !== pickId)];
  }, [scenarios, pickId]);

  async function startInterview(scenarioId: InterviewScenario["id"]) {
    try {
      setStartingId(scenarioId);
      const session = await apiClient.createSession({ scenarioId });
      router.push(`/interview/session/${session.id}?scenario=${session.scenarioId}`);
    } finally {
      setStartingId(null);
    }
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="模拟面试"
        title="先选一个场景"
        subtitle="从投递方向出发，进入对应面试流程。"
        action={
          <button className="btn btn-secondary" onClick={() => router.push("/job-target")}>
            <Briefcase size={18} />
            导入岗位
          </button>
        }
      />

      {pickId ? (
        <SectionCard title="已为你预选场景" description="从首页带过来的方向已置顶并高亮。">
          <div className="chip-row">
            <span className="chip">
              <Sparkle size={14} />
              {orderedScenarios[0]?.name ?? "预选场景"}
            </span>
          </div>
        </SectionCard>
      ) : null}

      {loading ? (
        <div className="scenario-grid">
          <LoadingCard lines={3} />
          <LoadingCard lines={3} />
          <LoadingCard lines={3} />
        </div>
      ) : error ? (
        <div className="empty-state section-card">
          <WarningCircle size={28} color="#d56a5f" />
          <h3>场景没加载出来</h3>
          <p>{error}</p>
        </div>
      ) : (
        <div className="scenario-grid">
          {orderedScenarios.map((scenario) => {
            const isPicked = pickId === scenario.id;
            return (
              <SectionCard
                key={scenario.id}
                title={scenario.name}
                description={scenario.description}
                className={isPicked ? "section-card--picked" : undefined}
              >
                <div className="chip-row" style={{ marginBottom: 14 }}>
                  <span className="chip">
                    <Clock size={14} />
                    {scenario.durationMinutes} 分钟
                  </span>
                  {scenario.tags.map((tag) => (
                    <span className="chip" key={tag}>
                      {tag}
                    </span>
                  ))}
                  {isPicked ? (
                    <span className="chip" style={{ background: "#1f2937", color: "#fff" }}>
                      <Sparkle size={14} weight="fill" />
                      预选
                    </span>
                  ) : null}
                </div>
                <p className="section-meta" style={{ marginBottom: 14 }}>
                  {scenario.highlight}
                </p>
                <div className="chip-row" style={{ marginBottom: 14 }}>
                  {scenario.focus.map((item) => (
                    <span className="tag" key={item}>
                      {item}
                    </span>
                  ))}
                </div>
                <button
                  className="btn btn-primary"
                  onClick={() => startInterview(scenario.id)}
                  disabled={startingId === scenario.id}
                >
                  <ArrowRight size={18} />
                  {startingId === scenario.id ? "进入中..." : "开始面试"}
                </button>
              </SectionCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
