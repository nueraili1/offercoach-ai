"use client";

import { Camera, FileText, LinkSimple } from "@phosphor-icons/react";

import type { JobTargetInputSource } from "@/lib/client/job-target-cache";

export type SourceSwitcherValue = JobTargetInputSource | "link";

interface Props {
  value: SourceSwitcherValue;
  onChange: (value: SourceSwitcherValue) => void;
  disabled?: boolean;
}

const sources: Array<{
  value: SourceSwitcherValue;
  label: string;
  icon: typeof FileText;
  disabled?: boolean;
  hint?: string;
}> = [
  { value: "jd-text", label: "粘贴 JD", icon: FileText },
  { value: "ocr-image", label: "上传截图", icon: Camera },
  { value: "link", label: "招聘链接", icon: LinkSimple, disabled: true, hint: "后续支持" },
];

export function JobTargetSourceSwitcher({ value, onChange, disabled }: Props) {
  return (
    <div className="input-methods" role="tablist" aria-label="选择岗位输入来源">
      {sources.map((source) => {
        const Icon = source.icon;
        const isActive = value === source.value;
        const isDisabled = disabled || source.disabled;
        const className = [
          "input-method",
          isActive ? "input-method-active" : "",
          isDisabled ? "input-method-disabled" : "",
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <button
            key={source.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-disabled={isDisabled}
            disabled={isDisabled}
            className={className}
            onClick={() => {
              if (!isDisabled) onChange(source.value);
            }}
            title={source.hint}
          >
            <Icon size={14} />
            {source.label}
            {source.hint ? <span className="muted" style={{ fontSize: "0.75rem" }}>（{source.hint}）</span> : null}
          </button>
        );
      })}
    </div>
  );
}
