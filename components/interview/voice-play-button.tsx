"use client";

import { Pause, SpeakerHigh, Spinner } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

import { isAbortError, isLatestRequest } from "@/lib/voice/request-guard";
import type { VoiceTtsDebugInfo } from "@/lib/voice/voice-debug";

export interface VoicePlayButtonProps {
  /** 要播放的文本 */
  text: string;
  /** 场景 */
  scene?: "interview" | "pressure";
  /** 是否禁用 */
  disabled?: boolean;
  /**
   * v1 调试面板:语音合成诊断信息上报(仅在父页面开启 debug 时有意义)。
   * 不开启 debug 时父页面不会传此回调,本组件静默不报。
   */
  onDebugChange?: (payload: VoiceTtsDebugInfo) => void;
}

type PlayState = "idle" | "loading" | "playing" | "error" | "hidden";

export function VoicePlayButton({
  text,
  scene = "interview",
  disabled = false,
  onDebugChange,
}: VoicePlayButtonProps) {
  const [playState, setPlayState] = useState<PlayState>("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const textRef = useRef(text);

  // v4:TTS latest-wins + abort 保护
  // 请求 id:每次发起 play() 自增,异步回调里拿本地快照对比
  const ttsRequestIdRef = useRef(0);
  // AbortController:新请求开始前 abort 旧的,text 变化/unmount 也 abort
  const ttsAbortControllerRef = useRef<AbortController | null>(null);

  // v1 调试:统一上报辅助函数,只在父页面传入 onDebugChange 时才真正调用
  const emitDebug = (payload: VoiceTtsDebugInfo) => {
    onDebugChange?.({ ...payload, updatedAt: new Date().toISOString() });
  };

  function cleanupAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }

  /** v4:中断当前 pending 的 TTS 请求 */
  function abortPendingTts() {
    if (ttsAbortControllerRef.current) {
      ttsAbortControllerRef.current.abort();
      ttsAbortControllerRef.current = null;
    }
  }

  // 文本变化时清理旧音频 + 中断 pending TTS
  useEffect(() => {
    if (textRef.current !== text) {
      textRef.current = text;
      // v4:text 切换 -> 旧 TTS 请求失效
      ttsRequestIdRef.current++;
      abortPendingTts();
      cleanupAudio();
      setPlayState("idle");
      // v1 调试:text 变化重置
      emitDebug({
        playState: "idle",
        lastAction: "reset",
        result: "none",
        textLength: text.length,
        scene,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // 清理
  useEffect(() => {
    return () => {
      // v4:卸载时中断 pending TTS,旧请求结果不再挂到当前按钮
      ttsRequestIdRef.current++;
      abortPendingTts();
      cleanupAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function play() {
    if (disabled || !text.trim()) return;
    if (playState === "loading") return;

    // 如果已有音频,直接重播(不需要重新请求 TTS)
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      try {
        await audioRef.current.play();
        setPlayState("playing");
        // v1 调试:replay 成功
        emitDebug({
          playState: "playing",
          lastAction: "replay",
          result: "success",
          textLength: text.length,
          scene,
        });
      } catch {
        setPlayState("error");
        // v1 调试:replay 失败
        emitDebug({
          playState: "error",
          lastAction: "replay",
          result: "failed",
          textLength: text.length,
          scene,
        });
      }
      return;
    }

    // v4:发起新 TTS 请求前,先 abort 上一个 pending 的,自增 requestId
    abortPendingTts();
    const myRequestId = ++ttsRequestIdRef.current;
    const controller = new AbortController();
    ttsAbortControllerRef.current = controller;

    setPlayState("loading");
    // v1 调试:发起 fetch
    emitDebug({
      playState: "loading",
      lastAction: "fetch",
      result: "none",
      textLength: text.length,
      scene,
    });

    try {
      const response = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, scene }),
        cache: "no-store",
        signal: controller.signal,
      });

      // v4:旧请求的响应 -> 静默退出,不挂音频、不改 playState
      if (!isLatestRequest(myRequestId, ttsRequestIdRef.current)) return;

      if (response.status === 501) {
        // TTS 不可用,隐藏按钮
        setPlayState("hidden");
        // v1 调试:501 隐藏
        emitDebug({
          playState: "hidden",
          lastAction: "hidden-by-501",
          result: "hidden",
          textLength: text.length,
          scene,
        });
        return;
      }

      if (!response.ok) {
        setPlayState("error");
        // v1 调试:HTTP 非 2xx
        emitDebug({
          playState: "error",
          lastAction: "error",
          result: "failed",
          textLength: text.length,
          scene,
        });
        return;
      }

      const blob = await response.blob();
      // v4:blob 解析完再校验一次 latest,避免解析期间 text 被切换
      if (!isLatestRequest(myRequestId, ttsRequestIdRef.current)) return;

      if (blob.size === 0) {
        setPlayState("error");
        // v1 调试:空音频
        emitDebug({
          playState: "error",
          lastAction: "empty-audio",
          result: "empty-audio",
          textLength: text.length,
          scene,
        });
        return;
      }

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audioUrlRef.current = url;

      audio.onended = () => {
        // v4:只有最新请求的音频 onended 才改 playState
        if (isLatestRequest(myRequestId, ttsRequestIdRef.current)) {
          setPlayState("idle");
          // v1 调试:播放自然结束
          emitDebug({
            playState: "idle",
            lastAction: "success",
            result: "success",
            textLength: text.length,
            scene,
          });
        }
      };
      audio.onerror = () => {
        if (isLatestRequest(myRequestId, ttsRequestIdRef.current)) {
          setPlayState("error");
          // v1 调试:播放过程出错
          emitDebug({
            playState: "error",
            lastAction: "error",
            result: "failed",
            textLength: text.length,
            scene,
          });
        }
      };

      await audio.play();
      // v4:播放开始前再校验一次,避免 race
      if (!isLatestRequest(myRequestId, ttsRequestIdRef.current)) {
        // 已被新请求覆盖,清理本次音频
        cleanupAudio();
        return;
      }
      setPlayState("playing");
      // v1 调试:开始播放
      emitDebug({
        playState: "playing",
        lastAction: "success",
        result: "success",
        textLength: text.length,
        scene,
      });
    } catch (err) {
      // v4:旧请求被 abort 或被覆盖 -> 静默退出,不进 error
      if (!isLatestRequest(myRequestId, ttsRequestIdRef.current)) return;
      if (isAbortError(err)) {
        // 主动取消,不报错
        // v1 调试:abort 静默退出
        emitDebug({
          playState: "idle",
          lastAction: "abort",
          result: "aborted",
          textLength: text.length,
          scene,
        });
        return;
      }
      cleanupAudio();
      setPlayState("error");
      // v1 调试:其他异常
      emitDebug({
        playState: "error",
        lastAction: "error",
        result: "failed",
        textLength: text.length,
        scene,
      });
    } finally {
      // v4:只有最新请求才能清理 controller 引用
      if (isLatestRequest(myRequestId, ttsRequestIdRef.current)) {
        if (ttsAbortControllerRef.current === controller) {
          ttsAbortControllerRef.current = null;
        }
      }
    }
  }

  function pause() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlayState("idle");
    }
  }

  // TTS 不可用时隐藏
  if (playState === "hidden") return null;

  if (playState === "error") {
    // 出错后静默隐藏,不影响主流程
    return null;
  }

  return (
    <button
      type="button"
      className="btn btn-ghost voice-play-btn"
      onClick={playState === "playing" ? pause : play}
      disabled={disabled || !text.trim()}
      title={playState === "playing" ? "暂停播放" : "播放题目"}
    >
      {playState === "loading" && <Spinner size={16} />}
      {playState === "playing" && <Pause size={16} weight="fill" />}
      {playState === "idle" && <SpeakerHigh size={16} />}
      <span>{playState === "playing" ? "暂停" : playState === "loading" ? "加载中" : "播放题目"}</span>
    </button>
  );
}
