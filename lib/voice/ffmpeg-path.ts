import "server-only";

import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";

/**
 * 解析 ffmpeg 可执行文件路径。
 *
 * 优先级:
 * 1. process.env.FFMPEG_PATH(显式环境变量覆盖)
 * 2. @ffmpeg-installer/ffmpeg 提供的 path(随包分发的二进制)
 * 3. "ffmpeg"(回退到系统 PATH,让 spawn 报错给上层处理)
 *
 * 把这段逻辑从 aliyun-asr.ts 抽出来:
 * - 职责单一,可单独测试
 * - 用静态 import 替代 eval("require"),Turbopack / NFT 能正常分析依赖图
 *   不再触发 "Encountered unexpected file in NFT list" warning
 */
export function resolveFfmpegPath(): string {
  const fromEnv = process.env.FFMPEG_PATH;
  if (fromEnv && fromEnv.trim()) {
    return fromEnv;
  }

  const bundledPath = ffmpegInstaller?.path;
  if (bundledPath && bundledPath.trim()) {
    return bundledPath;
  }

  return "ffmpeg";
}
