// vitest stub for the `server-only` package.
// 在测试环境(node)中,server-only 包会无条件 throw,导致测试失败。
// 这里用空模块替代,让 vitest 跳过 server-only 检查(测试本身在 node 环境运行,
// 不存在客户端 bundle 泄漏问题)。
export {};
