"use client";

import {
  ArrowClockwise,
  Info,
  PencilSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { JobTargetActionbar } from "@/components/job-target/job-target-actionbar";
import { PageHeader } from "@/components/common/page-header";
import { JobTargetHeatmap } from "@/components/job-target/job-target-heatmap";
import { JobTargetKnowledgeHints } from "@/components/job-target/job-target-knowledge-hints";
import { JobTargetKeywordGroups } from "@/components/job-target/job-target-keyword-groups";
import { JobTargetOcrPanel } from "@/components/job-target/job-target-ocr-panel";
import { JobTargetPredictedQuestions } from "@/components/job-target/job-target-predicted-questions";
import { JobTargetQuestionPreview } from "@/components/job-target/job-target-question-preview";
import { JobTargetRetrievedDocs } from "@/components/job-target/job-target-retrieved-docs";
import { JobTargetRiskPanel } from "@/components/job-target/job-target-risk-panel";
import { JobTargetSummary } from "@/components/job-target/job-target-summary";
import { JobTargetTextPanel, SAMPLE_JD } from "@/components/job-target/job-target-text-panel";
import { JobTargetTrainingPlan } from "@/components/job-target/job-target-training-plan";
import type { SourceSwitcherValue } from "@/components/job-target/job-target-source-switcher";
import { apiClient } from "@/lib/api/client";
import { saveJobPack } from "@/lib/client/job-pack-cache";
import {
  createJobTargetId,
  loadJobTargetAnalysis,
  loadJobTargetDraft,
  loadJobTargetWorkbench,
  saveJobTargetAnalysis,
  saveJobTargetDraft,
  saveJobTargetWorkbench,
  type JobTargetInputSource,
} from "@/lib/client/job-target-cache";
import {
  buildHeatmap,
  buildJobSnapshot,
  buildKeywordGroups,
  buildPredictedQuestions,
  buildQuestionPack,
  buildRiskPoints,
  buildTrainingPlan,
} from "@/lib/job-target/battle-plan";
import { convertJobTargetQuestionPackToLegacy } from "@/lib/job-target/job-pack-bridge";
import type { JobTargetGeneratedFrom, JobTargetWorkbenchResult, LanguagePreference } from "@/types";

const loadingStages = [
  "正在提取岗位关键词",
  "正在整理面试重点",
  "正在生成训练方案",
  "正在检索知识提示",
];

interface AnalysisState {
  jobTargetId: string;
  packId: string;
  jdText: string;
  result: JobTargetWorkbenchResult["parsed"];
  inputSource: JobTargetInputSource;
  ocrText?: string;
  /** 工作台完整结果(含 trainingPlan / questionPack / ragContext 等) */
  workbench: JobTargetWorkbenchResult;
}

export function JobTargetWorkbench() {
  const [input, setInput] = useState("");
  const [source, setSource] = useState<SourceSwitcherValue>("jd-text");
  const [ocrText, setOcrText] = useState<string | undefined>(undefined);
  const [analysis, setAnalysis] = useState<AnalysisState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [restored, setRestored] = useState(false);
  const [loadingStageIndex, setLoadingStageIndex] = useState(0);
  // 多语言能力 v1:用户手动选择的主语言偏好,默认 auto(自动推断)
  const [manualLanguage, setManualLanguage] = useState<LanguagePreference>("auto");
  // 父组件(workbench)检测到剪贴板图片粘贴时,把 File 传给 OCR panel 触发识别
  const [pendingPasteImage, setPendingPasteImage] = useState<File | null>(null);

  // loading 阶段轮播
  const stageTimerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  // 结果区 ref:新解析成功时自动滚动到这里(缓存恢复时不滚动)
  const resultAnchorRef = useRef<HTMLDivElement | null>(null);
  // 标记本次 analysis 是否来自"新解析"(vs 缓存恢复),只在新解析时触发滚动
  const freshParseRef = useRef(false);

  useEffect(() => {
    if (!loading) {
      if (stageTimerRef.current) {
        clearInterval(stageTimerRef.current);
        stageTimerRef.current = undefined;
      }
      setLoadingStageIndex(0);
      return;
    }
    stageTimerRef.current = setInterval(() => {
      setLoadingStageIndex((prev) => (prev + 1) % loadingStages.length);
    }, 2200);
    return () => {
      if (stageTimerRef.current) {
        clearInterval(stageTimerRef.current);
        stageTimerRef.current = undefined;
      }
    };
  }, [loading]);

  // 初次加载:先恢复草稿(输入态),再恢复解析结果
  useEffect(() => {
    const draft = loadJobTargetDraft();
    if (draft) {
      setInput(draft.jdText);
      setSource(draft.inputSource);
      setOcrText(draft.ocrText);
      if (draft.manualLanguage) setManualLanguage(draft.manualLanguage);
    }
    const cached = loadJobTargetAnalysis();
    const cachedWorkbench = loadJobTargetWorkbench();
    if (cached && cachedWorkbench && cached.jobTargetId === cachedWorkbench.jobTargetId) {
      saveJobPack(convertJobTargetQuestionPackToLegacy(cachedWorkbench.questionPack));
      // 优先用完整 workbench 缓存(含 trainingPlan / questionPack / ragContext)
      setAnalysis({
        jobTargetId: cached.jobTargetId,
        packId: cached.packId,
        jdText: cached.jdText,
        result: cached.result,
        inputSource: cached.inputSource ?? "jd-text",
        ocrText: cached.ocrText,
        workbench: cachedWorkbench,
      });
      if (!draft) {
        setInput(cached.jdText);
        setSource(cached.inputSource ?? "jd-text");
        setOcrText(cached.ocrText);
        if (cached.manualLanguage) setManualLanguage(cached.manualLanguage);
      }
      setEditing(false);
    } else if (cached) {
      // 旧缓存只有 analysis,没有 workbench:现场重建 workbench(基于已缓存的 parsed)
      // 走服务端 API,避免客户端 import node:fs(lib/rag/knowledge-loader 需要 fs)
      void (async () => {
        const jobTargetId = cached.jobTargetId;
        const packId = cached.packId;
        const sourceType: JobTargetGeneratedFrom =
          cached.inputSource === "ocr-image" ? "ocr-image" : "jd-text";
        const workbench = await apiClient.buildWorkbench({
          parsed: cached.result,
          jobTargetId,
          packId,
          sourceType,
          rawInput: cached.jdText,
          ocrText: cached.ocrText,
        });
        saveJobTargetWorkbench(workbench);
        saveJobPack(convertJobTargetQuestionPackToLegacy(workbench.questionPack));
        setAnalysis({
          jobTargetId,
          packId,
          jdText: cached.jdText,
          result: cached.result,
          inputSource: cached.inputSource ?? "jd-text",
          ocrText: cached.ocrText,
          workbench,
        });
        if (!draft) {
          setInput(cached.jdText);
          setSource(cached.inputSource ?? "jd-text");
          setOcrText(cached.ocrText);
          if (cached.manualLanguage) setManualLanguage(cached.manualLanguage);
        }
        setEditing(false);
        setRestored(true);
      })();
      return;
    }
    setRestored(true);
  }, []);

  // 输入内容变化时保存草稿
  const persistDraft = useCallback(
    (nextInput: string, nextSource: SourceSwitcherValue, nextOcrText?: string, nextLang?: LanguagePreference) => {
      saveJobTargetDraft({
        inputSource: nextSource === "link" ? "jd-text" : nextSource,
        jdText: nextInput,
        ocrText: nextOcrText,
        savedAt: new Date().toISOString(),
        manualLanguage: nextLang ?? manualLanguage,
      });
    },
    [manualLanguage],
  );

  const handleInputChange = useCallback(
    (value: string) => {
      setInput(value);
      persistDraft(value, source, ocrText);
    },
    [source, ocrText, persistDraft],
  );

  const handleSourceChange = useCallback(
    (value: SourceSwitcherValue) => {
      setSource(value);
      persistDraft(input, value, ocrText);
    },
    [input, ocrText, persistDraft],
  );

  const handleManualLanguageChange = useCallback(
    (value: LanguagePreference) => {
      setManualLanguage(value);
      persistDraft(input, source, ocrText, value);
    },
    [input, source, ocrText, persistDraft],
  );

  const handleOcrTextReady = useCallback(
    (text: string) => {
      setOcrText(text);
      setInput(text);
      persistDraft(text, "ocr-image", text);
    },
    [persistDraft],
  );

  // 根容器 paste:JD 文本模式下检测到剪贴板图片 → 自动切 OCR 模式并触发识别
  // OCR 模式下由 OCR panel 自己的 onPaste 处理,这里直接返回避免重复
  // 普通文本粘贴:不 preventDefault,textarea 正常接收文本
  const handleRootPaste = useCallback(
    (event: React.ClipboardEvent<HTMLDivElement>) => {
      if (source !== "jd-text") return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            // 检测到图片:阻止默认文本粘贴,切到 OCR 模式,把文件传给 OCR panel
            event.preventDefault();
            setSource("ocr-image");
            persistDraft(input, "ocr-image", ocrText);
            setPendingPasteImage(file);
            return;
          }
        }
      }
      // 没有图片:不阻止默认行为,textarea 正常粘贴文本
    },
    [source, input, ocrText, persistDraft],
  );

  // 基于完整 workbench 的派生视图层(纯展示用,不做业务逻辑)
  const battlePlan = useMemo(() => {
    if (!analysis) {
      return null;
    }
    const parsed = analysis.result;
    // pack 优先用 workbench.questionPack(结构更丰富),fallback 到老 buildQuestionPack
    const pack = analysis.workbench.questionPack.questions.length > 0
      ? analysis.workbench.questionPack
      : buildQuestionPack(parsed, analysis.packId);
    return {
      pack,
      snapshot: buildJobSnapshot(parsed),
      keywordGroups: buildKeywordGroups(parsed),
      heatmap: buildHeatmap(parsed),
      predictedQuestions: buildPredictedQuestions(parsed),
      risks: buildRiskPoints(parsed),
      trainingPlan: buildTrainingPlan(parsed, analysis.packId),
    };
  }, [analysis]);

  const parseFromText = useCallback(
    async (text: string, fromSource: JobTargetInputSource) => {
      if (!text.trim()) {
        return;
      }
      try {
        setLoading(true);
        setError(null);
        const parsed = await apiClient.parseJobTarget(text, fromSource, manualLanguage);
        const jobTargetId = createJobTargetId();
        const packId = `pack-${jobTargetId}`;
        const sourceType: JobTargetGeneratedFrom = fromSource;

        // 统一组装工作台结果(包含 trainingPlan / questionPack / interviewContext / pressureContext / ragContext)
        // 走服务端 API,避免客户端 import node:fs(lib/rag/knowledge-loader 需要 fs)
        const workbench = await apiClient.buildWorkbench({
          parsed,
          jobTargetId,
          packId,
          sourceType,
          rawInput: text,
          ocrText: fromSource === "ocr-image" ? text : undefined,
        });

        // 保存到 job-pack 缓存(兼容现有 /practice/job-pack/[id] 链路)
        // 使用 buildQuestionPack 生成 JobQuestionPack 格式(含 whyAsked / answerStructure / sampleAnswer 等字段)
        const jobPack = convertJobTargetQuestionPackToLegacy(workbench.questionPack);
        saveJobPack(jobPack);

        // 三层缓存:analysis + draft + workbench
        saveJobTargetAnalysis({
          jobTargetId,
          packId,
          jdText: text,
          result: parsed,
          createdAt: workbench.createdAt,
          inputSource: fromSource,
          ocrText: fromSource === "ocr-image" ? text : undefined,
          manualLanguage,
        });
        saveJobTargetWorkbench(workbench);

        setAnalysis({
          jobTargetId,
          packId,
          jdText: text,
          result: parsed,
          inputSource: fromSource,
          ocrText: fromSource === "ocr-image" ? text : undefined,
          workbench,
        });
        setEditing(false);
        // 标记本次是"新解析成功",触发结果区自动滚动(缓存恢复不触发)
        freshParseRef.current = true;
      } catch (parseError) {
        setError(parseError instanceof Error ? parseError.message : "解析失败");
        setAnalysis(null);
      } finally {
        setLoading(false);
      }
    },
    [manualLanguage],
  );

  const parse = useCallback(() => {
    void parseFromText(input, source === "ocr-image" ? "ocr-image" : "jd-text");
  }, [input, source, parseFromText]);

  // 新解析成功时自动平滑滚动到结果区(缓存恢复时不触发,避免打扰)
  useEffect(() => {
    if (!freshParseRef.current) return;
    if (!analysis || loading) return;
    // 等渲染完再滚
    const timer = setTimeout(() => {
      resultAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      freshParseRef.current = false;
    }, 100);
    return () => clearTimeout(timer);
  }, [analysis, loading]);

  function resetToInput() {
    setEditing(true);
  }

  function loadSample() {
    setInput(SAMPLE_JD);
    setSource("jd-text");
    persistDraft(SAMPLE_JD, "jd-text", undefined);
  }

  if (!restored) {
    return null;
  }

  const showInputArea = !analysis || editing || loading;

  return (
    <div className={`job-target-layout ${showInputArea ? "job-target-layout-input" : "job-target-layout-resolved"}`} onPaste={handleRootPaste}>
      <PageHeader
        eyebrow="目标岗位"
        title="岗位定制训练工作台"
        subtitle="粘贴 JD、上传截图或后续用招聘链接，自动拆成面试重点和训练入口。"
      />

      {showInputArea ? (
        source === "ocr-image" ? (
          <JobTargetOcrPanel
            source={source}
            onSourceChange={handleSourceChange}
            onOcrTextReady={handleOcrTextReady}
            initialOcrText={ocrText}
            onParseFromText={(text) => void parseFromText(text, "ocr-image")}
            parseLoading={loading}
            pendingPasteImage={pendingPasteImage}
            onPasteImageConsumed={() => setPendingPasteImage(null)}
          />
        ) : source === "link" ? (
          // link 模式:source switcher 会显示禁用态,这里展示一个轻提示 + 退回文本面板
          <JobTargetTextPanel
            input={input}
            onInputChange={handleInputChange}
            onParse={parse}
            onLoadSample={loadSample}
            loading={loading}
            source={source}
            onSourceChange={handleSourceChange}
            onCancelEdit={() => setEditing(false)}
            isEditing={editing}
            manualLanguage={manualLanguage}
            onManualLanguageChange={handleManualLanguageChange}
          />
        ) : (
          <JobTargetTextPanel
            input={input}
            onInputChange={handleInputChange}
            onParse={parse}
            onLoadSample={loadSample}
            loading={loading}
            source={source}
            onSourceChange={handleSourceChange}
            onCancelEdit={() => setEditing(false)}
            isEditing={editing}
            manualLanguage={manualLanguage}
            onManualLanguageChange={handleManualLanguageChange}
          />
        )
      ) : (
        <div ref={resultAnchorRef} className="job-target-result-anchor" aria-hidden="true" />
      )}

      <div className="job-target-panel">
        {loading ? (
          <section className="section-card">
            <h2 className="section-title">正在解析岗位</h2>
            <p className="section-meta">{loadingStages[loadingStageIndex]}</p>
            <ul className="loading-stages">
              {loadingStages.map((stage, index) => (
                <li className="loading-stage" key={stage}>
                  <span className={`loading-stage-dot ${index <= loadingStageIndex ? "active" : ""}`} />
                  {stage}
                </li>
              ))}
            </ul>
            <div className="skeleton" style={{ height: 80, borderRadius: 16, marginTop: 14 }} />
          </section>
        ) : error ? (
          <div className="empty-state section-card">
            <WarningCircle size={28} color="#d56a5f" />
            <h3>这次岗位解析没有成功</h3>
            <p>{error}</p>
            <div className="button-row" style={{ justifyContent: "center", marginTop: 14 }}>
              <button className="btn btn-primary" onClick={parse}>
                <ArrowClockwise size={18} />
                重新解析
              </button>
              <button className="btn btn-ghost" onClick={loadSample}>
                加载示例 JD
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setError(null);
                  setEditing(true);
                }}
              >
                返回修改文本
              </button>
            </div>
          </div>
        ) : battlePlan && analysis ? (
          <>
            {/* 推荐开练条:解析成功后最顶部的"下一步操作条",主按钮直接跳 live 模拟 */}
            <JobTargetActionbar
              snapshot={battlePlan.snapshot}
              packId={analysis.packId}
              inputSource={analysis.inputSource}
              focusAreas={analysis.result.focusAreas}
              primaryLanguage={analysis.result.primaryLanguage}
              onResetToInput={resetToInput}
            />

            {analysis.result.isMockFallback ? (
              <div className="mock-hint">
                <Info size={16} />
                <span>当前使用示例解析结果，可继续优化输入内容后重新解析。</span>
              </div>
            ) : null}

            <JobTargetSummary snapshot={battlePlan.snapshot} />
            <JobTargetKeywordGroups groups={battlePlan.keywordGroups} />

            <div className="job-target-middle">
              <div className="job-target-col">
                <JobTargetHeatmap items={battlePlan.heatmap} />
              </div>
              <div className="job-target-col">
                <JobTargetTrainingPlan plan={battlePlan.trainingPlan} />
              </div>
            </div>

            {/* 高风险挂点:单列全宽章节,和双列结构解耦 */}
            <JobTargetRiskPanel risks={battlePlan.risks} />

            {/* 最可能被问的 5 道题:轻量快速入口,放在专项题前面 */}
            <JobTargetPredictedQuestions
              questions={battlePlan.predictedQuestions}
              packId={analysis.packId}
              packQuestionIds={battlePlan.pack.questions.slice(0, 5).map((q) => q.id)}
            />

            {/* 岗位专项题预览:深入练习内容,更完整 */}
            <JobTargetQuestionPreview
              questions={analysis.workbench.questionPack.questions}
              packId={analysis.packId}
              primaryLanguage={analysis.result.primaryLanguage ?? null}
            />

            {/* 检索增强预览(RAG 预埋):支持信息 */}
            <JobTargetKnowledgeHints hints={analysis.workbench.ragContext.knowledgeHints} />

            {/* RAG v1:展示系统真实检索到的面试重点 */}
            <JobTargetRetrievedDocs docs={analysis.workbench.ragContext.retrievedDocs ?? []} />
          </>
        ) : (
          <section className="section-card">
            <h2 className="section-title">岗位作战面板</h2>
            <p className="section-meta">贴完 JD 或上传截图后，这里会出现：</p>
            <ul className="panel-preview">
              <li>岗位快照：方向、风格、难度</li>
              <li>技术栈与关键词：硬技能 + 工程化分两组</li>
              <li>面试考察热区：最看重的能力点</li>
              <li>最可能被问的 5 道题（可点击进入答题卡）</li>
              <li>岗位专项题预览:8-12 道岗位定制题,带考察点和为什么会被问</li>
              <li>检索增强预览:这个岗位最该补的知识点(RAG 预埋)</li>
              <li>最容易挂的点</li>
              <li>推荐训练方案：热身、模拟、追问</li>
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
