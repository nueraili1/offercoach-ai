export type LiveInputSignalState = "silent" | "weak" | "active";

export interface RecordingQualitySnapshot {
  durationMs: number;
  peakLevel: number;
  speechDetected: boolean;
}

export interface RecordingQualityDecision {
  shouldUpload: boolean;
  errorHint?: string;
}

export const MIN_RECORDING_DURATION_MS = 600;
export const ACTIVE_SPEECH_LEVEL = 0.035;
export const WEAK_SPEECH_LEVEL = 0.015;

export function computeNormalizedAudioLevel(samples: Uint8Array): number {
  if (samples.length === 0) return 0;

  let sumSquares = 0;
  for (const sample of samples) {
    const normalized = (sample - 128) / 128;
    sumSquares += normalized * normalized;
  }

  return Math.sqrt(sumSquares / samples.length);
}

export function resolveLiveInputSignalState(level: number): LiveInputSignalState {
  if (level >= ACTIVE_SPEECH_LEVEL) return "active";
  if (level >= WEAK_SPEECH_LEVEL) return "weak";
  return "silent";
}

export function evaluateRecordingQuality(
  snapshot: RecordingQualitySnapshot,
): RecordingQualityDecision {
  if (snapshot.durationMs < MIN_RECORDING_DURATION_MS) {
    return {
      shouldUpload: false,
      errorHint: "这段录音太短了，建议完整说完一句后再结束识别",
    };
  }

  if (!snapshot.speechDetected && snapshot.peakLevel < WEAK_SPEECH_LEVEL) {
    return {
      shouldUpload: false,
      errorHint: "这段录音里没有检测到明显人声，请检查麦克风后重新录音",
    };
  }

  return { shouldUpload: true };
}

export function getLiveInputHint(signalState: LiveInputSignalState): string {
  if (signalState === "active") {
    return "已检测到语音，可以继续说";
  }
  if (signalState === "weak") {
    return "声音有点小，尽量靠近麦克风";
  }
  return "暂时还没检测到明显人声";
}
