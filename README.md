# OfferCoach AI

一个面向中国求职市场的 AI 面试与岗位备战平台，帮助用户把“看 JD、练题、模拟面试、复盘提升”串成一条完整闭环。

## 一眼看懂我们在做什么

OfferCoach AI 不只是一个聊天问答工具，而是一套完整的求职训练工作台：

- `JD 解析`：从岗位描述中提取方向、技术关键词、能力风险点与训练重点
- `岗位专项题生成`：按岗位方向与主语言生成定制题包
- `模拟面试`：支持多轮问答、追问训练、压力追问
- `语音面试`：支持录音转写、暂停继续、语音播放与可诊断降级
- `题库练习`：按岗位、语言、难度、题型、重点标签筛选与推荐
- `RAG 知识辅助`：把知识卡片、知识提示、复盘建议串起来
- `复盘报告`：给出表现总结、短板分析、行动计划与下一步训练建议

## 核心页面预览

| 岗位解析工作台 | 模拟面试 |
| --- | --- |
| ![岗位解析工作台](design/previews/offercoach-preview-a-workbench.svg) | ![模拟面试](design/previews/offercoach-a-session.svg) |

| 题库练习 | 复盘报告 |
| --- | --- |
| ![题库练习](design/previews/offercoach-a-practice.svg) | ![复盘报告](design/previews/offercoach-a-review.svg) |

| 岗位专项问答 | 追问训练 |
| --- | --- |
| ![岗位专项](design/previews/offercoach-a-job-target.svg) | ![追问训练](design/previews/offercoach-a-followup.svg) |

## 产品亮点

### 1. 从岗位 JD 直接进入训练

用户不需要自己拆解岗位要求，只要输入 JD 或岗位文本，系统就会自动生成：

- 岗位方向判断
- 主语言 / 技术栈判断
- 高频考点
- 风险点与训练计划
- 对应专项题包

### 2. 练习题不再是“纯通用题”

题库已经做了岗位 + 语言双维度扩展，支持：

- 后端：Java / Python / Go
- 前端：TypeScript / JavaScript
- AI 应用：Python / TypeScript
- 测开：Java / Python
- 计算机基础：多语言通用题

同时支持：

- 高频题优先
- 今日 10 题推荐
- 按主语言倾斜推荐
- 收藏题 / 错题重练
- focus tags 复盘跳转练习

### 3. 语音面试不是演示摆设

语音链路已经做过多轮稳定性优化，包含：

- 阿里云 ASR / TTS 接入
- 中英混合技术词识别
- 暂停 / 继续录音
- 多段识别结果拼接
- 失败重试与请求串线保护
- 轻量调试面板
- mock fallback 降级，保证主流程不断

### 4. RAG 真正参与到训练闭环里

RAG 不只是“查资料”，而是用于：

- 岗位解析阶段补充知识点
- 面试追问阶段给出知识提示
- 复盘阶段连接薄弱点与知识卡片
- 检索时纳入方向与语言维度，提升相关性

## 典型使用流程

1. 输入岗位 JD 或岗位目标
2. 系统完成岗位画像、语言判断与重点风险分析
3. 生成岗位专项题包并进入练习
4. 进行文字或语音模拟面试
5. 完成复盘报告与行动计划
6. 从复盘结果一键跳回针对性练习

## 技术栈

- `Next.js 16`
- `React 19`
- `TypeScript`
- `Vitest`
- `WebSocket`
- `DashScope / Qwen / 阿里云语音`
- `RAG 本地知识库检索`

## 本地启动

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env.local`，再填入你自己的密钥。

最小可用配置通常包括：

```bash
LLM_API_KEY=your_key
LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
LLM_MODEL=qwen3.7-plus
```

如果需要开启语音：

```bash
VOICE_ASR_PROVIDER=aliyun-speech
VOICE_ASR_API_KEY=your_key
VOICE_ASR_MODEL=paraformer-realtime-8k-v2

VOICE_TTS_PROVIDER=aliyun-speech
VOICE_TTS_API_KEY=your_key
VOICE_TTS_MODEL=sambert-zhida-v1
```

### 3. 启动开发环境

```bash
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)

## 测试与构建

```bash
npm test
npm run build
```

## 项目结构

```text
app/                    Next.js 路由与 API
components/             页面组件与业务组件
lib/ai/                 LLM 调用与提示词逻辑
lib/job-target/         岗位解析与训练计划
lib/practice/           题库筛选、推荐与标签逻辑
lib/rag/                检索、打分与知识加载
lib/review/             复盘报告与行动计划
lib/voice/              ASR、TTS、稳定性与诊断逻辑
data/knowledge/         本地知识库
design/previews/        页面预览图
```

## 当前完成度

当前版本已经打通以下主链路：

- `首页 -> 岗位解析 -> 岗位专项题 -> 模拟面试 -> 复盘 -> 回流练习`
- `文本作答 + 语音作答`
- `题库推荐 + 语言倾斜 + 标签筛选`
- `RAG 辅助 + 复盘建议 + 行动计划`

## 适用场景

- 校招生 / 实习生面试准备
- 社招技术岗面试系统训练
- 面向中国市场的 AI 求职训练产品验证
- 比赛 Demo、作品展示与产品原型验证

## 说明

- 本项目当前重点是“训练闭环体验”和“可演示性”
- 部分能力使用本地 mock / fallback 保证流程稳定
- 语音能力依赖浏览器麦克风权限与对应云服务配置

