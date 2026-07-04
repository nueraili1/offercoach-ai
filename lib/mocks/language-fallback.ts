/**
 * 岗位定制面试本地 fallback 题库(role × language 5 轮结构)
 *
 * 当 LLM 不可用或失败时,按 role + primaryLanguage 取 5 轮兜底题:
 * - 自我介绍
 * - 项目追问
 * - 基础题
 * - 场景题
 * - 反问 / 总结
 *
 * 覆盖组合:
 * - backend + java / python / go
 * - frontend + typescript / javascript / generic(web 通用)
 * - ai-application + python / typescript / go
 * - test-development + python / java / go
 *
 * 未命中语言专属 fallback 时,回退到现有 role/scene 通用 fallback(scenarioQuestions)。
 *
 * 题干按语言调整,确保 LLM 挂掉时不再掉回 Java 偏置。
 */

import { scenarioQuestions } from "@/lib/mocks/data";
import type { PracticeRole, ProgrammingLanguage, ScenarioId } from "@/types";

type RoundKey = 0 | 1 | 2 | 3 | 4;

interface RoleLanguageKey {
  role: PracticeRole;
  language: ProgrammingLanguage;
}

/** 5 轮 fallback 题库:role + language -> 5 道题(按轮次顺序) */
const fallbackByRoleLanguage: Record<string, [string, string, string, string, string]> = {
  // ============================================================
  // backend + java
  // ============================================================
  "backend:java": [
    "简单介绍一下你自己,重点讲一个你用 Java 做过的最有代表性的项目,包括你的角色和量化结果。",
    "你这个 Java 项目里,Spring Boot 的分层结构是怎么设计的?Service 和 Controller 之间为什么这样切分?有没有遇到事务边界问题?",
    "讲一下 JVM 的内存结构,以及一次 OOM 排查的完整过程(用了什么工具,怎么定位到是哪一类对象泄漏)。",
    "如果让你设计一个 Java 后端的限流方案(单机 + 集群),你会怎么做?讲清选型理由和代价。",
    "你还有什么想问的?(可以从团队、技术栈、工程化方向提问,避免问薪资福利)",
  ],

  // ============================================================
  // backend + python
  // ============================================================
  "backend:python": [
    "简单介绍一下你自己,重点讲一个你用 Python 做过的后端项目,包括你的角色和量化结果。",
    "你这个 Python 项目里用了什么框架(FastAPI / Django / Flask)?为什么选这个?遇到过 async/await 的什么坑?",
    "讲一下 Python 的 GIL 是怎么影响并发性能的,你在项目里是怎么处理的(多进程 / asyncio / 协程)?",
    "如果让你用 FastAPI 设计一个高并发的 AI 推理接口,你会怎么做?讲清异步任务、限流和超时怎么配合。",
    "你还有什么想问的?(可以从团队、技术栈、工程化方向提问)",
  ],

  // ============================================================
  // backend + go
  // ============================================================
  "backend:go": [
    "简单介绍一下你自己,重点讲一个你用 Go 做过的后端项目,包括你的角色和量化结果。",
    "你这个 Go 项目里用了什么框架(Gin / Gorm / 原生 net/http)?为什么选这个?goroutine 在项目里是怎么组织的?",
    "讲一下 Go 的 channel 和 context,以及一次线上 goroutine 泄漏的排查过程(用了什么工具,怎么定位)。",
    "如果让你用 Go 设计一个高并发的网关服务,你会怎么做?讲清 goroutine 池、context 超时、限流怎么配合。",
    "你还有什么想问的?(可以从团队、技术栈、工程化方向提问)",
  ],

  // ============================================================
  // frontend + typescript
  // ============================================================
  "frontend:typescript": [
    "简单介绍一下你自己,重点讲一个你用 TypeScript + React 做过的项目,包括你的角色和量化结果。",
    "你这个项目里 TypeScript 类型系统是怎么组织的?有没有遇到过类型设计不合理导致重构困难的场景?",
    "讲一下 TypeScript 的泛型和条件类型,以及你在项目里用它解决过的一个具体问题(不要只讲概念)。",
    "如果让你设计一个 React + TS 的组件库,你会怎么做?讲清 props 类型设计、泛型推导、性能优化。",
    "你还有什么想问的?(可以从团队、技术栈、工程化方向提问)",
  ],

  // ============================================================
  // frontend + javascript
  // ============================================================
  "frontend:javascript": [
    "简单介绍一下你自己,重点讲一个你用 JavaScript 做过的前端项目,包括你的角色和量化结果。",
    "你这个项目里用 React 还是 Vue?为什么选这个?遇到过组件设计上的什么坑?",
    "讲一下 JavaScript 的事件循环,以及你在项目里用它诊断过的一次性能问题(不要只讲概念)。",
    "如果让你优化一个首屏加载慢的页面,你会按什么顺序排查?讲清具体指标和优化手段。",
    "你还有什么想问的?(可以从团队、技术栈、工程化方向提问)",
  ],

  // ============================================================
  // frontend + generic(web 通用)
  // ============================================================
  "frontend:generic": [
    "简单介绍一下你自己，重点讲一个你做过的 Web 前端项目，不限定具体框架，讲清你的角色、页面复杂度和量化结果。",
    "你这个前端项目里最核心的页面交互是怎么设计的？如果不限定 React / Vue，你会怎么拆组件、管理状态、处理复用？",
    "讲一下浏览器从输入 URL 到页面可交互的大致过程，再结合你做过的项目，说一次你真实排查首屏或白屏问题的经历。",
    "如果让你设计一个面向真实用户的活动页或后台页面，你会怎么平衡渲染性能、接口请求、缓存策略和监控埋点？",
    "你还有什么想问的?(可以从团队协作、页面性能、工程规范、发布流程等方向提问)",
  ],

  // ============================================================
  // ai-application + python
  // ============================================================
  "ai-application:python": [
    "简单介绍一下你自己,重点讲一个你用 Python 做过的 RAG / Agent 项目,包括你的角色和量化结果。",
    "你这个 RAG 项目里用了什么框架(LangChain / LlamaIndex / 自研)?为什么选这个?chunking 是怎么做的?",
    "讲一下 RAG 的评估流程,你怎么衡量召回率和生成质量?有没有遇到幻觉问题,怎么处理的?",
    "如果让你用 FastAPI 把一个 RAG 链路做成线上服务,你会怎么做?讲清异步任务、限流、降级。",
    "你还有什么想问的?(可以从团队、模型选型、评测体系提问)",
  ],

  // ============================================================
  // ai-application + typescript
  // ============================================================
  "ai-application:typescript": [
    "简单介绍一下你自己,重点讲一个你用 TypeScript 做过的 AI 应用项目,包括你的角色和量化结果。",
    "你这个项目里用了什么 AI SDK(Vercel AI SDK / LangChain.js / 自研)?为什么选这个?流式输出怎么实现的?",
    "讲一下 Prompt 工程在 TypeScript 项目里是怎么组织的?有没有遇到 Prompt 注入的风险,怎么防?",
    "如果让你用 Next.js + AI SDK 设计一个线上 RAG 服务,你会怎么做?讲清边缘运行时、向量检索、降级。",
    "你还有什么想问的?(可以从团队、模型选型、评测体系提问)",
  ],

  // ============================================================
  // ai-application + go
  // ============================================================
  "ai-application:go": [
    "简单介绍一下你自己，重点讲一个你用 Go 做过的 AI 应用 / RAG / Agent 项目，包括你的角色、链路结构和量化结果。",
    "你这个 Go AI 项目里为什么用 Go 做服务层？Gin / gRPC / 原生 net/http 是怎么选的？goroutine 和 channel 在链路编排里怎么落地？",
    "讲一下你怎么在 Go 服务里组织一次 RAG 请求链路：检索、重排、模型调用、超时控制、降级兜底分别放在哪一层？",
    "如果让你用 Go 设计一个高并发的大模型网关或 Agent 编排服务，你会怎么处理 context 超时、流式输出、限流熔断和观测性？",
    "你还有什么想问的?(可以从团队、模型服务架构、网关治理、评测体系等方向提问)",
  ],

  // ============================================================
  // test-development + python
  // ============================================================
  "test-development:python": [
    "简单介绍一下你自己,重点讲一个你用 Python 做过的测试项目,包括你的角色和量化结果。",
    "你这个项目里用了什么测试框架(pytest / unittest)?为什么选这个?fixture 和 conftest 怎么组织的?",
    "讲一下接口自动化测试的覆盖策略,你怎么处理鉴权、数据隔离和 flaky case?",
    "如果让你为一个 Python 服务设计性能测试方案,你会怎么做?讲清压测指标、瓶颈定位、报告输出。",
    "你还有什么想问的?(可以从团队、质量门禁、CI/CD 提问)",
  ],

  // ============================================================
  // test-development + java
  // ============================================================
  "test-development:java": [
    "简单介绍一下你自己,重点讲一个你用 Java 做过的测试项目,包括你的角色和量化结果。",
    "你这个项目里用了什么测试框架(JUnit 5 / TestNG)?为什么选这个?Mockito 怎么处理依赖注入?",
    "讲一下接口自动化测试的覆盖策略,你怎么处理鉴权、数据隔离和 flaky case?",
    "如果让你为一个 Spring Boot 服务设计性能测试方案,你会怎么做?讲清压测指标、瓶颈定位、报告输出。",
    "你还有什么想问的?(可以从团队、质量门禁、CI/CD 提问)",
  ],

  // ============================================================
  // test-development + go
  // ============================================================
  "test-development:go": [
    "简单介绍一下你自己，重点讲一个你围绕 Go 服务做过的测试 / 质量保障项目，包括你的角色、覆盖范围和量化结果。",
    "你在 Go 服务测试里主要怎么选型？会怎么用 testing、testify、httptest 或 mock 工具组织单测、接口测和集成测？",
    "讲一下你做 Go 接口自动化测试时，怎么处理并发请求、测试数据隔离、依赖服务 mock、以及 flaky case 的治理。",
    "如果让你给一个 Go 微服务设计性能测试方案，你会怎么做压测建模、瓶颈定位、指标采集和结果回归？",
    "你还有什么想问的?(可以从团队、质量门禁、测试左移、CI/CD、稳定性治理等方向提问)",
  ],
};

/**
 * 取 role + language 的 5 轮 fallback 题。
 * 未命中返回 null,调用方应回退到 scenarioQuestions[scenarioId]。
 */
export function getLanguageFallback(
  role: PracticeRole,
  language: ProgrammingLanguage | null | undefined,
): [string, string, string, string, string] | null {
  if (!language) {
    return null;
  }
  const key = `${role}:${language}`;
  return fallbackByRoleLanguage[key] ?? null;
}

/**
 * 按 round index 取单题。
 * 越界或未命中返回 null。
 */
export function getLanguageFallbackQuestion(
  role: PracticeRole,
  language: ProgrammingLanguage | null | undefined,
  round: RoundKey,
): string | null {
  const list = getLanguageFallback(role, language);
  if (!list) return null;
  return list[round] ?? null;
}

/**
 * role -> ScenarioId 映射(用于通用 fallback)
 * 当 language fallback 未命中时,回退到 scenarioQuestions[scenarioId]
 */
const roleToScenarioId: Record<PracticeRole, ScenarioId> = {
  backend: "backend-intern",
  frontend: "frontend-intern",
  "ai-application": "ai-application",
  "test-development": "test-development",
  "computer-fundamentals": "general-interview",
};

/**
 * 综合取 fallback 题:优先 role + language,否则 role 通用。
 * 用于 createSession / generateNextQuestion 的 mock 路径。
 */
export function getMockFallbackQuestion(
  role: PracticeRole,
  language: ProgrammingLanguage | null | undefined,
  round: RoundKey,
): string {
  // 1. role + language 专属
  const langQ = getLanguageFallbackQuestion(role, language, round);
  if (langQ) return langQ;

  // 2. role 通用(scenarioQuestions)
  const scenarioId = roleToScenarioId[role];
  const scenarioQs = scenarioQuestions[scenarioId];
  if (scenarioQs && scenarioQs[round]) {
    return scenarioQs[round];
  }

  // 3. 实在兜不住,回退到 general
  return scenarioQuestions["general-interview"][round] ?? "请先简单介绍一下你自己。";
}
