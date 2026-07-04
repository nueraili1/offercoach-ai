"use client";

import { ArrowClockwise, FileText, Sparkle } from "@phosphor-icons/react";

import { SectionCard } from "@/components/common/section-card";
import { LANGUAGE_PREFERENCE_OPTIONS } from "@/lib/language/language-label";
import type { LanguagePreference } from "@/types";
import { JobTargetSourceSwitcher } from "./job-target-source-switcher";
import type { SourceSwitcherValue } from "./job-target-source-switcher";

interface Props {
  input: string;
  onInputChange: (value: string) => void;
  onParse: () => void;
  onLoadSample: () => void;
  loading: boolean;
  source: SourceSwitcherValue;
  onSourceChange: (value: SourceSwitcherValue) => void;
  onCancelEdit?: () => void;
  isEditing?: boolean;
  /** 多语言能力 v1:用户手动选择的主语言偏好 */
  manualLanguage?: LanguagePreference;
  onManualLanguageChange?: (value: LanguagePreference) => void;
}

const SAMPLE_JD = `岗位名称：大模型应用开发实习生（字节跳动 - 抖音电商）
部门：抖音电商 - 智能客服团队
工作地点：北京 / 远程

岗位职责：
1. 参与抖音电商智能客服 RAG 系统的设计与优化，覆盖商品咨询、售后、物流等高频场景；
2. 负责 Agent 工作流的 tool calling 编排，包括知识库检索、订单查询、工单生成等工具调用；
3. 优化 Prompt 调优与评估流程，建立离线 + 在线评估体系；
4. 与算法、产品协作，把召回准确率、回答可控性、响应延迟三个核心指标做上去。

任职要求：
- 熟悉 Python，了解 LangChain / LlamaIndex 或类似框架；
- 了解 RAG、Agent、Prompt 工程基本原理，有相关项目经验加分；
- 熟悉向量检索（FAISS / Milvus / PGVector）、关键词召回、混合检索；
- 了解大模型推理优化（vLLM / TensorRT-LLM）加分；
- 有线上问题排查经验，能看懂监控、能定位召回 / 模型 / 下游服务哪一层出问题。

加分项：
- 有大模型应用实际上线经验，能讲清取舍和数据；
- 熟悉链路追踪、压测、灰度发布等工程化能力；
- 有论文或开源贡献。`;

export function JobTargetTextPanel({
  input,
  onInputChange,
  onParse,
  onLoadSample,
  loading,
  source,
  onSourceChange,
  onCancelEdit,
  isEditing,
  manualLanguage = "auto",
  onManualLanguageChange,
}: Props) {
  const charCount = input.length;
  const canParse = input.trim().length > 0 && !loading;

  return (
    <SectionCard
      title="岗位描述"
      description="粘贴 JD 文本，转成面试重点和训练方案。"
    >
      <JobTargetSourceSwitcher value={source} onChange={onSourceChange} disabled={loading} />

      <div className="language-pref-row" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <span className="muted" style={{ fontSize: "0.8rem" }}>主语言:</span>
        <div className="chip-row" style={{ flexWrap: "wrap" }}>
          {LANGUAGE_PREFERENCE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`chip chip-button ${manualLanguage === opt.value ? "chip-button-active" : ""}`}
              onClick={() => onManualLanguageChange?.(opt.value)}
              disabled={loading}
              style={{
                cursor: loading ? "not-allowed" : "pointer",
                padding: "4px 10px",
                background: manualLanguage === opt.value ? "#2f6b46" : "transparent",
                color: manualLanguage === opt.value ? "#fff" : "inherit",
                border: manualLanguage === opt.value ? "1px solid #2f6b46" : "1px solid var(--border, #e5e7eb)",
                borderRadius: 14,
                fontSize: "0.78rem",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <textarea
        className="textarea"
        placeholder="把岗位职责、任职要求、技术栈和加分项贴进来，我们会转成面试重点和训练方案。"
        value={input}
        onChange={(event) => onInputChange(event.target.value)}
        rows={10}
        style={{ minHeight: 220 }}
        disabled={loading}
      />
      <div
        className="muted"
        style={{ fontSize: "0.75rem", marginTop: 6, display: "flex", justifyContent: "space-between" }}
      >
        <span>支持任意长度 JD，建议包含职责、要求、技术栈、加分项。</span>
        <span>{charCount} 字</span>
      </div>

      <div className="button-row" style={{ marginTop: 14 }}>
        <button className="btn btn-primary" onClick={onParse} disabled={!canParse}>
          <Sparkle size={18} />
          {loading ? "正在解析岗位..." : "开始解析"}
        </button>
        <button className="btn btn-ghost" onClick={onLoadSample} disabled={loading}>
          <FileText size={18} />
          加载示例 JD
        </button>
        {isEditing && onCancelEdit ? (
          <button className="btn btn-ghost" onClick={onCancelEdit} disabled={loading}>
            <ArrowClockwise size={16} />
            取消修改
          </button>
        ) : null}
      </div>
    </SectionCard>
  );
}

export { SAMPLE_JD };
