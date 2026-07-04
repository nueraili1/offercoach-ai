/**
 * 语音请求防重入 / latest-wins 工具(v4 稳定性优化)
 *
 * 纯函数,便于单元测试。
 * 不引入新依赖,不与具体组件耦合。
 */

/**
 * 判断一个错误是否是 AbortController 主动取消导致的。
 *
 * 浏览器 fetch 被 abort 时会抛 AbortError(DOMException,name="AbortError");
 * Node 端 signal.abort 时也会抛同名错误。
 * 这类错误不应该被当成真实失败上报给用户。
 */
export function isAbortError(err: unknown): boolean {
  if (!err) return false;
  // 标准路径:err.name === "AbortError"
  if (typeof err === "object" && "name" in err) {
    const name = (err as { name: unknown }).name;
    if (typeof name === "string" && name === "AbortError") {
      return true;
    }
  }
  // 兜底:错误消息里带 abort 字样(部分库会包一层)
  if (err instanceof Error) {
    return /aborted/i.test(err.message) || /abort/i.test(err.name);
  }
  return false;
}

/**
 * 判断当前 requestId 是否仍是最新一次。
 *
 * 用法:组件里维护一个单调递增的 currentRequestIdRef,
 * 每次发起新请求前 ++,在异步回调里拿本地快照与 ref.current 比较。
 *
 * @param snapshotId 发起请求时捕获的 id
 * @param currentId 当前最新的 id(从 ref 里读)
 * @returns true 表示仍是最新,可以继续更新 UI;false 表示已被覆盖,应静默退出
 */
export function isLatestRequest(snapshotId: number, currentId: number): boolean {
  return snapshotId === currentId;
}
