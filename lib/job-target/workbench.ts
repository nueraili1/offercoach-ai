/**
 * 岗位工作台统一组装
 *
 * 把岗位解析结果串联成完整的 JobTargetWorkbenchResult:
 * - 解析结果(parsed)
 * - 训练计划(trainingPlan)
 * - 岗位专项题单(questionPack)
 * - 模拟面试上下文(interviewContext)
 * - 压力追问上下文(pressureContext)
 * - RAG 预埋上下文(ragContext)
 *
 * 设计原则:
 * - 纯函数,异步(因为 RAG 检索是异步接口,即便现在是 mock 也走 async)
 * - 所有"岗位定制逻辑"收敛到 lib 层,页面只消费结构化结果
 * - 下一轮接真实 RAG 时,buildWorkbenchResult 签名不变,内部 retrieveKnowledgeHints 替换实现即可
 *
 * server-only 标记:本模块 import retrieval.ts(含 node:fs),只能在服务端运行。
 * 客户端组件应通过 apiClient.buildWorkbench() 走 HTTP 调用,不直接 import。
 */
import "server-only";

import { buildRagContext } from "@/lib/rag/retrieval";
import type {
  JobTargetGeneratedFrom,
  JobTargetParseResult,
  JobTargetWorkbenchResult,
} from "@/types";

import {
  buildInterviewContext,
  buildPressureContext,
  buildTrainingPlan,
  generateJobTargetQuestionPack,
} from "./training-generator";

export interface BuildWorkbenchOptions {
  jobTargetId: string;
  packId: string;
  sourceType: JobTargetGeneratedFrom;
  rawInput: string;
  /** OCR 来源时保留 OCR 原文,便于回填和恢复 */
  ocrText?: string;
  /** 可选:从某道岗位专项题进入模拟,保留 seedQuestion 信息 */
  seedQuestionId?: string;
  seedQuestionText?: string;
  /** 可选:覆盖默认 normalizedText(默认等于 rawInput) */
  normalizedText?: string;
}

export async function buildWorkbenchResult(
  parsed: JobTargetParseResult,
  options: BuildWorkbenchOptions,
): Promise<JobTargetWorkbenchResult> {
  const {
    jobTargetId,
    packId,
    sourceType,
    rawInput,
    ocrText,
    seedQuestionId,
    seedQuestionText,
    normalizedText = rawInput,
  } = options;

  // RAG v1:先并行生成 trainingPlan / interviewContext / pressureContext / ragContext,
  // 再用 ragContext.retrievedDocs 注入 generateJobTargetQuestionPack,
  // 让岗位专项题真正吃到检索结果(keyPoints / commonPitfalls / tags)
  const [trainingPlan, interviewContext, pressureContext, ragContext] = await Promise.all([
    Promise.resolve(buildTrainingPlan(parsed, packId)),
    Promise.resolve(
      buildInterviewContext(parsed, {
        seedQuestionId,
        seedQuestionText,
      }),
    ),
    Promise.resolve(buildPressureContext(parsed)),
    buildRagContext(parsed),
  ]);

  const questionPack = generateJobTargetQuestionPack(parsed, packId, {
    retrievedDocs: ragContext.retrievedDocs,
  });

  return {
    jobTargetId,
    packId,
    sourceType,
    rawInput,
    ocrText,
    normalizedText,
    parsed,
    trainingPlan,
    questionPack,
    interviewContext,
    pressureContext,
    ragContext,
    createdAt: new Date().toISOString(),
  };
}
