"use client";

import { ArrowLeft, WarningCircle } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { LoadingCard } from "@/components/common/loading-card";
import { PageHeader } from "@/components/common/page-header";
import { loadJobTargetAnalysis } from "@/lib/client/job-target-cache";
import { buildJobSnapshot } from "@/lib/job-target/battle-plan";
import type { ScenarioId } from "@/types";

const directionToScenario: Record<string, ScenarioId> = {
  "AI 应用": "ai-application",
  后端: "backend-intern",
  前端: "frontend-intern",
  测开: "test-development",
  综合: "general-interview",
};

/**
 * 岗位模拟"乐观跳转"过渡页
 *
 * 优化点:不再在此页等待 LLM 生成第一题(原方案要等 2-8 秒),
 * 而是立即跳转到会话页并带上 pending=1 标记,
 * 由会话页负责调 createSession 并显示 loading。
 *
 * 用户点"立即开始岗位模拟"后体感是瞬间进入会话页。
 */
export function JobTargetInterviewLive() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const questionId = searchParams.get("questionId");
  const focus = searchParams.get("focus");
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<{ roleTitle: string; direction: string; company: string } | null>(null);

  // 防止 Strict Mode 下重复跳转
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const analysis = loadJobTargetAnalysis();
    if (!analysis) {
      setError("还没有岗位分析,先导入目标岗位再开始模拟。");
      return;
    }

    const snap = buildJobSnapshot(analysis.result);
    setSnapshot({ roleTitle: snap.roleTitle, direction: snap.direction, company: snap.company });
    const scenarioId = directionToScenario[snap.direction] ?? "general-interview";

    // 乐观跳转:立即跳到会话页,不等 LLM。
    // 会话页检测到 pending=1 后调 createSession 生成第一题。
    const tempSessionId = `session-${scenarioId}-${Date.now()}`;
    const params = new URLSearchParams();
    params.set("scenario", scenarioId);
    params.set("from", "job-target");
    params.set("pending", "1");
    if (questionId) params.set("questionId", questionId);
    if (focus) params.set("focus", focus);
    router.replace(`/interview/session/${tempSessionId}?${params.toString()}`);
  }, [router, questionId, focus]);

  if (error) {
    return (
      <div className="empty-state section-card">
        <WarningCircle size={28} color="#d56a5f" />
        <h3>无法进入岗位模拟</h3>
        <p>{error}</p>
        <div className="button-row" style={{ justifyContent: "center", marginTop: 14 }}>
          <Link href="/job-target" className="btn btn-primary">
            <ArrowLeft size={18} />
            返回岗位分析
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow={`${snapshot?.direction ?? "岗位"} / 岗位模拟`}
        title="正在进入岗位模拟"
        subtitle={snapshot ? `${snapshot.roleTitle} · ${snapshot.company}` : "正在读取岗位分析…"}
        action={
          <Link href="/job-target" className="btn btn-ghost">
            <ArrowLeft size={18} />
            返回岗位分析
          </Link>
        }
      />
      <LoadingCard lines={3} />
    </div>
  );
}
