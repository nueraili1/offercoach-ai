/**
 * ASR 识别结果技术词归一化(v3 稳定性增强)
 *
 * 中英混合识别后,对高频技术词做保守型纠错:
 *  - 大小写归一(redis -> Redis, mysql -> MySQL)
 *  - 常见写法统一(springboot / spring boot -> Spring Boot)
 *  - 缩写大写(api -> API, sdk -> SDK, rag -> RAG)
 *
 * 关键原则(保守,不激进):
 *  - 只匹配"单词边界",不误伤子串(reactive 里的 react 不替换)
 *  - 不做"听起来像就硬替换"的危险映射
 *  - 普通中文/英文句子不受影响
 *
 * 抽成纯函数便于单元测试。
 */

/**
 * 技术词归一化规则表。
 *
 * 每条规则:
 *  - pattern: 正则(必须用 \b 单词边界,且忽略大小写)
 *  - replacement: 归一化后的写法
 *
 * 注意:更长的词放在前面,避免 "spring boot" 被 "spring" 提前替换
 * (虽然用了 \b 不会发生,但保险起见还是长词优先)
 */
interface NormalizeRule {
  pattern: RegExp;
  replacement: string;
}

const RULES: NormalizeRule[] = [
  // 多词技术名(优先,放在单词条前)
  { pattern: /\bspring\s*boot\b/gi, replacement: "Spring Boot" },
  { pattern: /\btool\s*calling\b/gi, replacement: "Tool Calling" },
  { pattern: /\breact\s*js\b/gi, replacement: "React" },
  { pattern: /\bvue\s*js\b/gi, replacement: "Vue" },
  { pattern: /\bweb\s*socket\b/gi, replacement: "WebSocket" },
  { pattern: /\brabbit\s*mq\b/gi, replacement: "RabbitMQ" },
  { pattern: /\bmy\s*sql\b/gi, replacement: "MySQL" },

  // 单词技术名(大小写归一)
  { pattern: /\bredis\b/gi, replacement: "Redis" },
  { pattern: /\bmysql\b/gi, replacement: "MySQL" },
  { pattern: /\breactjs\b/gi, replacement: "React" },
  { pattern: /\breact\b/gi, replacement: "React" },
  { pattern: /\bvuejs\b/gi, replacement: "Vue" },
  { pattern: /\bvue\b/gi, replacement: "Vue" },
  { pattern: /\bwebsocket\b/gi, replacement: "WebSocket" },
  { pattern: /\bkafka\b/gi, replacement: "Kafka" },
  { pattern: /\brabbitmq\b/gi, replacement: "RabbitMQ" },
  { pattern: /\bdocker\b/gi, replacement: "Docker" },
  { pattern: /\bkubernetes\b/gi, replacement: "Kubernetes" },
  { pattern: /\bk8s\b/gi, replacement: "K8s" },
  { pattern: /\bnginx\b/gi, replacement: "Nginx" },
  { pattern: /\bgrpc\b/gi, replacement: "gRPC" },
  { pattern: /\btoolcalling\b/gi, replacement: "Tool Calling" },

  // 缩写大写
  { pattern: /\bapi\b/gi, replacement: "API" },
  { pattern: /\bsdk\b/gi, replacement: "SDK" },
  { pattern: /\brag\b/gi, replacement: "RAG" },
  { pattern: /\bprompt\b/gi, replacement: "Prompt" },
  { pattern: /\bagent\b/gi, replacement: "Agent" },
  { pattern: /\bworkflow\b/gi, replacement: "Workflow" },
];

/**
 * 对 ASR 识别结果做技术词保守归一化。
 *
 * 只处理大小写、空格、常见写法统一,不改变语义。
 * 普通中文句子和不含技术词的英文句子不会被动。
 *
 * @param text ASR 识别出的原始文本
 * @returns 归一化后的文本
 */
export function normalizeTechTerms(text: string): string {
  if (!text) return text;

  let result = text;
  for (const rule of RULES) {
    // 重置 lastIndex(因为 rule 是模块级共享的 RegExp,带 g 标志)
    rule.pattern.lastIndex = 0;
    result = result.replace(rule.pattern, rule.replacement);
  }
  return result;
}
