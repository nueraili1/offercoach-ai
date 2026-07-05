"use client";

import { ArrowLeft, Fire, Info, Lightning, TrendUp, WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { RagKnowledgePanel } from "@/components/common/rag-knowledge-panel";
import { SectionCard } from "@/components/common/section-card";
import { VoiceAnswerBox } from "@/components/interview/voice-answer-box";
import { VoiceDebugPanel } from "@/components/interview/voice-debug-panel";
import { VoicePlayButton } from "@/components/interview/voice-play-button";
import { apiClient } from "@/lib/api/client";
import { loadJobTargetAnalysis, loadJobTargetWorkbench } from "@/lib/client/job-target-cache";
import type { PersistedJobTargetAnalysis } from "@/lib/client/job-target-cache";
import {
  clearInterviewDraft,
  readInterviewDraft,
  saveInterviewDraft,
} from "@/lib/client/interview-draft-cache";
import { buildJobSnapshot, buildRiskPoints } from "@/lib/job-target/battle-plan";
import { languageLabel } from "@/lib/language/language-label";
import {
  isVoiceDebugEnabled,
  type VoiceAsrDebugInfo,
  type VoiceTtsDebugInfo,
} from "@/lib/voice/voice-debug";
import type { InterviewMessage, RetrievedKnowledgeDoc } from "@/types";

const pressureSessionId = "pressure-job-target";

function buildPressureMessages(roleTitle: string, riskTitle: string | undefined, answer: string): InterviewMessage[] {
  return [
    {
      id: `${pressureSessionId}-q0`,
      role: "assistant",
      content: riskTitle
        ? `针对 ${roleTitle}，讲讲你在“${riskTitle}”上的真实经历。`
        : "讲一个你项目里最有代表性的技术取舍，重点说清背景、判断和结果。",
      questionType: "project",
      timestamp: new Date().toISOString(),
    },
    {
      id: `${pressureSessionId}-a0`,
      role: "user",
      content: answer,
      questionType: "project",
      timestamp: new Date().toISOString(),
    },
  ];
}

export function JobTargetPressure() {
  const searchParams = useSearchParams();
  const [analysis, setAnalysis] = useState<PersistedJobTargetAnalysis | null>(null);
  const [retrievedDocs, setRetrievedDocs] = useState<RetrievedKnowledgeDoc[]>([]);
  const [restored, setRestored] = useState(false);
  const [answer, setAnswer] = useState("");
  const [voiceBusy, setVoiceBusy] = useState(false);
  const voiceDebugEnabled = isVoiceDebugEnabled(searchParams);
  const [asrDebug, setAsrDebug] = useState<VoiceAsrDebugInfo | null>(null);
  const [ttsDebug, setTtsDebug] = useState<VoiceTtsDebugInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusLabel, setStatusLabel] = useState("等待你的补充回答");
  const [result, setResult] = useState<{
    followup: string;
    pressureLevel: string;
    statusHint?: string;
  } | null>(null);

  useEffect(() => {
    setAnalysis(loadJobTargetAnalysis());
    const workbench = loadJobTargetWorkbench();
    if (workbench?.ragContext.retrievedDocs) {
      setRetrievedDocs(workbench.ragContext.retrievedDocs);
    }

    const draft = readInterviewDraft({ kind: "pressure", sessionId: pressureSessionId });
    if (draft?.input) {
      setAnswer(draft.input);
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    const trimmed = answer.trim();
    if (!trimmed) {
      clearInterviewDraft({ kind: "pressure", sessionId: pressureSessionId });
      return;
    }

    const timer = setTimeout(() => {
      saveInterviewDraft({ kind: "pressure", sessionId: pressureSessionId, input: answer });
    }, 300);

    return () => clearTimeout(timer);
  }, [answer]);

  const context = useMemo(() => {
    if (!analysis) {
      return null;
    }

    return {
      snapshot: buildJobSnapshot(analysis.result),
      risks: buildRiskPoints(analysis.result),
    };
  }, [analysis]);

  async function generateFollowup() {
    if (!context) {
      return;
    }

    const trimmedAnswer = answer.trim();
    if (!trimmedAnswer) {
      return;
    }

    setLoading(true);
    setError(null);
    setStatusLabel("正在生成追问...");

    try {
      const next = await apiClient.generateFollowup({
        sessionId: pressureSessionId,
        scenarioId: "general-interview",
        answer: trimmedAnswer,
        messages: buildPressureMessages(
          context.snapshot.roleTitle,
          context.risks[0]?.title,
          trimmedAnswer,
        ),
        retrievedDocs: retrievedDocs.length > 0 ? retrievedDocs : undefined,
      });

      setResult({
        followup: next.followup,
        pressureLevel: next.pressureLevel,
        statusHint: next.statusHint,
      });
      clearInterviewDraft({ kind: "pressure", sessionId: pressureSessionId });
      setStatusLabel("已生成更高压追问");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "追问生成失败");
      setStatusLabel("失败重试");
    } finally {
      setLoading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    await generateFollowup();
  }

  if (!restored) {
    return null;
  }

  if (!analysis || !context) {
    return (
      <div className="empty-state section-card">
        <WarningCircle size={28} color="#d56a5f" />
        <h3>还没有岗位分析</h3>
        <p>先导入目标岗位，再进入针对这个岗位的压力追问。</p>
        <div className="button-row" style={{ justifyContent: "center", marginTop: 14 }}>
          <Link href="/job-target" className="btn btn-primary">
            <ArrowLeft size={18} />
            返回岗位分析
          </Link>
          <Link href="/interview/session/job-target" className="btn btn-ghost">
            <ArrowLeft size={18} />
            返回定制模拟
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="followup-layout">
      <PageHeader
        eyebrow={`${context.snapshot.direction} / 项目压力面`}
        title={`${context.snapshot.roleTitle} 压力追问`}
        subtitle="只练项目深挖和高压追问，逼出细节、判断和量化。"
        action={<span className="tag">{statusLabel}</span>}
      />

      <section className="section-card imported-bar">
        <div className="imported-bar-main">
          <span className="tag">
            <Fire size={12} weight="fill" />
            来自岗位分析
          </span>
          <strong>{context.snapshot.roleTitle}</strong>
          <span className="muted">{context.snapshot.company}</span>
          {analysis.result.primaryLanguage && analysis.result.primaryLanguage !== "generic" ? (
            <span
              className="tag imported-bar-language-tag"
              style={{ background: "#2f6b46", color: "#fff", borderColor: "#2f6b46" }}
            >
              {languageLabel(analysis.result.primaryLanguage)}
            </span>
          ) : null}
          <Link href="/job-target" className="btn btn-ghost">
            <ArrowLeft size={18} />
            返回岗位分析
          </Link>
          <Link href="/interview/session/job-target" className="btn btn-ghost">
            <ArrowLeft size={18} />
            返回定制模拟
          </Link>
        </div>
      </section>

      <SectionCard title="本轮追问目标" description="基于这个岗位最容易失分的点继续深挖。">
        <div className="chip-row">
          {context.risks.map((risk) => (
            <span className="chip" key={risk.title}>
              <Lightning size={14} />
              {risk.title}
            </span>
          ))}
        </div>
      </SectionCard>

      {retrievedDocs.length > 0 ? (
        <RagKnowledgePanel
          docs={retrievedDocs}
          variant="pressure"
          limit={3}
          description="面试官大概率会继续压这些点，这些地方也是最容易失分的环节。"
        />
      ) : null}

      <SectionCard title="补充回答" description="先把背景、判断、数据和排查链路补充完整。">
        <form className="stack" onSubmit={submit}>
          <textarea
            className="textarea"
            value={answer}
            placeholder="补充你的业务背景、技术取舍、结果数据和排查路径。"
            disabled={loading || voiceBusy}
            onChange={(event) => {
              setAnswer(event.target.value);
              if (!loading) {
                setError(null);
                setStatusLabel("等待你的补充回答");
              }
            }}
          />
          <VoiceAnswerBox
            value={answer}
            onChange={setAnswer}
            disabled={loading}
            scene="pressure"
            onBusyChange={setVoiceBusy}
            onDebugChange={setAsrDebug}
          />
          <div className="button-row">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={!answer.trim() || loading || voiceBusy}
            >
              <TrendUp size={18} />
              {loading ? "正在生成追问..." : voiceBusy ? "识别中..." : "生成追问"}
            </button>
          </div>
        </form>
        <VoiceDebugPanel
          enabled={voiceDebugEnabled}
          asrDebug={asrDebug}
          ttsDebug={ttsDebug}
        />
      </SectionCard>

      {error ? (
        <div className="empty-state section-card">
          <WarningCircle size={28} color="#d56a5f" />
          <h3>这次追问还没生成成功</h3>
          <p>{error}</p>
          <div className="button-row">
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => void generateFollowup()}
              disabled={loading || !answer.trim() || voiceBusy}
            >
              {loading ? "正在生成追问..." : voiceBusy ? "识别中..." : "重试"}
            </button>
          </div>
        </div>
      ) : loading ? (
        <SectionCard title="正在生成追问" description="AI 正在继续深挖这段回答，请稍等。">
          <div className="skeleton" style={{ height: 110, borderRadius: 18 }} />
        </SectionCard>
      ) : result ? (
        <SectionCard title="当前追问" description={`压力值：${result.pressureLevel}`}>
          <p className="section-meta" style={{ marginBottom: 14 }}>
            {result.followup}
          </p>
          <div className="transcript-voice-actions" style={{ marginBottom: 10 }}>
            <VoicePlayButton
              text={result.followup}
              scene="pressure"
              onDebugChange={setTtsDebug}
            />
          </div>
          <p className="muted" style={{ marginBottom: 16 }}>
            {result.statusHint ?? "这条追问会继续逼近你的真实项目细节。"}
          </p>
        </SectionCard>
      ) : null}

      {analysis.result.isMockFallback ? (
        <div className="mock-hint">
          <Info size={16} />
          <span>当前岗位分析使用内置示例。配置模型后，追问会基于真实 JD 内容继续下钻。</span>
        </div>
      ) : null}
    </div>
  );
}
