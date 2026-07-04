"use client";

import {
  ArrowClockwise,
  ArrowLineRight,
  Lightning,
  Microphone,
  Pause,
  Play,
  Spinner,
  Square,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

import { appendTranscript } from "@/lib/voice/text-append";
import {
  IDLE_HINT,
  PAUSED_HINT,
  PROCESSING_HINT,
  RECORDING_HINT,
  getReadyHintText,
} from "@/lib/voice/ready-hint";
import {
  getErrorHintForPhase,
  shouldShowRetryTranscription,
  type FailurePhase,
} from "@/lib/voice/can-retry";
import { isAbortError, isLatestRequest } from "@/lib/voice/request-guard";
import type { VoiceAsrDebugInfo } from "@/lib/voice/voice-debug";
import {
  ACTIVE_SPEECH_LEVEL,
  computeNormalizedAudioLevel,
  evaluateRecordingQuality,
  getLiveInputHint,
  resolveLiveInputSignalState,
  type LiveInputSignalState,
} from "@/lib/voice/audio-input-health";

export interface VoiceAnswerBoxProps {
  /** 当前文本值(受控) */
  value: string;
  /** 文本变化回调 */
  onChange: (text: string) => void;
  /** 是否禁用 */
  disabled?: boolean;
  /** 场景 */
  scene?: "interview" | "pressure";
  /** 识别开始回调 */
  onTranscriptionStart?: () => void;
  /** 识别结束回调 */
  onTranscriptionEnd?: () => void;
  /** 错误回调 */
  onError?: (message: string) => void;
  /**
   * 语音 processing 状态变化(v4 联动父页面 submit)。
   * true=正在识别,父页面应禁用提交按钮;false=识别结束。
   */
  onBusyChange?: (busy: boolean) => void;
  /**
   * v1 调试面板:语音诊断信息上报(仅在父页面开启 debug 时有意义)。
   * 不开启 debug 时父页面不会传此回调,本组件静默不报。
   */
  onDebugChange?: (payload: VoiceAsrDebugInfo) => void;
}

/**
 * 录音会话状态机:
 *  - idle:未开始
 *  - recording:录音中
 *  - paused:已暂停(可继续)
 *  - processing:正在识别
 *  - ready:识别完成(可"继续补录"或"重新录音")
 *  - error:出错
 */
type VoiceState =
  | "idle"
  | "recording"
  | "paused"
  | "processing"
  | "ready"
  | "error";

/**
 * 本次上传的录音语义:
 *  - first:首次录音,识别结果直接 replace textarea
 *  - append:继续补录,识别结果 append 到 textarea 末尾
 */
type UploadMode = "first" | "append";

const MAX_RECORDING_SECONDS = 90;

export function VoiceAnswerBox({
  value,
  onChange,
  disabled = false,
  scene = "interview",
  onTranscriptionStart,
  onTranscriptionEnd,
  onError,
  onBusyChange,
  onDebugChange,
}: VoiceAnswerBoxProps) {
  // v1 调试:统一上报辅助函数,只在父页面传入 onDebugChange 时才真正调用,
  // 不开启 debug 时零开销。
  const emitDebug = (payload: VoiceAsrDebugInfo) => {
    onDebugChange?.({ ...payload, updatedAt: new Date().toISOString() });
  };

  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [supported, setSupported] = useState(true);
  const [liveInputLevel, setLiveInputLevel] = useState(0);
  const [liveInputSignalState, setLiveInputSignalState] =
    useState<LiveInputSignalState>("silent");
  // 标记本次回填文本是否走的是 mock fallback(用于 ready 态文案区分)
  // true:语音服务不可用,已填入演示文本 -> 提示用户修改后提交
  // false:真实识别成功 -> 显示正常"识别完成"文案
  const [usedMockFallback, setUsedMockFallback] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const levelTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // 多段 chunks:即使浏览器不支持原生 pause/resume,
  // 也可以通过 stop+start 收集多段 blob,最后合并
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // 本次录音语义:first(首次,replace) / append(补录,append)
  // uploadAndTranscribe 时读这个 ref 决定是 replace 还是 append
  const uploadModeRef = useRef<UploadMode>("first");
  // 浏览器是否支持 MediaRecorder 原生 pause/resume
  const nativePauseSupportedRef = useRef<boolean>(true);
  // 降级暂停时,标记 onstop 不要上传
  const suspendedForPauseRef = useRef<boolean>(false);
  const recordingStartedAtRef = useRef<number | null>(null);
  const accumulatedRecordingMsRef = useRef(0);
  const peakInputLevelRef = useRef(0);
  const speechDetectedRef = useRef(false);
  const qualityTelemetryAvailableRef = useRef(false);

  // === 收口优化 v4:失败恢复路径 ===
  // 最近一次录音形成的 blob(用于"重新识别一次",不重录只重发)
  // stopAndUpload 生成 blob 后写入;识别失败后保留,允许用户重试
  // reset() 或新一轮 startRecording() 时清空
  const lastRecordedBlobRef = useRef<Blob | null>(null);
  // 失败发生阶段:recording(录音失败)/ transcription(识别失败)/ unknown
  // 用于决定是否显示"重新识别一次"按钮 + 选文案
  const [failurePhase, setFailurePhase] = useState<FailurePhase>("unknown");

  // === 稳定性优化 v4:防重入 + latest-wins ===
  // ASR 请求 id:每次发起 uploadAndTranscribe 前自增,异步回调里拿本地快照对比,
  // 不是最新则静默退出,避免旧请求把结果写回 UI
  const asrRequestIdRef = useRef(0);
  // ASR AbortController:新请求开始前 abort 旧的,reset/unmount 时也 abort
  const asrAbortControllerRef = useRef<AbortController | null>(null);
  // 录音代际 token:每开始一轮新录音自增,旧 onstop 回调拿过期 token 直接 no-op
  const recordingGenRef = useRef(0);
  // 是否已经为当前 onstop 触发过 upload(防止重复 stop 导致重复上传)
  const uploadDispatchedRef = useRef(false);

  /** 中断当前 pending 的 ASR 请求(reset / 新录音 / retry / unmount 时调用) */
  function abortPendingTranscription() {
    if (asrAbortControllerRef.current) {
      asrAbortControllerRef.current.abort();
      asrAbortControllerRef.current = null;
    }
  }

  /** 通知父页面语音 processing 状态变化 */
  function notifyBusyChange(busy: boolean) {
    onBusyChange?.(busy);
  }

  // 检测浏览器是否支持 MediaRecorder
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setSupported(false);
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setSupported(false);
      return;
    }
    // 探测原生 pause/resume 支持(老 Safari 可能没有)
    const probe = new MediaRecorder(streamRef.current ?? new MediaStream());
    nativePauseSupportedRef.current =
      typeof probe.pause === "function" && typeof probe.resume === "function";
  }, []);

  // 清理
  useEffect(() => {
    return () => {
      stopTimer();
      stopAudioMonitor();
      // v4:卸载时中断 pending ASR,旧代际标记失效
      abortPendingTranscription();
      recordingGenRef.current++;
      asrRequestIdRef.current++;
      notifyBusyChange(false);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startTimer() {
    // 暂停后继续:不重置秒数,继续累加
    if (recordSeconds === 0 || voiceState === "idle") {
      setRecordSeconds(0);
    }
    timerRef.current = setInterval(() => {
      setRecordSeconds((s) => {
        if (s + 1 >= MAX_RECORDING_SECONDS) {
          // 达到上限自动结束并识别
          stopAndUpload();
          return MAX_RECORDING_SECONDS;
        }
        return s + 1;
      });
    }, 1000);
  }

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function stopAudioMonitor() {
    if (levelTimerRef.current) {
      clearInterval(levelTimerRef.current);
      levelTimerRef.current = null;
    }
    audioSourceRef.current?.disconnect();
    analyserRef.current?.disconnect();
    audioSourceRef.current = null;
    analyserRef.current = null;
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    setLiveInputLevel(0);
    setLiveInputSignalState("silent");
  }

  function beginRecordingClock() {
    recordingStartedAtRef.current = Date.now();
  }

  function captureRecordedDuration() {
    if (recordingStartedAtRef.current !== null) {
      accumulatedRecordingMsRef.current += Date.now() - recordingStartedAtRef.current;
      recordingStartedAtRef.current = null;
    }
  }

  function startAudioMonitor(stream: MediaStream) {
    if (typeof window === "undefined") return;

    const AudioContextCtor =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextCtor) return;

    stopAudioMonitor();

    const audioContext = new AudioContextCtor();
    const analyser = audioContext.createAnalyser();
    const source = audioContext.createMediaStreamSource(stream);
    const sampleBuffer = new Uint8Array(2048);

    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.85;
    source.connect(analyser);

    audioContextRef.current = audioContext;
    analyserRef.current = analyser;
    audioSourceRef.current = source;
    qualityTelemetryAvailableRef.current = true;

    if (audioContext.state === "suspended") {
      void audioContext.resume().catch(() => undefined);
    }

    levelTimerRef.current = setInterval(() => {
      analyser.getByteTimeDomainData(sampleBuffer);
      const level = computeNormalizedAudioLevel(sampleBuffer);
      setLiveInputLevel(level);
      setLiveInputSignalState(resolveLiveInputSignalState(level));
      peakInputLevelRef.current = Math.max(peakInputLevelRef.current, level);
      if (level >= ACTIVE_SPEECH_LEVEL) {
        speechDetectedRef.current = true;
      }
    }, 120);
  }

  async function startRecording() {
    if (disabled || !supported) return;

    // v4:新一轮录音 -> 旧代际失效,中断 pending ASR,重置 upload 哨兵
    recordingGenRef.current++;
    abortPendingTranscription();
    uploadDispatchedRef.current = false;

    // 捕获当前代际,旧 onstop 回调拿过期 token 直接 no-op
    const myGen = recordingGenRef.current;

    try {
      setErrorMsg("");
      setUsedMockFallback(false);
      setLiveInputLevel(0);
      setLiveInputSignalState("silent");
      // 开始新一轮录音时,清掉上一轮的 blob 和失败标记
      lastRecordedBlobRef.current = null;
      setFailurePhase("unknown");
      accumulatedRecordingMsRef.current = 0;
      peakInputLevelRef.current = 0;
      speechDetectedRef.current = false;
      suspendedForPauseRef.current = false;
      qualityTelemetryAvailableRef.current = false;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // 用户可能在 await 期间又点了开始新一轮录音,这里检查代际
      if (myGen !== recordingGenRef.current) {
        // 已经被新一轮覆盖,丢弃本次获取的 stream
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";

      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        // v4:旧代际的 onstop 必须忽略,避免上一轮收尾污染下一轮
        if (myGen !== recordingGenRef.current) return;
        if (suspendedForPauseRef.current) {
          return;
        }
        // 防止重复 stop 导致同一段录音被重复上传
        if (uploadDispatchedRef.current) return;
        uploadDispatchedRef.current = true;
        // 多段 chunks 合并成单个 blob 上传
        // 即使中途用过 stop+start 降级 pause,所有片段都在 chunksRef 里
        const blob = new Blob(chunksRef.current, { type: mimeType });
        // 收口优化:保留 blob,识别失败后可用于"重新识别一次"
        const quality = evaluateRecordingQuality({
          durationMs: accumulatedRecordingMsRef.current,
          peakLevel: qualityTelemetryAvailableRef.current
            ? peakInputLevelRef.current
            : ACTIVE_SPEECH_LEVEL,
          speechDetected: qualityTelemetryAvailableRef.current
            ? speechDetectedRef.current
            : true,
        });

        if (!quality.shouldUpload) {
          lastRecordedBlobRef.current = null;
          setUsedMockFallback(false);
          setFailurePhase("recording");
          setErrorMsg(quality.errorHint ?? "录音还不够清晰，请重新录音");
          setVoiceState("error");
          onError?.(quality.errorHint ?? "录音质量不足");
          return;
        }

        lastRecordedBlobRef.current = blob;
        uploadAndTranscribe(blob);
      };

      recorder.start();
      // requestData 确保即使没 stop 也能拿到数据
      // (部分浏览器只在 stop 时才触发 ondataavailable)
      mediaRecorderRef.current = recorder;
      startAudioMonitor(stream);
      beginRecordingClock();
      // 默认首次录音;如果是补录场景,调用方会先设 uploadModeRef
      if (uploadModeRef.current !== "append") {
        uploadModeRef.current = "first";
      }
      setVoiceState("recording");
      startTimer();
      // v1 调试:开始录音
      emitDebug({
        state: "recording",
        resultSource: "none",
        failurePhase: "unknown",
        inputLength: value.length,
      });
    } catch (err) {
      // 录音阶段失败:无 blob 可重试,标记为 recording 失败
      setFailurePhase("recording");
      lastRecordedBlobRef.current = null;
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setErrorMsg("未获得麦克风权限，可继续使用文字输入");
        setVoiceState("error");
        onError?.("未获得麦克风权限，可继续使用文字输入");
        emitDebug({
          state: "error",
          resultSource: "none",
          failurePhase: "recording",
          failureReason: "NotAllowedError",
          inputLength: value.length,
        });
      } else {
        setErrorMsg("录音启动失败，可直接文字作答");
        setVoiceState("error");
        onError?.("录音启动失败");
        emitDebug({
          state: "error",
          resultSource: "none",
          failurePhase: "recording",
          failureReason: err instanceof Error ? err.message : "录音启动失败",
          inputLength: value.length,
        });
      }
    }
  }

  function pauseRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== "recording") return;

    if (nativePauseSupportedRef.current && typeof recorder.pause === "function") {
      // 原生支持 pause:直接暂停,保留同一个 MediaRecorder
      captureRecordedDuration();
      stopAudioMonitor();
      recorder.pause();
      stopTimer();
      setVoiceState("paused");
      // v1 调试:暂停(原生)
      emitDebug({ state: "paused", resultSource: "none", inputLength: value.length });
    } else {
      // 降级:停止当前片段采集(数据已进 chunksRef),但不触发 onstop 上传
      // 继续录音时新开一段 MediaRecorder,继续往 chunksRef 推
      recorder.stop();
      // 注意:onstop 会触发,但我们在 onstop 里要区分"真结束"和"降级暂停"
      // 用一个标记位 suspendedForPauseRef 控制
      suspendedForPauseRef.current = true;
      captureRecordedDuration();
      stopAudioMonitor();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      stopTimer();
      setVoiceState("paused");
      // v1 调试:暂停(降级)
      emitDebug({ state: "paused", resultSource: "none", inputLength: value.length });
    }
  }

  async function resumeRecording() {
    const recorder = mediaRecorderRef.current;
    // 捕获当前代际,降级 resume 期间如果用户又开了新一轮录音,这里要能识别
    const myGen = recordingGenRef.current;

    if (nativePauseSupportedRef.current && recorder && typeof recorder.resume === "function") {
      // 原生 resume:继续同一段
      recorder.resume();
      if (streamRef.current) {
        startAudioMonitor(streamRef.current);
      }
      beginRecordingClock();
      setVoiceState("recording");
      // 计时继续(不重置)
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => {
          if (s + 1 >= MAX_RECORDING_SECONDS) {
            stopAndUpload();
            return MAX_RECORDING_SECONDS;
          }
          return s + 1;
        });
      }, 1000);
    } else {
      // 降级:重新 getUserMedia + 新 MediaRecorder,继续往同一个 chunksRef 推
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // v4:resume 期间用户可能又点了开始新一轮录音,代际变了就丢弃
        if (myGen !== recordingGenRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/mp4";
        const newRecorder = new MediaRecorder(stream, { mimeType });
        newRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        newRecorder.onstop = () => {
          // v4:旧代际的 onstop 必须忽略
          if (myGen !== recordingGenRef.current) return;
          // 只有真结束时才上传,降级暂停期间不上传
          if (!suspendedForPauseRef.current) {
            if (uploadDispatchedRef.current) return;
            uploadDispatchedRef.current = true;
            const blob = new Blob(chunksRef.current, { type: mimeType });
            // 收口优化:保留 blob
            const quality = evaluateRecordingQuality({
              durationMs: accumulatedRecordingMsRef.current,
              peakLevel: qualityTelemetryAvailableRef.current
                ? peakInputLevelRef.current
                : ACTIVE_SPEECH_LEVEL,
              speechDetected: qualityTelemetryAvailableRef.current
                ? speechDetectedRef.current
                : true,
            });

            if (!quality.shouldUpload) {
              lastRecordedBlobRef.current = null;
              setUsedMockFallback(false);
              setFailurePhase("recording");
              setErrorMsg(quality.errorHint ?? "录音还不够清晰，请重新录音");
              setVoiceState("error");
              onError?.(quality.errorHint ?? "录音质量不足");
              return;
            }

            lastRecordedBlobRef.current = blob;
            uploadAndTranscribe(blob);
          }
        };
        newRecorder.start();
        mediaRecorderRef.current = newRecorder;
        suspendedForPauseRef.current = false;
        startAudioMonitor(stream);
        beginRecordingClock();
        setVoiceState("recording");
        // 计时继续
        timerRef.current = setInterval(() => {
          setRecordSeconds((s) => {
            if (s + 1 >= MAX_RECORDING_SECONDS) {
              stopAndUpload();
              return MAX_RECORDING_SECONDS;
            }
            return s + 1;
          });
        }, 1000);
      } catch (err) {
        // 录音阶段失败
        setFailurePhase("recording");
        const msg = err instanceof Error ? err.message : "继续录音失败";
        setErrorMsg(`继续录音失败：${msg}`);
        setVoiceState("error");
      }
    }
  }

  function stopAndUpload() {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    // 确保 onstop 时知道要上传(清除降级暂停标记)
    suspendedForPauseRef.current = false;
    captureRecordedDuration();
    stopAudioMonitor();

    // v4:防重复 stop 导致重复上传(同一代际只允许 dispatch 一次)
    if (uploadDispatchedRef.current) {
      // 已经触发过 onstop,只清理资源
      if (recorder.state === "recording" || recorder.state === "paused") {
        recorder.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      stopTimer();
      return;
    }

    if (recorder.state === "recording" || recorder.state === "paused") {
      recorder.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
    stopTimer();
  }

  async function uploadAndTranscribe(blob: Blob) {
    // v4:新请求开始前,先 abort 上一个 pending 的 ASR,自增 requestId
    abortPendingTranscription();
    const myRequestId = ++asrRequestIdRef.current;
    const controller = new AbortController();
    asrAbortControllerRef.current = controller;
    // v1 调试:记录本次请求开始时间,用于计算 durationMs
    const startedAt = Date.now();

    setVoiceState("processing");
    notifyBusyChange(true);
    onTranscriptionStart?.();
    // v1 调试:进入 processing
    emitDebug({
      state: "processing",
      resultSource: "none",
      inputLength: value.length,
    });

    try {
      const formData = new FormData();
      formData.append("file", blob, "audio.webm");
      formData.append("scene", scene);
      // mixed 模式:中英混合识别,技术名词保留英文原词
      formData.append("mode", "mixed");

      const response = await fetch("/api/voice/asr", {
        method: "POST",
        body: formData,
        cache: "no-store",
        signal: controller.signal,
      });

      // v4:旧请求的响应 -> 静默退出,不改 UI
      if (!isLatestRequest(myRequestId, asrRequestIdRef.current)) return;

      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { message?: string };
        throw new Error(data.message ?? "识别失败");
      }

      const result = await response.json() as {
        text: string;
        isMockFallback?: boolean;
        // v3 新增诊断字段(可选,仅用于开发环境调试,UI 不展示)
        attemptCount?: number;
        usedRetry?: boolean;
        failureReason?: string;
        errorCategory?: string;
        recognitionMode?: string;
      };

      // v4:解析完再校验一次 latest,避免解析期间被覆盖
      if (!isLatestRequest(myRequestId, asrRequestIdRef.current)) return;

      // 开发环境:console.debug 诊断信息,便于联调(生产环境无影响)
      // 不在正式 UI 里暴露 TLS / WebSocket / timeout / provider 等技术错误
      if (process.env.NODE_ENV === "development") {
        // eslint-disable-next-line no-console
        console.debug("[voice/asr] diag:", {
          isMockFallback: result.isMockFallback,
          attemptCount: result.attemptCount,
          usedRetry: result.usedRetry,
          errorCategory: result.errorCategory,
          recognitionMode: result.recognitionMode,
          failureReason: result.failureReason,
        });
      }

      const durationMs = Date.now() - startedAt;

      if (result.text) {
        const isMockFallback = result.isMockFallback === true;

        // 首次录音:replace;继续补录:append 到末尾
        // append 时如果走到 mock fallback,只进入 ready 提示用户重试,
        // 不把演示文本混进真实答案
        if (uploadModeRef.current === "append") {
          if (!isMockFallback) {
            onChange(appendTranscript(value, result.text));
          }
        } else {
          onChange(result.text);
        }
        // 记录是否走了 mock fallback,ready 态文案据此区分
        // 真实识别成功 -> "识别完成"
        // mock 降级 -> "当前为演示文本,可修改后提交"
        setUsedMockFallback(isMockFallback);
        setFailurePhase("unknown");
        setVoiceState("ready");
        // v1 调试:ASR 成功(real / mock)
        emitDebug({
          state: "ready",
          resultSource: isMockFallback ? "mock" : "real",
          recognitionMode: result.recognitionMode,
          attemptCount: result.attemptCount,
          usedRetry: result.usedRetry,
          failurePhase: "unknown",
          errorCategory: "none",
          durationMs,
          inputLength: (uploadModeRef.current === "append" ? value.length : 0) + result.text.length,
        });
      } else {
        // 识别阶段失败:有 blob 可重试
        setFailurePhase("transcription");
        setErrorMsg(
          getErrorHintForPhase({
            failurePhase: "transcription",
            hasLastRecordedBlob: !!lastRecordedBlobRef.current,
          }),
        );
        setVoiceState("error");
        onError?.("识别结果为空");
        // v1 调试:识别结果为空(transcription 失败)
        emitDebug({
          state: "error",
          resultSource: "none",
          recognitionMode: result.recognitionMode,
          attemptCount: result.attemptCount,
          usedRetry: result.usedRetry,
          failurePhase: "transcription",
          errorCategory: result.errorCategory ?? "unknown",
          failureReason: result.failureReason ?? "识别结果为空",
          durationMs,
          inputLength: value.length,
        });
      }
    } catch (err) {
      // v4:旧请求被 abort 或被覆盖 -> 静默退出,不进 error UI
      if (!isLatestRequest(myRequestId, asrRequestIdRef.current)) return;
      if (isAbortError(err)) {
        // 主动取消,不报错、不弹失败文案、不触发 mock fallback
        // v1 调试:abort 静默退出(单独标记,不进 error)
        emitDebug({
          state: "idle",
          resultSource: "none",
          failurePhase: "unknown",
          errorCategory: "aborted",
          failureReason: "user aborted",
          durationMs: Date.now() - startedAt,
          inputLength: value.length,
        });
        return;
      }
      // 识别阶段失败:网络/TLS/超时等,有 blob 可重试
      setFailurePhase("transcription");
      setErrorMsg(
        getErrorHintForPhase({
          failurePhase: "transcription",
          hasLastRecordedBlob: !!lastRecordedBlobRef.current,
        }),
      );
      setVoiceState("error");
      const msg = err instanceof Error ? err.message : "识别失败";
      onError?.(msg);
      // v1 调试:识别异常(网络/超时/provider 等)
      emitDebug({
        state: "error",
        resultSource: "none",
        failurePhase: "transcription",
        errorCategory: "unknown",
        failureReason: msg,
        durationMs: Date.now() - startedAt,
        inputLength: value.length,
      });
    } finally {
      // v4:只有最新请求才能触发 onTranscriptionEnd 和 busy=false
      if (isLatestRequest(myRequestId, asrRequestIdRef.current)) {
        onTranscriptionEnd?.();
        notifyBusyChange(false);
        // 清理 controller 引用(避免持有已完成的请求)
        if (asrAbortControllerRef.current === controller) {
          asrAbortControllerRef.current = null;
        }
      }
    }
  }

  /**
   * 收口优化 v4:"重新识别一次"
   * 拿最近一次录好的 blob 重新走 uploadAndTranscribe,不重录。
   * 适用于网络抖动 / TLS 握手失败 / 超时这类瞬时问题。
   * v4:uploadAndTranscribe 内部已有 latest-wins + abort 保护,
   *    这里发起 retry 会自动 abort 掉上一个 pending 请求。
   */
  function retryLastTranscription() {
    const blob = lastRecordedBlobRef.current;
    if (!blob) return;
    // 重置 upload 哨兵,允许 retry 重新走一次 onstop -> upload 路径(其实 retry 直接走 upload,
    // 不经 onstop,但保险起见保持一致性)
    uploadDispatchedRef.current = false;
    // 复用上次的 uploadMode:首次 replace / 补录 append
    uploadAndTranscribe(blob);
  }

  function reset() {
    // v4:reset 时中断 pending ASR,旧代际失效,旧请求结果不再回写 UI
    abortPendingTranscription();
    recordingGenRef.current++;
    asrRequestIdRef.current++;
    uploadDispatchedRef.current = false;
    notifyBusyChange(false);

    stopAudioMonitor();
    setVoiceState("idle");
    setErrorMsg("");
    setRecordSeconds(0);
    setLiveInputLevel(0);
    setLiveInputSignalState("silent");
    setUsedMockFallback(false);
    uploadModeRef.current = "first";
    accumulatedRecordingMsRef.current = 0;
    peakInputLevelRef.current = 0;
    speechDetectedRef.current = false;
    qualityTelemetryAvailableRef.current = false;
    recordingStartedAtRef.current = null;
    // 清空失败恢复状态
    lastRecordedBlobRef.current = null;
    setFailurePhase("unknown");
    // v1 调试:reset
    emitDebug({
      state: "idle",
      resultSource: "none",
      failurePhase: "unknown",
      inputLength: 0,
    });
  }

  /** 继续补录:开启新一轮录音,但语义是 append */
  function startAppendRecording() {
    // 首次录音语义切换为"补录"
    // 如果上一轮是 mock fallback,提示用户建议重新录音(避免 mock 文本和真实文本混在一起)
    if (usedMockFallback) {
      // mock fallback 时不开放"继续补录",只允许重新录音,体验更自洽
      // 这里直接走 reset + 重新录音流程,让用户获得真实识别
      reset();
      startRecording();
      return;
    }
    uploadModeRef.current = "append";
    setRecordSeconds(0);
    startRecording();
  }

  // 不支持录音时隐藏组件
  if (!supported) return null;

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  // 收口优化:是否显示"重新识别一次"按钮
  const showRetryTranscription = shouldShowRetryTranscription({
    voiceState,
    hasLastRecordedBlob: !!lastRecordedBlobRef.current,
    failurePhase,
  });

  // error 态文案:由 getErrorHintForPhase 推断,避免暴露底层技术错误
  const displayErrorMsg =
    voiceState === "error"
      ? errorMsg || getErrorHintForPhase({
          failurePhase,
          hasLastRecordedBlob: !!lastRecordedBlobRef.current,
        })
      : errorMsg;

  return (
    <div className="voice-answer-box">
      {voiceState === "idle" && (
        <div className="voice-idle-bar">
          <button
            type="button"
            className="btn btn-ghost voice-btn-record"
            onClick={startRecording}
            disabled={disabled}
          >
            <Microphone size={16} />
            开始录音
          </button>
          <span className="voice-idle-hint">{IDLE_HINT}</span>
        </div>
      )}

      {voiceState === "recording" && (
        <div className="voice-recording-bar">
          <span className="voice-recording-dot" />
          <span className="voice-recording-time">{formatTime(recordSeconds)}</span>
          <span className="voice-recording-hint">{RECORDING_HINT}</span>
          <span className={`voice-signal-chip voice-signal-${liveInputSignalState}`}>
            {getLiveInputHint(liveInputSignalState)}
          </span>
          <span className="voice-signal-meter" aria-hidden="true">
            <span
              className="voice-signal-meter-fill"
              style={{ width: `${Math.min(100, Math.round(liveInputLevel * 1400))}%` }}
            />
          </span>
          <button
            type="button"
            className="btn btn-ghost voice-btn-pause"
            onClick={pauseRecording}
            disabled={disabled}
            title="暂停录音,整理一下思路"
          >
            <Pause size={14} />
            暂停录音
          </button>
          <button
            type="button"
            className="btn btn-primary voice-btn-stop"
            onClick={stopAndUpload}
            disabled={disabled}
          >
            <Square size={14} weight="fill" />
            结束并识别
          </button>
        </div>
      )}

      {voiceState === "paused" && (
        <div className="voice-paused-bar">
          <span className="voice-paused-time">{formatTime(recordSeconds)}</span>
          <span className="voice-paused-hint">{PAUSED_HINT}</span>
          <span className={`voice-signal-chip voice-signal-${liveInputSignalState}`}>
            {speechDetectedRef.current ? "这一段已录到语音，可继续补充" : "这一段还没录到明显人声"}
          </span>
          <button
            type="button"
            className="btn btn-ghost voice-btn-resume"
            onClick={resumeRecording}
            disabled={disabled}
          >
            <Play size={14} weight="fill" />
            继续录音
          </button>
          <button
            type="button"
            className="btn btn-primary voice-btn-stop"
            onClick={stopAndUpload}
            disabled={disabled}
          >
            <Square size={14} weight="fill" />
            结束并识别
          </button>
        </div>
      )}

      {voiceState === "processing" && (
        <div className="voice-processing-bar">
          <Spinner size={16} />
          <span>{PROCESSING_HINT}</span>
        </div>
      )}

      {voiceState === "ready" && (
        <div className="voice-ready-bar">
          <span className="voice-ready-text">
            {getReadyHintText(usedMockFallback)}
          </span>
          {/* mock fallback 时不显示"继续补录",只允许重新录音,避免演示文本和真实文本拼一起 */}
          {!usedMockFallback && (
            <button
              type="button"
              className="btn btn-ghost voice-btn-append"
              onClick={startAppendRecording}
              disabled={disabled}
              title="再说一段,追加到现有内容后面"
            >
              <ArrowLineRight size={14} />
              继续补录
            </button>
          )}
          {/* mock fallback 时:如果有 blob 仍允许"重新识别一次",让用户再搏一次真实识别 */}
          {usedMockFallback && lastRecordedBlobRef.current && (
            <button
              type="button"
              className="btn btn-ghost voice-btn-retry-once"
              onClick={retryLastTranscription}
              disabled={disabled}
              title="拿刚才的录音再试一次真实识别"
            >
              <Lightning size={14} />
              重新识别一次
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost voice-btn-redo"
            onClick={reset}
            disabled={disabled}
          >
            <ArrowClockwise size={14} />
            重新录音
          </button>
        </div>
      )}

      {voiceState === "error" && (
        <div className="voice-error-bar">
          <span className="voice-error-text">{displayErrorMsg}</span>
          {/* 轻恢复:识别阶段失败 + 有 blob -> "重新识别一次" */}
          {showRetryTranscription && (
            <button
              type="button"
              className="btn btn-primary voice-btn-retry-once"
              onClick={retryLastTranscription}
              disabled={disabled}
              title="拿刚才的录音再试一次,适合网络抖动"
            >
              <Lightning size={14} weight="fill" />
              重新识别一次
            </button>
          )}
          {/* 重恢复:始终保留"重新录音" */}
          <button
            type="button"
            className="btn btn-ghost voice-btn-retry"
            onClick={reset}
            disabled={disabled}
          >
            <ArrowClockwise size={14} />
            重新录音
          </button>
        </div>
      )}
    </div>
  );
}
