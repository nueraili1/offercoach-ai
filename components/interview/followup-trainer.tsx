"use client";

import { ArrowClockwise, ArrowLeft, Fire, TrendUp, WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { apiClient } from "@/lib/api/client";
import { readCachedSession, saveCachedSession } from "@/lib/client/interview-cache";
import { InterviewMessage, ScenarioId } from "@/types";

const scenarioNameMap: Record<ScenarioId, string> = {
  "backend-intern": "后端实习",
  "frontend-intern": "前端实习",
  "test-development": "测开",
  "ai-application": "大模型应用",
  "resume-simulation": "简历模拟",
  "general-interview": "综合面试",
};

export function FollowupTrainer({ sessionId }: { sessionId: string }) {
  const searchParams = useSearchParams();
  const scenario = (searchParams.get("scenario") as ScenarioId | null) ?? "general-interview";
  const fromJobTarget = searchParams.get("from") === "job-target";
  const scenarioName = useMemo(() => scenarioNameMap[scenario], [scenario]);

  const [messages, setMessages] = useState<InterviewMessage[]>([]);
  const [answer, setAnswer] = useState("");
  const [hasPreviousAnswer, setHasPreviousAnswer] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    sessionId: string;
    followup: string;
    pressureLevel: string;
    previousAnswer: string;
    statusHint?: string;
  } | null>(null);

  useEffect(() => {
    const cached = readCachedSession(sessionId);
    const cachedMessages = cached?.messages ?? [];
    setMessages(cachedMessages);

    const lastUserAnswer = [...cachedMessages].reverse().find((message) => message.role === "user");
    setHasPreviousAnswer(Boolean(lastUserAnswer?.content?.trim()));
    setAnswer(lastUserAnswer?.content ?? "");
  }, [sessionId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!answer.trim()) {
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const latestMessages = readCachedSession(sessionId)?.messages ?? messages;
      const userMessage: InterviewMessage = {
        id: `${sessionId}-followup-answer-${Date.now()}`,
        role: "user",
        content: answer.trim(),
        questionType: "project",
        timestamp: new Date().toISOString(),
      };

      const messagesForApi =
        latestMessages.at(-1)?.role === "user" && latestMessages.at(-1)?.content === answer.trim()
          ? latestMessages
          : [...latestMessages, userMessage];

      const next = await apiClient.generateFollowup({
        sessionId,
        scenarioId: scenario,
        answer: answer.trim(),
        messages: messagesForApi,
      });

      const followupMessage: InterviewMessage = {
        id: `${sessionId}-followup-question-${Date.now()}`,
        role: "assistant",
        content: next.followup,
        questionType: "project",
        timestamp: new Date().toISOString(),
      };

      const updatedMessages =
        messagesForApi.at(-1)?.role === "assistant"
          ? messagesForApi
          : [...messagesForApi, followupMessage];

      setMessages(updatedMessages);
      saveCachedSession({
        sessionId,
        scenarioId: scenario,
        currentQuestionIndex: readCachedSession(sessionId)?.currentQuestionIndex ?? 0,
        messages: updatedMessages,
        updatedAt: new Date().toISOString(),
      });
      setResult(next);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "追问生成失败");
    } finally {
      setLoading(false);
    }
  }

  const backToSessionHref = `/interview/session/${sessionId}?scenario=${encodeURIComponent(scenario)}`;
  const backToJobTargetHref = "/interview/session/job-target";

  if (!hasPreviousAnswer) {
    return (
      <div className="followup-layout">
        <PageHeader
          eyebrow={`${scenarioName} / 压力追问`}
          title="深挖模式"
          subtitle="先完成一轮回答，再进入基于上一轮内容的追问。"
        />

        <div className="empty-state section-card">
          <WarningCircle size={28} color="#d56a5f" />
          <h3>还没有上一轮回答</h3>
          <p>压力追问需要基于你刚刚的回答继续深挖，先回到模拟页答一轮，再回来追问会更自然。</p>
          <div className="button-row" style={{ justifyContent: "center", marginTop: 14 }}>
            <Link href={backToSessionHref} className="btn btn-primary">
              <ArrowLeft size={18} />
              返回上一轮模拟
            </Link>
            {fromJobTarget ? (
              <Link href={backToJobTargetHref} className="btn btn-ghost">
                <ArrowLeft size={18} />
                返回定制模拟页
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="followup-layout">
      <PageHeader
        eyebrow={`${scenarioName} / 压力追问`}
        title="深挖模式"
        subtitle="基于上一轮回答继续逼近细节、证据和技术取舍。"
        action={
          <span className="tag">
            <Fire size={12} weight="fill" />
            {result?.pressureLevel ?? "中高"}
          </span>
        }
      />

      <SectionCard title="上一轮回答" description="本轮追问基于这段内容。">
        <p className="section-meta">{answer || "先提交一轮回答，再生成追问。"}</p>
        <div className="button-row" style={{ marginTop: 12 }}>
          <Link href={backToSessionHref} className="btn btn-ghost">
            <ArrowLeft size={18} />
            返回上一轮模拟
          </Link>
          {fromJobTarget ? (
            <Link href={backToJobTargetHref} className="btn btn-ghost">
              <ArrowLeft size={18} />
              返回定制模拟页
            </Link>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard title="补充回答" description="补充背景、数据和判断。">
        <form className="stack" onSubmit={submit}>
          <textarea
            className="textarea"
            value={answer}
            placeholder="补充你的业务背景、技术取舍、结果数据和排查路径。"
            onChange={(event) => setAnswer(event.target.value)}
          />
          <div className="button-row">
            <button className="btn btn-primary" type="submit" disabled={!answer.trim() || loading}>
              <TrendUp size={18} />
              {loading ? "正在生成追问..." : "生成追问"}
            </button>
          </div>
        </form>
      </SectionCard>

      {error ? (
        <div className="empty-state section-card">
          <WarningCircle size={28} color="#d56a5f" />
          <h3>追问暂时没有生成成功</h3>
          <p>{error}</p>
          <div className="button-row">
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                setError(null);
                if (answer.trim()) {
                  void submit(new Event("submit") as unknown as FormEvent);
                }
              }}
              disabled={loading || !answer.trim()}
            >
              <ArrowClockwise size={18} />
              {loading ? "正在生成追问..." : "重试"}
            </button>
          </div>
        </div>
      ) : loading ? (
        <SectionCard title="正在生成追问" description="基于上一轮回答继续深挖，请稍等。">
          <div className="skeleton" style={{ height: 110, borderRadius: 18 }} />
        </SectionCard>
      ) : result ? (
        <SectionCard title="当前追问" description={`压力值：${result.pressureLevel}`}>
          <p className="section-meta" style={{ marginBottom: 14 }}>
            {result.followup}
          </p>
          <p className="muted" style={{ marginBottom: 16 }}>
            {result.statusHint ?? "这条追问会继续逼近你的真实项目细节。"}
          </p>
          <div className="button-row">
            <button className="btn btn-secondary" onClick={() => setResult(null)}>
              <ArrowClockwise size={18} />
              再来一个追问
            </button>
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="追问链进度" description="现在还没有新追问，先提交一轮回答。">
          <div className="progress">
            <span style={{ width: "42%" }} />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
