import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 把 @ffmpeg-installer/ffmpeg 标记为服务端外部依赖:
  // - 该包内部用 require() 动态加载平台子包(@ffmpeg-installer/win32-x64 等),
  //   Turbopack 静态分析打包会失败
  // - 之前的 eval("require") 写法绕过了 bundler,但触发 NFT tracing warning
  // - 用 serverExternalPackages 显式声明,Turbopack 跳过 bundle 分析,
  //   运行时从 node_modules 加载,既静态可分析又不引入 warning
  serverExternalPackages: ["@ffmpeg-installer/ffmpeg"],
};

export default nextConfig;
