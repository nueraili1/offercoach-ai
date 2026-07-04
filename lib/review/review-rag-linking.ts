/**
 * 复盘弱项 → RAG 检索文档的轻量映射
 *
 * 目的:让复盘页能展示"你这一轮漏掉的关键点",
 * 把 review 的 weaknesses / issues / nextFocus 文本
 * 和 retrievedDocs 做粗匹配,找出"漏掉的"知识点。
 *
 * 设计原则:
 * - 纯函数,便于测试
 * - 不上复杂算法,基于 title/topic/tags/keywords 的包含匹配
 * - 无匹配时兜底返回前 2 条 retrievedDocs
 * - 匹配范围:weaknesses + issues.title + issues.detail + nextFocus
 */

import type { RetrievedKnowledgeDoc, ReviewReport } from "@/types";

/**
 * 把 review 的所有"弱项文本"汇总成一个字符串数组,
 * 作为待匹配的输入
 */
function collectWeaknessTexts(report: ReviewReport): string[] {
  const texts: string[] = [];
  for (const w of report.weaknesses) {
    if (w.trim()) texts.push(w);
  }
  for (const issue of report.issues) {
    if (issue.title.trim()) texts.push(issue.title);
    if (issue.detail.trim()) texts.push(issue.detail);
  }
  for (const f of report.nextFocus) {
    if (f.trim()) texts.push(f);
  }
  return texts;
}

/**
 * 检查 doc 是否命中任意一条弱项文本
 *
 * 匹配字段:title / topic / tags / keywords(从 tags 反推)
 * 匹配方式:弱项文本包含 doc 的 title/topic/tag 任意一个即命中
 */
function docHitsAnyText(doc: RetrievedKnowledgeDoc, texts: string[]): boolean {
  const lowerTexts = texts.map((t) => t.toLowerCase());

  // title 匹配(长度 >= 2 避免单字误命中)
  const titleLower = doc.title.toLowerCase();
  if (titleLower.length >= 2 && lowerTexts.some((t) => t.includes(titleLower))) {
    return true;
  }

  // topic 匹配
  const topicLower = doc.topic.toLowerCase();
  if (topicLower.length >= 2 && lowerTexts.some((t) => t.includes(topicLower))) {
    return true;
  }

  // tags 匹配(任一 tag 被弱项文本包含)
  for (const tag of doc.tags) {
    const tagLower = tag.toLowerCase();
    if (tagLower.length >= 2 && lowerTexts.some((t) => t.includes(tagLower))) {
      return true;
    }
  }

  return false;
}

/**
 * 把 review 弱项映射到 retrievedDocs,返回命中的 docs
 *
 * @param report 复盘报告(含 weaknesses / issues / nextFocus)
 * @param docs RAG 检索到的知识文档
 * @returns 命中的 docs(无命中时返回空数组,由调用方决定兜底)
 */
export function linkWeaknessesToKnowledge(
  report: ReviewReport,
  docs: RetrievedKnowledgeDoc[],
): RetrievedKnowledgeDoc[] {
  if (docs.length === 0) return [];

  const texts = collectWeaknessTexts(report);
  if (texts.length === 0) return [];

  const hit = new Set<string>();
  const result: RetrievedKnowledgeDoc[] = [];

  for (const doc of docs) {
    if (hit.has(doc.id)) continue;
    if (docHitsAnyText(doc, texts)) {
      hit.add(doc.id);
      result.push(doc);
    }
  }

  return result;
}

/** 兜底数量:无命中时返回前 N 条 retrievedDocs */
const FALLBACK_COUNT = 2;

/**
 * 找出"你这一轮漏掉的关键点"
 *
 * 1. 先用 linkWeaknessesToKnowledge 做粗匹配
 * 2. 无命中时兜底返回前 FALLBACK_COUNT 条 retrievedDocs
 * 3. 命中数超过 topN 时截断
 *
 * @param report 复盘报告
 * @param docs RAG 检索文档
 * @param topN 最多返回多少条,默认 3
 */
export function topMissingKnowledgeDocs(
  report: ReviewReport,
  docs: RetrievedKnowledgeDoc[],
  topN = 3,
): RetrievedKnowledgeDoc[] {
  if (docs.length === 0) return [];

  const linked = linkWeaknessesToKnowledge(report, docs);

  if (linked.length === 0) {
    // 无命中兜底:返回前 FALLBACK_COUNT 条
    return docs.slice(0, Math.min(FALLBACK_COUNT, topN, docs.length));
  }

  return linked.slice(0, topN);
}
