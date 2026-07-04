/**
 * v3 稳定性增强:阿里云 ASR retry / timeout / 错误分类 单元测试
 *
 * 通过注入 fake AsrWebSocketRunner 和 fake transcoder,模拟:
 *  - retry 成功路径(第 1 次 TLS 失败 → 第 2 次成功)
 *  - retry 耗尽路径(连续 3 次失败 → 抛错)
 *  - 不可重试错误立即抛出(auth / provider)
 *  - 诊断信息透传(attempt / usedRetry / errorCategory)
 *  - mixed 模式 language_hints 仍为 ["zh","en"]
 *
 * 不依赖真实 WebSocket / ffmpeg,纯逻辑测试。
 */
import { describe, expect, it, vi, beforeEach } from "vitest";

import {
  transcribeViaAliyunWithDiagnostics,
  resolveLanguageHints,
  type AsrWebSocketRunner,
} from "./aliyun-asr";

const baseParams = {
  apiKey: "sk-test",
  model: "paraformer-realtime-8k-v2",
  audioBuffer: Buffer.from([0x01, 0x02, 0x03]),
  sampleRate: 8000,
  mode: "mixed" as const,
};

/** fake transcoder:直接返回固定 PCM buffer,不调 ffmpeg */
const fakeTranscoder = vi.fn(async () =>
  Buffer.from([0x01, 0x02, 0x03, 0x04]),
);

describe("voice/aliyun-asr — retry 逻辑", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    fakeTranscoder.mockResolvedValue(Buffer.from([0x01, 0x02, 0x03, 0x04]));
  });

  it("retry 成功路径:第 1 次 TLS 失败 → 第 2 次成功 → 返回真实文本,不走 mock", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      if (calls === 1) {
        // 模拟 TLS 握手失败(可重试)
        throw new Error(
          "Client network socket disconnected before secure TLS connection was established",
        );
      }
      // 第 2 次成功
      return "我在做后端实习,主要用 redis 和 mysql";
    };

    const result = await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(calls).toBe(2);
    expect(result.text).toBe("我在做后端实习,主要用 Redis 和 MySQL");
    expect(result.diagnostics.attempt).toBe(2);
    expect(result.diagnostics.usedRetry).toBe(true);
    expect(result.diagnostics.errorCategory).toBe("none");
    expect(result.diagnostics.finalReason).toBe("success");
  });

  it("retry 耗尽路径:连续 3 次可重试失败 → 抛错给上层", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      throw new Error(
        "Client network socket disconnected before secure TLS connection was established",
      );
    };

    await expect(
      transcribeViaAliyunWithDiagnostics(
        baseParams,
        fakeRunner,
        fakeTranscoder,
      ),
    ).rejects.toThrow(/TLS connection was established/);

    // 总共尝试 3 次(首次 + 2 次重试)
    expect(calls).toBe(3);
  });

  it("不可重试错误(auth 401):立即抛出,不重试", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      throw new Error("WebSocket error: Unexpected server response: 401");
    };

    await expect(
      transcribeViaAliyunWithDiagnostics(
        baseParams,
        fakeRunner,
        fakeTranscoder,
      ),
    ).rejects.toThrow(/401/);

    // 不可重试,只调用 1 次
    expect(calls).toBe(1);
  });

  it("不可重试错误(provider InvalidParameter):立即抛出,不重试", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      throw new Error("阿里云 ASR 失败: InvalidParameter: model not found");
    };

    await expect(
      transcribeViaAliyunWithDiagnostics(
        baseParams,
        fakeRunner,
        fakeTranscoder,
      ),
    ).rejects.toThrow(/InvalidParameter/);

    expect(calls).toBe(1);
  });

  it("首次成功:不重试,usedRetry=false,attempt=1", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      return "识别成功";
    };

    const result = await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(calls).toBe(1);
    expect(result.text).toBe("识别成功");
    expect(result.diagnostics.attempt).toBe(1);
    expect(result.diagnostics.usedRetry).toBe(false);
  });

  it("第 3 次成功:usedRetry=true,attempt=3", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      if (calls < 3) {
        throw new Error("socket hang up");
      }
      return "第三次成功";
    };

    const result = await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(calls).toBe(3);
    expect(result.text).toBe("第三次成功");
    expect(result.diagnostics.attempt).toBe(3);
    expect(result.diagnostics.usedRetry).toBe(true);
  });

  it("timeout 类错误可重试:第 1 次 connect timeout → 第 2 次成功", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      if (calls === 1) {
        throw new Error("connect timeout: WebSocket 握手超时");
      }
      return "成功";
    };

    const result = await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(calls).toBe(2);
    expect(result.text).toBe("成功");
    expect(result.diagnostics.usedRetry).toBe(true);
  });

  it("recognition timeout 也可重试", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      if (calls === 1) {
        throw new Error(
          "recognition timeout: task-started 后未收到 task-finished",
        );
      }
      return "ok";
    };

    const result = await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(calls).toBe(2);
    expect(result.diagnostics.usedRetry).toBe(true);
  });

  it("总超时错误也可重试", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      if (calls === 1) {
        throw new Error("阿里云 ASR 超时(总超时)");
      }
      return "ok";
    };

    const result = await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(calls).toBe(2);
    expect(result.diagnostics.usedRetry).toBe(true);
  });

  it("unknown 错误不重试(保守策略)", async () => {
    let calls = 0;
    const fakeRunner: AsrWebSocketRunner = async () => {
      calls++;
      throw new Error("阿里云 ASR WebSocket 错误: something weird");
    };

    await expect(
      transcribeViaAliyunWithDiagnostics(
        baseParams,
        fakeRunner,
        fakeTranscoder,
      ),
    ).rejects.toThrow(/something weird/);

    expect(calls).toBe(1);
  });
});

describe("voice/aliyun-asr — 诊断信息", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    fakeTranscoder.mockResolvedValue(Buffer.from([0x01, 0x02, 0x03]));
  });

  it("成功时 diagnostics 含 pcmBytes/transcodeMs/totalMs 等字段", async () => {
    const fakeRunner: AsrWebSocketRunner = async () => "成功文本";

    const result = await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(result.diagnostics.pcmBytes).toBe(3);
    expect(result.diagnostics.transcodeMs).toBeGreaterThanOrEqual(0);
    expect(result.diagnostics.totalMs).toBeGreaterThanOrEqual(0);
    expect(result.diagnostics.mode).toBe("mixed");
    expect(result.diagnostics.errorCategory).toBe("none");
    expect(result.diagnostics.finalReason).toBe("success");
  });

  it("失败时(重试耗尽)通过 throw 让上层 catch,诊断信息在日志中", async () => {
    const fakeRunner: AsrWebSocketRunner = async () => {
      throw new Error("connect ETIMEDOUT 1.2.3.4:443");
    };

    await expect(
      transcribeViaAliyunWithDiagnostics(
        baseParams,
        fakeRunner,
        fakeTranscoder,
      ),
    ).rejects.toThrow(/ETIMEDOUT/);
  });
});

describe("voice/aliyun-asr — mixed 模式不回归", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    fakeTranscoder.mockResolvedValue(Buffer.from([0x01, 0x02, 0x03, 0x04]));
  });

  it("resolveLanguageHints(mixed) 返回 ['zh', 'en']", () => {
    expect(resolveLanguageHints("mixed")).toEqual(["zh", "en"]);
  });

  it("resolveLanguageHints(undefined) 默认 mixed,返回 ['zh', 'en']", () => {
    expect(resolveLanguageHints(undefined)).toEqual(["zh", "en"]);
  });

  it("mixed 模式下,runWebSocketOnce 收到的 params.mode='mixed'", async () => {
    let receivedMode: string | undefined;
    const fakeRunner: AsrWebSocketRunner = async (params) => {
      receivedMode = params.mode;
      return "ok";
    };

    await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(receivedMode).toBe("mixed");
  });

  it("mixed 模式下,runner 收到的 pcmBuffer 非空", async () => {
    let receivedPcm: Buffer | undefined;
    const fakeRunner: AsrWebSocketRunner = async (params) => {
      receivedPcm = params.pcmBuffer;
      return "ok";
    };

    await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(receivedPcm).toBeDefined();
    expect(receivedPcm!.length).toBeGreaterThan(0);
  });
});

describe("voice/aliyun-asr — 技术词归一化集成", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    fakeTranscoder.mockResolvedValue(Buffer.from([0x01, 0x02, 0x03]));
  });

  it("ASR 返回的文本经过 normalizeTechTerms 后处理", async () => {
    const fakeRunner: AsrWebSocketRunner = async () =>
      "我在做后端实习,主要用 redis 和 mysql,框架是 spring boot";

    const result = await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    // redis -> Redis, mysql -> MySQL, spring boot -> Spring Boot
    expect(result.text).toContain("Redis");
    expect(result.text).toContain("MySQL");
    expect(result.text).toContain("Spring Boot");
    // 不应残留小写形式(已归一化为首字母大写)
    expect(result.text).not.toMatch(/\bredis\b/);
    expect(result.text).not.toMatch(/\bmysql\b/);
  });

  it("普通中文句子不被误伤", async () => {
    const original = "我在上海大学读书,专业是计算机科学";
    const fakeRunner: AsrWebSocketRunner = async () => original;

    const result = await transcribeViaAliyunWithDiagnostics(
      baseParams,
      fakeRunner,
      fakeTranscoder,
    );

    expect(result.text).toBe(original);
  });
});
