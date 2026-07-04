/**
 * 岗位定制 RAG mock 检索
 *
 * 本轮是 mock retrieval:基于岗位关键词和方向,从内置知识库词典里
 * 挑出"这个岗位建议重点掌握的知识点"。
 *
 * 下一轮接真实向量检索时,这里整个函数会被替换,
 * 但返回类型 JobTargetKnowledgeHint 保持不变。
 */

import type { JobTargetKnowledgeHint, JobTargetParseResult } from "@/types";

/** 基于岗位关键词和 practiceTopics 生成检索 query */
export function buildRetrievalQueries(parsed: JobTargetParseResult): string[] {
  const queries = new Set<string>();
  for (const keyword of parsed.keywords ?? []) {
    const trimmed = keyword.trim();
    if (trimmed) queries.add(trimmed);
  }
  for (const topic of parsed.practiceTopics ?? []) {
    const trimmed = topic.trim();
    if (trimmed) queries.add(trimmed);
  }
  return Array.from(queries);
}

// 内置知识库词典:每个方向一组高频知识点
interface KnowledgeSeed {
  title: string;
  topic: string;
  tags: string[];
  /** 匹配关键词(小写),命中则纳入 */
  matchKeywords: string[];
  /** 默认 whyRelevant 模板,{topic} 会被替换 */
  whyTemplate: string;
}

const knowledgeSeedsByDirection: Record<string, KnowledgeSeed[]> = {
  后端: [
    {
      title: "Redis 缓存三大问题",
      topic: "缓存穿透 / 击穿 / 雪崩",
      tags: ["Redis", "缓存", "高并发"],
      matchKeywords: ["redis", "缓存", "cache"],
      whyTemplate: "后端面试高频,这个岗位重点考察 {topic},要能讲清三者的区别和解决方案。",
    },
    {
      title: "MySQL 慢查询排查",
      topic: "慢查询日志 / 执行计划 / 索引优化",
      tags: ["MySQL", "数据库", "性能优化"],
      matchKeywords: ["mysql", "数据库", "慢查询", "sql"],
      whyTemplate: "数据库优化是后端必考,这个岗位要求能讲清 {topic} 的完整排查链路。",
    },
    {
      title: "高并发系统设计",
      topic: "限流 / 熔断 / 降级 / 分库分表",
      tags: ["高并发", "系统设计", "稳定性"],
      matchKeywords: ["高并发", "并发", "限流", "微服务"],
      whyTemplate: "岗位 JD 里提到高并发场景,要能讲清 {topic} 的取舍和落地。",
    },
    {
      title: "微服务链路追踪",
      topic: "Trace / Span / 全链路压测",
      tags: ["微服务", "可观测性", "工程化"],
      matchKeywords: ["微服务", "链路", "trace", "监控"],
      whyTemplate: "工程化能力是这岗位的加分项,要能讲清 {topic} 在线上排查中的作用。",
    },
  ],
  前端: [
    {
      title: "React 重渲染排查",
      topic: "memo / useMemo / useCallback / 渲染优化",
      tags: ["React", "性能优化", "渲染"],
      matchKeywords: ["react", "渲染", "重渲染", "性能"],
      whyTemplate: "前端面试高频,这个岗位重点考察 {topic},要能讲清什么时候会触发重渲染。",
    },
    {
      title: "浏览器渲染与事件循环",
      topic: "渲染流水线 / 宏任务 / 微任务",
      tags: ["浏览器", "原理", "性能"],
      matchKeywords: ["浏览器", "渲染", "事件循环", "event loop"],
      whyTemplate: "前端基础原理必考,这个岗位会围绕 {topic} 深挖。",
    },
    {
      title: "前端工程化与构建",
      topic: "Webpack / Vite / Tree Shaking / 懒加载",
      tags: ["工程化", "构建", "性能优化"],
      matchKeywords: ["webpack", "vite", "工程化", "构建"],
      whyTemplate: "工程化是这岗位的考察点,要能讲清 {topic} 的原理和优化手段。",
    },
    {
      title: "前端性能优化",
      topic: "首屏 / 白屏 / 资源加载 / 核心指标",
      tags: ["性能优化", "工程化"],
      matchKeywords: ["性能", "性能优化", "首屏"],
      whyTemplate: "性能优化是前端必考,这个岗位要求能讲清 {topic} 的指标和优化路径。",
    },
  ],
  "AI 应用": [
    {
      title: "RAG 检索评测",
      topic: "召回率 / 准确率 / p95 延迟",
      tags: ["RAG", "评测", "大模型应用"],
      matchKeywords: ["rag", "检索", "召回", "向量"],
      whyTemplate: "大模型应用面试高频,这个岗位重点考察 {topic},要能讲清评估指标和优化方向。",
    },
    {
      title: "Agent 工具调用",
      topic: "tool calling / function calling / 编排",
      tags: ["Agent", "大模型应用", "工程化"],
      matchKeywords: ["agent", "tool", "工具调用", "function"],
      whyTemplate: "Agent 是这岗位的核心,要能讲清 {topic} 的设计模式和落地难点。",
    },
    {
      title: "Prompt 工程与评估",
      topic: "few-shot / chain of thought / 离线评估",
      tags: ["Prompt", "大模型应用", "评测"],
      matchKeywords: ["prompt", "提示词", "few-shot"],
      whyTemplate: "Prompt 工程是基础,这个岗位会围绕 {topic} 深挖,不只是会写 prompt。",
    },
    {
      title: "向量检索与混合召回",
      topic: "向量索引 / 关键词召回 / 混合检索",
      tags: ["RAG", "向量检索", "工程化"],
      matchKeywords: ["向量", "faiss", "milvus", "embedding"],
      whyTemplate: "RAG 系统的核心,这个岗位要求能讲清 {topic} 的方案和取舍。",
    },
  ],
  测开: [
    {
      title: "测试用例设计",
      topic: "边界值 / 等价类 / 场景法",
      tags: ["测试设计", "基础"],
      matchKeywords: ["测试", "用例", "test"],
      whyTemplate: "测开必考,这个岗位重点考察 {topic},要能讲清设计思路。",
    },
    {
      title: "自动化测试框架",
      topic: "Selenium / Playwright / Pytest",
      tags: ["自动化", "工程化"],
      matchKeywords: ["自动化", "selenium", "playwright", "pytest"],
      whyTemplate: "自动化是这岗位的考察点,要能讲清 {topic} 的选型和落地。",
    },
    {
      title: "质量保障与 CI",
      topic: "回归测试 / 质量门禁 / 灰度",
      tags: ["质量保障", "工程化"],
      matchKeywords: ["质量", "ci", "回归"],
      whyTemplate: "质量保障是测开核心,这个岗位会围绕 {topic} 深挖。",
    },
  ],
};

const genericSeeds: KnowledgeSeed[] = [
  {
    title: "项目表达与量化",
    topic: "STAR / 量化指标 / 技术取舍",
    tags: ["项目", "表达"],
    matchKeywords: ["项目", "表达", "star"],
    whyTemplate: "综合面试必考,这个岗位要求能讲清 {topic},不要只讲功能。",
  },
  {
    title: "技术原理深挖",
    topic: "为什么这样做 / 底层实现 / 线上排查",
    tags: ["基础", "原理"],
    matchKeywords: ["原理", "基础", "底层"],
    whyTemplate: "基础原理是综合岗的考察点,要能讲清 {topic} 的底层逻辑。",
  },
];

/** mock 检索:基于岗位关键词和方向,返回知识提示块 */
export function mockRetrieveKnowledgeHints(parsed: JobTargetParseResult): JobTargetKnowledgeHint[] {
  const direction = parsed.direction ?? "";
  const directionalSeeds = knowledgeSeedsByDirection[direction] ?? [];

  // 把岗位所有关键词拼成小写文本,用于匹配
  const allKeywords = [
    ...parsed.keywords,
    ...(parsed.technicalKeywords ?? []),
    ...(parsed.engineeringKeywords ?? []),
    ...parsed.practiceTopics,
  ];
  const haystack = allKeywords.join(" ").toLowerCase();

  // 优先匹配方向相关的 seeds
  const matched = directionalSeeds.filter((seed) =>
    seed.matchKeywords.some((kw) => haystack.includes(kw.toLowerCase())),
  );

  // 如果方向匹配少于 3 个,从所有方向的 seeds 池里找匹配
  const allDirectionalSeeds = Object.values(knowledgeSeedsByDirection).flat();
  const fallbackMatched = allDirectionalSeeds.filter((seed) =>
    seed.matchKeywords.some((kw) => haystack.includes(kw.toLowerCase())),
  );

  // 合并:方向匹配 + 全池匹配 + generic,去重
  const finalSeeds = [...matched, ...fallbackMatched, ...genericSeeds];

  // 去重 + 限制到 3-8 个
  const seen = new Set<string>();
  const hints: JobTargetKnowledgeHint[] = [];
  for (const seed of finalSeeds) {
    if (seen.has(seed.title)) continue;
    seen.add(seed.title);
    hints.push({
      id: `hint-${hints.length + 1}-${seed.title.replace(/\s+/g, "-").toLowerCase()}`,
      title: seed.title,
      topic: seed.topic,
      whyRelevant: seed.whyTemplate.replace("{topic}", seed.topic),
      tags: seed.tags,
      retrievalQuery: seed.title,
    });
    if (hints.length >= 8) break;
  }

  // 保证至少 3 条(测试要求 3-8)
  if (hints.length < 3) {
    for (const seed of genericSeeds) {
      if (seen.has(seed.title)) continue;
      seen.add(seed.title);
      hints.push({
        id: `hint-${hints.length + 1}-${seed.title.replace(/\s+/g, "-").toLowerCase()}`,
        title: seed.title,
        topic: seed.topic,
        whyRelevant: seed.whyTemplate.replace("{topic}", seed.topic),
        tags: seed.tags,
        retrievalQuery: seed.title,
      });
      if (hints.length >= 3) break;
    }
  }

  return hints;
}
