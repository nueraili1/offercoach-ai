import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // server-only 包在 node 测试环境会无条件 throw,这里映射成空 stub。
      // 真正的"防止客户端 import node:fs"由 Next.js 构建时的 server-only 检查负责。
      "server-only": fileURLToPath(new URL("./vitest-stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["**/*.test.ts", "**/*.test.tsx"],
    environment: "node",
  },
});
