"use client";

import { ArrowRight, Camera, FileText, Fire, PencilSimple } from "@phosphor-icons/react";
import Link from "next/link";

import type { JobSnapshot } from "@/lib/job-target/battle-plan";
import { languageLabel } from "@/lib/language/language-label";
import type { ProgrammingLanguage } from "@/types";

interface Props {
  snapshot: JobSnapshot;
  packId: string;
  inputSource: "jd-text" | "ocr-image";
  focusAreas: string[];
  primaryLanguage?: ProgrammingLanguage | null;
  onResetToInput: () => void;
}

export function JobTargetActionbar({
  snapshot,
  packId,
  inputSource,
  focusAreas,
  primaryLanguage,
  onResetToInput,
}: Props) {
  const isFromOcr = inputSource === "ocr-image";
  const sourceLabel = isFromOcr ? "已从截图识别岗位" : "已解析岗位要求";
  const SourceIcon = isFromOcr ? Camera : FileText;
  const showLanguageBadge = primaryLanguage && primaryLanguage !== "generic";
  const languageName = showLanguageBadge ? languageLabel(primaryLanguage) : null;
  const focusTop = focusAreas.slice(0, 2).filter(Boolean);
  const conclusion =
    focusTop.length > 0
      ? `这个岗位更偏 ${focusTop.join(" + ")}`
      : `这个岗位偏 ${snapshot.style} · ${snapshot.difficulty}`;
  const languageConclusion = languageName
    ? `当前已按 ${languageName} 主栈做专项题和模拟偏置，更适合直接进入这一套。`
    : "当前按岗位方向做通用专项题和模拟偏置。";
  const primaryCta = languageName ? `立即开始 ${languageName} 岗位模拟` : "立即开始岗位模拟";
  const packCta = languageName ? `先练 ${languageName} 专项题` : "先练岗位专项题";

  return (
    <section className="job-target-actionbar" aria-label="岗位解析结果总控">
      <div className="actionbar-head">
        <div className="actionbar-head-main">
          <span className={`actionbar-source ${isFromOcr ? "is-ocr" : "is-jd"}`}>
            <SourceIcon size={14} />
            {sourceLabel}
          </span>
          <h2 className="actionbar-role">{snapshot.roleTitle}</h2>
          <span className="actionbar-company muted">{snapshot.company}</span>
          <span className="actionbar-direction tag">{snapshot.direction}</span>
          {showLanguageBadge ? (
            <span
              className="actionbar-language tag"
              aria-label={`主语言:${languageName}`}
              style={{ background: "#2f6b46", color: "#fff", borderColor: "#2f6b46" }}
            >
              {languageName}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="btn btn-ghost actionbar-edit"
          onClick={onResetToInput}
          aria-label="修改输入"
        >
          <PencilSimple size={14} />
          修改
        </button>
      </div>

      <p className="actionbar-conclusion" style={{ marginBottom: 6 }}>
        {conclusion}
      </p>
      <p className="section-meta" style={{ marginBottom: 14 }}>
        {languageConclusion}
      </p>

      <div className="actionbar-actions">
        <Link
          href="/interview/session/job-target/live"
          className="btn btn-primary actionbar-primary"
        >
          <ArrowRight size={18} />
          {primaryCta}
        </Link>
        <Link href={`/practice/job-pack/${packId}`} className="btn btn-ghost actionbar-secondary">
          {packCta}
        </Link>
        <Link href="/interview/followup/pressure" className="btn btn-ghost actionbar-secondary">
          <Fire size={16} />
          项目深挖模式
        </Link>
      </div>
    </section>
  );
}
