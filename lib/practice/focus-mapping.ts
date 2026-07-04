/**
 * 弱项关键词 -> 题目标签 映射层
 *
 * 复盘页"去练相关题"按钮会把弱项/下次重点/失分点映射成稳定的题目标签,
 * 再传给题库页做筛选,避免直接用整句中文做 contains 匹配导致空页面。
 *
 * tags 全部使用英文 kebab-case,与 lib/mocks/data.ts 的 practiceQuestions.tags 风格一致。
 */

interface KeywordTagEntry {
  keyword: string;
  tags: string[];
}

// 关键词 -> 题目标签映射表
// 关键词按"具体到通用"顺序排列,匹配时用 includes 判断
const keywordTagMap: KeywordTagEntry[] = [
  // 后端 / 缓存 / 数据库方向
  { keyword: "缓存一致性", tags: ["redis", "cache"] },
  { keyword: "缓存", tags: ["redis", "cache"] },
  { keyword: "Redis", tags: ["redis", "cache"] },
  { keyword: "慢查询", tags: ["mysql", "slow-query"] },
  { keyword: "MySQL", tags: ["mysql"] },
  { keyword: "事务", tags: ["mysql", "transaction"] },
  { keyword: "索引", tags: ["mysql", "index"] },
  { keyword: "线上排障", tags: ["troubleshooting"] },
  { keyword: "排障", tags: ["troubleshooting"] },
  { keyword: "排查", tags: ["troubleshooting"] },
  { keyword: "线程池", tags: ["concurrency", "thread-pool"] },
  { keyword: "并发", tags: ["concurrency"] },
  { keyword: "JVM", tags: ["jvm", "gc"] },
  { keyword: "GC", tags: ["gc"] },
  { keyword: "消息队列", tags: ["mq"] },
  { keyword: "微服务", tags: ["microservice"] },

  // 前端方向
  { keyword: "性能优化", tags: ["performance", "troubleshooting"] },
  { keyword: "性能", tags: ["performance"] },
  { keyword: "重渲染", tags: ["react", "rerender"] },
  { keyword: "React", tags: ["react"] },
  { keyword: "事件循环", tags: ["javascript", "event-loop"] },
  { keyword: "浏览器", tags: ["browser-render"] },
  { keyword: "跨域", tags: ["cors"] },
  { keyword: "Hook", tags: ["react", "hook"] },
  { keyword: "打包", tags: ["build", "engineering"] },
  { keyword: "工程化", tags: ["engineering"] },

  // AI 应用方向
  { keyword: "RAG", tags: ["rag", "evaluation"] },
  { keyword: "Agent", tags: ["agent", "engineering"] },
  { keyword: "评测", tags: ["evaluation"] },
  { keyword: "Prompt", tags: ["prompt-engineering"] },
  { keyword: "幻觉", tags: ["hallucination"] },
  { keyword: "切块", tags: ["chunking"] },
  { keyword: "向量化", tags: ["embedding"] },
  { keyword: "工具调用", tags: ["tool-calling"] },

  // 测试方向
  { keyword: "测试用例", tags: ["case-design"] },
  { keyword: "接口测试", tags: ["api-testing"] },
  { keyword: "自动化", tags: ["automation"] },
  { keyword: "覆盖率", tags: ["coverage"] },
  { keyword: "性能测试", tags: ["performance-testing"] },

  // 计算机基础方向
  { keyword: "进程", tags: ["os", "process-thread"] },
  { keyword: "线程", tags: ["os", "process-thread"] },
  { keyword: "TCP", tags: ["network", "tcp"] },
  { keyword: "HTTP", tags: ["http"] },
  { keyword: "HTTPS", tags: ["http", "https"] },
  { keyword: "死锁", tags: ["deadlock"] },
  { keyword: "内存", tags: ["memory-management"] },
  { keyword: "排序", tags: ["sort"] },

  // 通用弱项
  { keyword: "项目量化", tags: ["high-frequency"] },
  { keyword: "量化", tags: ["high-frequency"] },
  { keyword: "项目深度", tags: ["high-frequency"] },
  { keyword: "项目", tags: ["project"] },
  { keyword: "技术取舍", tags: ["engineering", "high-frequency"] },
  { keyword: "技术选型", tags: ["engineering", "high-frequency"] },
  { keyword: "方案设计", tags: ["engineering"] },
  { keyword: "系统设计", tags: ["engineering", "high-frequency"] },
  { keyword: "表达", tags: ["high-frequency"] },
  { keyword: "回答结构", tags: ["high-frequency"] },
  { keyword: "追问", tags: ["high-frequency"] },
  { keyword: "案例", tags: ["high-frequency"] },
];

const FALLBACK_TAGS = ["high-frequency"];

/**
 * 把单个弱项字符串映射到题目标签数组。
 * 支持短词("缓存一致性")和长句("复习缓存一致性和慢查询排查")。
 */
export function mapWeaknessToTags(weakness: string): string[] {
  if (!weakness) {
    return [];
  }
  const tags = new Set<string>();
  for (const entry of keywordTagMap) {
    if (weakness.includes(entry.keyword)) {
      for (const tag of entry.tags) {
        tags.add(tag);
      }
    }
  }
  return Array.from(tags);
}

/**
 * 兜底标签:所有弱项都匹配不到时使用。
 */
export function getFallbackTags(): string[] {
  return [...FALLBACK_TAGS];
}

/**
 * 合并多个弱项文本(weaknesses + nextFocus + issues)映射出的标签,去重。
 * 如果全部匹配不到,返回兜底标签(高频题),保证用户不会落到空页面。
 */
export function buildFocusTags(texts: string[]): string[] {
  const tags = new Set<string>();
  for (const text of texts) {
    const mapped = mapWeaknessToTags(text);
    for (const tag of mapped) {
      tags.add(tag);
    }
  }
  if (tags.size === 0) {
    return getFallbackTags();
  }
  return Array.from(tags);
}
