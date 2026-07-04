import { describe, expect, it } from "vitest";

import {
  ACTIVE_SPEECH_LEVEL,
  MIN_RECORDING_DURATION_MS,
  WEAK_SPEECH_LEVEL,
  computeNormalizedAudioLevel,
  evaluateRecordingQuality,
  getLiveInputHint,
  resolveLiveInputSignalState,
} from "./audio-input-health";

describe("voice/audio-input-health - computeNormalizedAudioLevel", () => {
  it("silence samples return 0", () => {
    expect(computeNormalizedAudioLevel(new Uint8Array([128, 128, 128, 128]))).toBe(0);
  });

  it("non-silence samples return a positive level", () => {
    expect(computeNormalizedAudioLevel(new Uint8Array([128, 180, 100, 160]))).toBeGreaterThan(0);
  });
});

describe("voice/audio-input-health - resolveLiveInputSignalState", () => {
  it("below weak threshold is silent", () => {
    expect(resolveLiveInputSignalState(WEAK_SPEECH_LEVEL - 0.001)).toBe("silent");
  });

  it("between weak and active thresholds is weak", () => {
    expect(resolveLiveInputSignalState(WEAK_SPEECH_LEVEL + 0.001)).toBe("weak");
  });

  it("above active threshold is active", () => {
    expect(resolveLiveInputSignalState(ACTIVE_SPEECH_LEVEL + 0.001)).toBe("active");
  });
});

describe("voice/audio-input-health - evaluateRecordingQuality", () => {
  it("blocks too-short recordings", () => {
    const result = evaluateRecordingQuality({
      durationMs: MIN_RECORDING_DURATION_MS - 1,
      peakLevel: ACTIVE_SPEECH_LEVEL,
      speechDetected: true,
    });

    expect(result.shouldUpload).toBe(false);
    expect(result.errorHint).toContain("太短");
  });

  it("blocks recordings with no detected speech", () => {
    const result = evaluateRecordingQuality({
      durationMs: MIN_RECORDING_DURATION_MS + 300,
      peakLevel: WEAK_SPEECH_LEVEL - 0.001,
      speechDetected: false,
    });

    expect(result.shouldUpload).toBe(false);
    expect(result.errorHint).toContain("没有检测到明显人声");
  });

  it("allows recordings with detected speech", () => {
    const result = evaluateRecordingQuality({
      durationMs: MIN_RECORDING_DURATION_MS + 300,
      peakLevel: ACTIVE_SPEECH_LEVEL,
      speechDetected: true,
    });

    expect(result.shouldUpload).toBe(true);
  });
});

describe("voice/audio-input-health - getLiveInputHint", () => {
  it("returns distinct hints for each signal state", () => {
    expect(getLiveInputHint("silent")).toContain("没检测到");
    expect(getLiveInputHint("weak")).toContain("声音有点小");
    expect(getLiveInputHint("active")).toContain("已检测到语音");
  });
});
