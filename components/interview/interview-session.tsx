"use client";

import { ArrowRight, Fire, Lightning, WarningCircle } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { LoadingCard } from "@/components/common/loading-card";
import { PageHeader } from "@/components/common/page-header";
import { RagKnowledgePanel } from "@/components/common/rag-knowledge-panel";
import { SectionCard } from "@/components/common/section-card";
import { VoiceAnswerBox } from "@/components/interview/voice-answer-box";
import { VoiceDebugPanel } from "@/components/interview/voice-debug-panel";
import { VoicePlayButton } from "@/components/interview/voice-play-button";
import { apiClient } from "@/lib/api/client";
import { readCachedSession, saveCachedSession } from "@/lib/client/interview-cache";
import {
  clearInterviewDraft,
  readInterviewDraft,
  saveInterviewDraft,
} from "@/lib/client/interview-draft-cache";
import { loadJobTargetAnalysis, loadJobTargetWorkbench } from "@/lib/client/job-target-cache";
import { buildJobSnapshot } from "@/lib/job-target/battle-plan";
import { languageLabel } from "@/lib/language/language-label";
import { buildInterviewContext } from "@/lib/job-target/training-generator";
import { scenarioQuestions } from "@/lib/mocks/data";
import {
  isVoiceDebugEnabled,
  type VoiceAsrDebugInfo,
  type VoiceTtsDebugInfo,
} from "@/lib/voice/voice-debug";
import { InterviewMessage, JobTargetInterviewContext, JobTargetKnowledgeHint, ProgrammingLanguage, QuestionType, RetrievedKnowledgeDoc, ScenarioId } from "@/types";

const questionFlow: QuestionType[] = [
  "self-introduction",
  "project",
  "foundation",
  "scenario",
  "reflection",
];

const scenarioNameMap: Record<ScenarioId, string> = {
  "backend-intern": "后端实习",
  "frontend-intern": "前端实习",
  "test-development": "测开",
  "ai-application": "大模型应用",
  "resume-simulation": "简历模拟",
  "general-interview": "综合面试",
};

export function InterviewSessionView({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const scenario = (searchParams.get("scenario") as ScenarioId | null) ?? "general-interview";
  const fromJobTarget = searchParams.get("from") === "job-target";
  const questionId = searchParams.get("questionId");
  // pending=1:由 job-target live 页乐观跳转过来,需要调 createSession 生成第一题
  const pending = searchParams.get("pending") === "1";
  const scenarioName = useMemo(() => scenarioNameMap[scenario], [scenario]);
  const initialQuestion =
    scenarioQuestions[scenario]?.[0] ?? scenarioQuestions["general-interview"][0];

  const [messages, setMessages] = useState<InterviewMessage[]>([]);
  const [input, setInput] = useState("");
  // v4:语音 ASR processing 联动,processing 期间禁用提交按钮,避免"还没回填就提交"
  const [voiceBusy, setVoiceBusy] = useState(false);
  // v1 调试面板:仅在 ?voiceDebug=1 / localStorage 开启时显示
  const voiceDebugEnabled = isVoiceDebugEnabled(searchParams);
  const [asrDebug, setAsrDebug] = useState<VoiceAsrDebugInfo | null>(null);
  const [ttsDebug, setTtsDebug] = useState<VoiceTtsDebugInfo | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [statusLabel, setStatusLabel] = useState("等待你的回答");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastAnswer, setLastAnswer] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);
  const [jobContext, setJobContext] = useState<{ roleTitle: string; company: string; direction: string; primaryLanguage?: ProgrammingLanguage | null } | null>(null);
  // 岗位定制上下文(结构化,透传给 answer API)
  const [jobContextPayload, setJobContextPayload] = useState<JobTargetInterviewContext | null>(null);
  // RAG 知识提示块(透传给 answer API,为后续真实 RAG 预埋)
  const [knowledgeHints, setKnowledgeHints] = useState<JobTargetKnowledgeHint[]>([]);
  // RAG v1:检索到的完整文档,透传给 answer API 让 prompt 吃到 keyPoints/commonPitfalls
  const [retrievedDocs, setRetrievedDocs] = useState<RetrievedKnowledgeDoc[]>([]);
  // 岗位来源:截图 / JD 文本,用于在页面显示"来自岗位截图"等标签
  const [jobInputSource, setJobInputSource] = useState<"jd-text" | "ocr-image" | null>(null);
  // 启动中:pending 模式下调 createSession 期间显示 loading
  const [startingUp, setStartingUp] = useState(false);
  // 防止 Strict Mode 下重复调 createSession
  const createSessionStartedRef = useRef(false);
  // v1:草稿保存 — submit 期间抑制 debounce 的 clear-on-empty,避免失败时草稿被误删
  const submittingRef = useRef(false);

  useEffect(() => {
    // 读取岗位定制上下文
    if (fromJobTarget) {
      const analysis = loadJobTargetAnalysis();
      if (analysis) {
        const snap = buildJobSnapshot(analysis.result);
        setJobContext({
          roleTitle: snap.roleTitle,
          company: snap.company,
          direction: snap.direction,
          primaryLanguage: analysis.result.primaryLanguage ?? null,
        });
        setJobInputSource(analysis.inputSource ?? "jd-text");

        // 优先用缓存的 workbench(包含完整 interviewContext + ragContext)
        const workbench = loadJobTargetWorkbench();
        if (workbench) {
          setJobContextPayload(workbench.interviewContext);
          setKnowledgeHints(workbench.ragContext.knowledgeHints);
          setRetrievedDocs(workbench.ragContext.retrievedDocs ?? []);
        } else {
          setJobContextPayload(buildInterviewContext(analysis.result));
        }
      }
    }

    const cached = readCachedSession(sessionId);

    if (cached?.messages.length) {
      // 有缓存:恢复进度
      setMessages(cached.messages);
      setQuestionIndex(cached.currentQuestionIndex);
      setStatusLabel("已恢复上一轮面试进度");
      setHydrated(true);
    } else if (pending) {
      // pending 模式:不设 messages,等 createSession 返回第一题
      // startingUp 状态会显示 loading,createSession 由下面的 effect 触发
      setHydrated(true);
    } else {
      setMessages([
        {
          id: `${sessionId}-q0`,
          role: "assistant",
          content: initialQuestion,
          questionType: questionFlow[0],
          timestamp: new Date().toISOString(),
        },
      ]);
      setQuestionIndex(0);
      setStatusLabel("等待你的回答");
      setHydrated(true);
    }
  }, [initialQuestion, sessionId, fromJobTarget, pending]);

  // v1:草稿恢复 — 独立 effect,不干扰 readCachedSession / message 恢复逻辑。
  // 只在 sessionId / scenario 变化时恢复,且仅在当前 input 为空时才恢复,
  // 用函数式 setState 保证不覆盖用户已输入的内容(实现与注释一致)。
  useEffect(() => {
    const draft = readInterviewDraft({ kind: "interview", sessionId, scenarioId: scenario });
    if (draft?.input) {
      setInput((current) => (current ? current : draft.input));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, scenario]);

  // v1:草稿自动保存 — 轻量 debounce(300ms),input 为空白时同步清空缓存。
  // submit 期间(submittingRef=true)跳过,避免 setInput("") 触发误清空。
  useEffect(() => {
    if (submittingRef.current) return;
    const trimmed = input.trim();
    if (!trimmed) {
      clearInterviewDraft({ kind: "interview", sessionId, scenarioId: scenario });
      return;
    }
    const timer = setTimeout(() => {
      saveInterviewDraft({ kind: "interview", sessionId, scenarioId: scenario, input });
    }, 300);
    return () => clearTimeout(timer);
  }, [input, sessionId, scenario]);

  // pending 模式:调 createSession 获取 LLM 生成的第一题
  // 独立 effect,避免和初始化 effect 耦合
  useEffect(() => {
    if (!pending || !hydrated) return;
    if (createSessionStartedRef.current) return;
    createSessionStartedRef.current = true;

    setStartingUp(true);
    setStatusLabel("正在生成第一道题…");

    // 构建 jobContext(和 live 页原逻辑一致)
    const workbench = loadJobTargetWorkbench();
    const seedQuestionText = questionId
      ? workbench?.questionPack.questions.find((q) => q.id === questionId)?.question
      : undefined;
    let jobContext: JobTargetInterviewContext;
    if (workbench) {
      jobContext = {
        ...workbench.interviewContext,
        seedQuestionId: questionId ?? undefined,
        seedQuestionText,
      };
    } else {
      jobContext = buildInterviewContext(loadJobTargetAnalysis()!.result, {
        seedQuestionId: questionId ?? undefined,
        seedQuestionText,
      });
    }
    const hints = workbench?.ragContext.knowledgeHints;
    const docs = workbench?.ragContext.retrievedDocs;

    void apiClient
      .createSession({ scenarioId: scenario, jobContext, knowledgeHints: hints, retrievedDocs: docs })
      .then((session) => {
        if (session.messages.length > 0) {
          setMessages(session.messages);
          setQuestionIndex(0);
          setStatusLabel("等待你的回答");
        }
        setStartingUp(false);
      })
      .catch((startError: unknown) => {
        // 失败则用 mock 第一题兜底,保证用户能继续面试
        setMessages([
          {
            id: `${sessionId}-q0`,
            role: "assistant",
            content: initialQuestion,
            questionType: questionFlow[0],
            timestamp: new Date().toISOString(),
          },
        ]);
        setQuestionIndex(0);
        setStatusLabel("等待你的回答");
        setStartingUp(false);
        setError(startError instanceof Error ? startError.message : "生成第一题失败,已用默认题目替代");
      });
  }, [pending, hydrated, scenario, questionId, sessionId, initialQuestion]);

  useEffect(() => {
    if (!hydrated || !messages.length) {
      return;
    }

    saveCachedSession({
      sessionId,
      scenarioId: scenario,
      currentQuestionIndex: questionIndex,
      messages,
      updatedAt: new Date().toISOString(),
    });
  }, [hydrated, messages, questionIndex, scenario, sessionId]);

  async function submitAnswer(event: FormEvent) {
    event.preventDefault();
    if (!input.trim()) {
      return;
    }

    const answer = input.trim();
    const userMessage: InterviewMessage = {
      id: `${sessionId}-a-${Date.now()}`,
      role: "user",
      content: answer,
      questionType: questionFlow[Math.min(questionIndex, questionFlow.length - 1)],
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setLastAnswer(answer);
    // v1:同步保存草稿(避免 debounce 未落盘时提交失败无法恢复),
    // 然后 set submittingRef 抑制 debounce effect 在 setInput("") 时误清空
    saveInterviewDraft({ kind: "interview", sessionId, scenarioId: scenario, input });
    submittingRef.current = true;
    setInput("");
    setLoading(true);
    setError(null);
    setStatusLabel("正在生成...");

    try {
      const response = await apiClient.answerSession({
        sessionId,
        scenarioId: scenario,
        answer,
        currentQuestionIndex: questionIndex,
        messages: nextMessages,
        // 透传岗位上下文 + RAG hints,让后续题围绕岗位 focusAreas 走
        jobContext: jobContextPayload ?? undefined,
        knowledgeHints: knowledgeHints.length > 0 ? knowledgeHints : undefined,
        // RAG v1:把检索文档透传给服务端 prompt
        retrievedDocs: retrievedDocs.length > 0 ? retrievedDocs : undefined,
      });

      // v1:提交成功 -> 清空草稿,刷新后不会再恢复上一题旧草稿
      clearInterviewDraft({ kind: "interview", sessionId, scenarioId: scenario });

      if (response.nextQuestion) {
        const assistantMessage: InterviewMessage = {
          id: `${sessionId}-q-${Date.now()}`,
          role: "assistant",
          content: response.nextQuestion,
          questionType:
            response.nextQuestionType ?? questionFlow[Math.min(questionIndex + 1, questionFlow.length - 1)],
          timestamp: new Date().toISOString(),
        };

        setMessages((current) => [...current, assistantMessage]);
        setQuestionIndex((current) => current + 1);
        setStatusLabel(response.statusHint ?? `第 ${questionIndex + 2} / 5 题，等待你的回答。`);
      } else {
        // 只有第 5 题答完才应该走到这里
        setStatusLabel(response.statusHint ?? "主流程 5 轮已完成，可以生成复盘或进入压力追问。");
      }
    } catch (submitError) {
      // v1 收口:提交失败 -> 只在当前 input 仍为空时才恢复草稿,
      // 用函数式 setState 保证不覆盖用户当前已有输入(虽然 textarea 已 disabled,
      // 这里仍保底写安全判断,防止任何"请求期间 input 被改"的边界)
      const draft = readInterviewDraft({ kind: "interview", sessionId, scenarioId: scenario });
      if (draft?.input) {
        setInput((current) => (current ? current : draft.input));
      }
      setError(submitError instanceof Error ? submitError.message : "回答提交失败");
      setStatusLabel("失败重试");
    } finally {
      // v1:释放 submit guard,debounce effect 恢复正常工作
      submittingRef.current = false;
      setLoading(false);
    }
  }

  async function retryAnswer() {
    if (!lastAnswer || loading) {
      return;
    }

    setLoading(true);
    setError(null);
    setStatusLabel("正在生成...");

    try {
      const response = await apiClient.answerSession({
        sessionId,
        scenarioId: scenario,
        answer: lastAnswer,
        currentQuestionIndex: questionIndex,
        messages,
        // 重试也透传岗位上下文
        jobContext: jobContextPayload ?? undefined,
        knowledgeHints: knowledgeHints.length > 0 ? knowledgeHints : undefined,
        // RAG v1:重试也透传检索文档
        retrievedDocs: retrievedDocs.length > 0 ? retrievedDocs : undefined,
      });

      if (response.nextQuestion) {
        const assistantMessage: InterviewMessage = {
          id: `${sessionId}-retry-q-${Date.now()}`,
          role: "assistant",
          content: response.nextQuestion,
          questionType:
            response.nextQuestionType ?? questionFlow[Math.min(questionIndex + 1, questionFlow.length - 1)],
          timestamp: new Date().toISOString(),
        };

        setMessages((current) => [...current, assistantMessage]);
        setQuestionIndex((current) => current + 1);
        setStatusLabel(response.statusHint ?? `第 ${questionIndex + 2} / 5 题，等待你的回答。`);
      } else {
        setStatusLabel(response.statusHint ?? "主流程 5 轮已完成，可以生成复盘。");
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "重试提交失败");
      setStatusLabel("失败重试");
    } finally {
      setLoading(false);
    }
  }

  if (startingUp) {
    // pending 模式:正在调 createSession 生成第一题
    return (
      <div className="stack">
        <PageHeader
          eyebrow={fromJobTarget ? `${scenarioName} / 岗位模拟` : scenarioName}
          title="正在准备面试"
          subtitle={statusLabel}
        />
        <LoadingCard lines={4} />
      </div>
    );
  }

  if (!hydrated && !messages.length) {
    return (
      <div className="stack">
        <LoadingCard lines={4} />
      </div>
    );
  }

  if (hydrated && !messages.length) {
    return (
      <div className="stack">
        <PageHeader
          eyebrow={scenarioName}
          title="面试还没开始"
          subtitle="当前没有可恢复的面试进度，请从场景页重新进入。"
        />
        <div className="empty-state section-card">
          <WarningCircle size={28} color="#8a8f98" />
          <h3>面试还没开始</h3>
          <p>当前没有可恢复的面试进度，请从场景页重新进入。</p>
          <div className="button-row">
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => router.push("/interview/scenarios")}
            >
              <ArrowRight size={18} />
              选择场景重新开始
            </button>
          </div>
        </div>
      </div>
    );
  }

  const eyebrow = fromJobTarget ? `${scenarioName} / 岗位模拟` : scenarioName;
  const showJobTargetHint = fromJobTarget && jobContext;

  return (
    <div className="interview-layout interview-session-layout">
      <PageHeader eyebrow={eyebrow} title="" action={<span className="tag">{statusLabel}</span>} />

      {showJobTargetHint ? (
        <div className="mock-hint mock-hint-job-target">
          <Lightning size={16} />
          <span>
            本轮问题已按目标岗位动态生成 · {jobContext.roleTitle} · {jobContext.company}
            {questionId ? " · 已按你刚查看的专项题继续追问" : ""}
          </span>
          {/* 多语言能力 v1:有主语言就显示轻量 badge */}
          {jobContext.primaryLanguage && jobContext.primaryLanguage !== "generic" ? (
            <span
              className="tag mock-hint-language-tag"
              style={{ background: "#2f6b46", color: "#fff", borderColor: "#2f6b46" }}
            >
              {languageLabel(jobContext.primaryLanguage)}
            </span>
          ) : null}
          {jobInputSource === "ocr-image" ? (
            <span className="tag mock-hint-source-tag">来自岗位截图</span>
          ) : jobInputSource === "jd-text" ? (
            <span className="tag mock-hint-source-tag">来自岗位描述</span>
          ) : null}
        </div>
      ) : null}

      {questionId && !showJobTargetHint ? (
        <div className="mock-hint">
          <Lightning size={16} />
          <span>已根据你刚查看的题目进入岗位模拟,本轮会围绕该考点继续追问。</span>
        </div>
      ) : null}

      {error ? (
        <div className="empty-state section-card">
          <WarningCircle size={28} color="#d56a5f" />
          <h3>这次回答还没有成功提交</h3>
          <p>{error}</p>
          {lastAnswer ? (
            <div className="button-row">
              <button
                className="btn btn-primary"
                type="button"
                onClick={retryAnswer}
                disabled={loading}
              >
                <ArrowRight size={18} />
                {loading ? "正在生成..." : "重试"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="session-main">
        <SectionCard className="session-chat-card">
          <div className="interview-chat-shell">
            <div className="interview-chat-panel">
              <div className="interview-transcript" aria-label="面试对话记录">
                {messages.map((message, index) => {
                  const isLastAssistant =
                    message.role === "assistant" &&
                    index === messages.length - 1;
                  return (
                  <article
                    key={message.id}
                    className={`transcript-row ${message.role === "assistant" ? "transcript-interviewer" : "transcript-candidate"}`}
                  >
                    <div className="transcript-meta">
                      <span>{message.role === "assistant" ? "面试官" : "候选人"}</span>
                      <span>{message.role === "assistant" ? `第 ${Math.floor(index / 2) + 1} / 5 题` : "回答"}</span>
                    </div>
                    <p>{message.content}</p>
                    {isLastAssistant && (
                      <div className="transcript-voice-actions">
                        <VoicePlayButton
                          text={message.content}
                          scene="interview"
                          disabled={loading}
                          onDebugChange={setTtsDebug}
                        />
                      </div>
                    )}
                  </article>
                  );
                })}
              </div>
            </div>

            <form className="answer-input-bar" onSubmit={submitAnswer}>
              <textarea
                className="answer-textarea"
                placeholder="输入你的回答"
                value={input}
                // v1 收口:提交 / 语音识别期间禁止编辑,避免"失败恢复旧草稿覆盖新输入"
                disabled={loading || voiceBusy}
                onChange={(event) => setInput(event.target.value)}
              />
              <div className="answer-actions">
                <VoiceAnswerBox
                  value={input}
                  onChange={setInput}
                  disabled={loading}
                  scene="interview"
                  onBusyChange={setVoiceBusy}
                  onDebugChange={setAsrDebug}
                />
                <button className="btn btn-primary" type="submit" disabled={!input.trim() || loading || voiceBusy}>
                <ArrowRight size={16} />
                {loading ? "正在生成..." : voiceBusy ? "识别中..." : "提交"}
              </button>
              </div>
            </form>
            <VoiceDebugPanel
              enabled={voiceDebugEnabled}
              asrDebug={asrDebug}
              ttsDebug={ttsDebug}
            />
          </div>
        </SectionCard>

        <SectionCard title="本轮操作">
          <div className="button-row">
            <button
              className="btn btn-primary"
              onClick={() => router.push(`/review/live-${sessionId}?scenario=${scenario}`)}
            >
              <ArrowRight size={18} />
              结束并生成复盘
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                const params = new URLSearchParams();
                params.set("scenario", scenario);
                if (fromJobTarget) {
                  params.set("from", "job-target");
                }
                router.push(`/interview/followup/${sessionId}?${params.toString()}`);
              }}
            >
              <Fire size={18} />
              进入压力追问
            </button>
          </div>
        </SectionCard>
      </div>

      {fromJobTarget && retrievedDocs.length > 0 ? (
        <RagKnowledgePanel docs={retrievedDocs} variant="interview" />
      ) : null}
    </div>
  );
}
