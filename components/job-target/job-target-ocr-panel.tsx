"use client";

import { ArrowClockwise, Camera, CheckCircle, FileText, Sparkle, Upload, WarningCircle } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";

import { SectionCard } from "@/components/common/section-card";
import { apiClient } from "@/lib/api/client";
import { JobTargetSourceSwitcher } from "./job-target-source-switcher";
import type { SourceSwitcherValue } from "./job-target-source-switcher";

interface Props {
  source: SourceSwitcherValue;
  onSourceChange: (value: SourceSwitcherValue) => void;
  /** OCR 完成后回调,把识别文本传回父组件 */
  onOcrTextReady: (text: string) => void;
  /** 初始 OCR 文本(从缓存恢复时用) */
  initialOcrText?: string;
  /** 直接基于 OCR 文本解析 */
  onParseFromText: (text: string) => void;
  parseLoading: boolean;
  /** 父组件(workbench)检测到剪贴板图片粘贴时,把 File 传进来触发 OCR */
  pendingPasteImage?: File | null;
  /** paste 图片被消费后,通知父组件清空 */
  onPasteImageConsumed?: () => void;
}

type OcrState =
  | { kind: "idle" }
  | { kind: "uploading"; fileName: string }
  | { kind: "success"; text: string; fileName: string }
  | { kind: "error"; message: string; fileName?: string };

const ACCEPTED_TYPES = "image/png,image/jpeg,image/jpg,image/webp";

export function JobTargetOcrPanel({
  source,
  onSourceChange,
  onOcrTextReady,
  initialOcrText,
  onParseFromText,
  parseLoading,
  pendingPasteImage,
  onPasteImageConsumed,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [ocrState, setOcrState] = useState<OcrState>(() =>
    initialOcrText && initialOcrText.trim().length > 0
      ? { kind: "success", text: initialOcrText, fileName: "已恢复的识别结果" }
      : { kind: "idle" },
  );
  const [editableText, setEditableText] = useState<string>(initialOcrText ?? "");

  const handleFile = useCallback(
    async (file: File) => {
      if (!file) return;
      setOcrState({ kind: "uploading", fileName: file.name });
      try {
        const result = await apiClient.ocrImage(file);
        if (result.success && result.text.trim().length > 0) {
          setOcrState({ kind: "success", text: result.text, fileName: file.name });
          setEditableText(result.text);
          onOcrTextReady(result.text);
        } else {
          setOcrState({
            kind: "error",
            message: result.message ?? "OCR 识别失败，请重试。",
            fileName: file.name,
          });
        }
      } catch (err) {
        setOcrState({
          kind: "error",
          message: err instanceof Error ? err.message : "OCR 识别失败，请重试。",
          fileName: file.name,
        });
      }
    },
    [onOcrTextReady],
  );

  // 消费父组件传来的 paste 图片(Strict Mode 安全:用 ref 去重,避免双跑触发两次 OCR)
  const consumedPasteRef = useRef<File | null>(null);
  useEffect(() => {
    if (!pendingPasteImage) return;
    if (consumedPasteRef.current === pendingPasteImage) return;
    consumedPasteRef.current = pendingPasteImage;
    void handleFile(pendingPasteImage);
    onPasteImageConsumed?.();
  }, [pendingPasteImage, handleFile, onPasteImageConsumed]);

  // OCR panel 内部 paste:已切到截图模式时,直接接管图片粘贴
  const handlePaste = useCallback(
    (event: React.ClipboardEvent<HTMLDivElement>) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            // 正在识别时再次粘贴:静默忽略,避免覆盖进行中的请求
            if (ocrState.kind === "uploading") return;
            void handleFile(file);
            return;
          }
        }
      }
      // 没有图片:不阻止默认行为(让文本粘贴正常工作)
    },
    [handleFile, ocrState.kind],
  );

  function onInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    // 清空 input 让同一文件可重新选择
    event.target.value = "";
  }

  function onTextChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
    const value = event.target.value;
    setEditableText(value);
    onOcrTextReady(value);
  }

  function triggerUpload() {
    fileInputRef.current?.click();
  }

  function retryOcr() {
    if (ocrState.kind === "error" && ocrState.fileName) {
      // 重新上传:让用户重新选文件
      fileInputRef.current?.click();
    } else {
      triggerUpload();
    }
  }

  function parseFromText() {
    if (editableText.trim().length > 0) {
      onParseFromText(editableText);
    }
  }

  const canParse = ocrState.kind === "success" && editableText.trim().length > 0 && !parseLoading;

  return (
    <div className="ocr-panel-paste-area" onPaste={handlePaste}>
      <SectionCard
        title="上传岗位截图"
        description="上传招聘软件截图，或直接 Ctrl+V 粘贴，OCR 识别后可编辑再解析。"
      >
        <JobTargetSourceSwitcher value={source} onChange={onSourceChange} disabled={parseLoading} />

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          onChange={onInputChange}
          style={{ display: "none" }}
        />

        {ocrState.kind === "idle" ? (
          <button
            type="button"
            className="ocr-dropzone"
            onClick={triggerUpload}
            aria-label="上传岗位截图"
          >
            <Camera size={28} />
            <strong>点击上传或 Ctrl+V 粘贴截图</strong>
            <span className="muted" style={{ fontSize: "0.8rem" }}>
              支持 png / jpg / jpeg / webp，也可直接粘贴剪贴板里的截图
            </span>
          </button>
        ) : null}

        {ocrState.kind === "uploading" ? (
          <div className="ocr-status ocr-status-loading">
            <div className="skeleton" style={{ height: 16, borderRadius: 10, marginBottom: 10, width: "60%" }} />
            <div className="skeleton" style={{ height: 14, borderRadius: 8, width: "40%" }} />
            <p className="muted" style={{ marginTop: 10, fontSize: "0.85rem" }}>
              正在识别 {ocrState.fileName}…
            </p>
            <p className="muted" style={{ fontSize: "0.72rem", marginTop: 4 }}>
              识别中如再粘贴会被忽略，请稍候。
            </p>
          </div>
        ) : null}

      {ocrState.kind === "error" ? (
        <div className="empty-state section-card" style={{ background: "var(--sand)" }}>
          <WarningCircle size={24} color="#d56a5f" />
          <h3 style={{ margin: "8px 0 4px" }}>截图没有识别成功</h3>
          <p className="muted" style={{ fontSize: "0.85rem", marginBottom: 12 }}>
            {ocrState.message}
          </p>
          <p className="muted" style={{ fontSize: "0.8rem", marginBottom: 12 }}>
            可以重新上传一张更清晰的截图,或者切换到「粘贴 JD」直接粘贴岗位描述文本。
          </p>
          <div className="button-row" style={{ justifyContent: "flex-start" }}>
            <button type="button" className="btn btn-primary" onClick={retryOcr}>
              <ArrowClockwise size={16} />
              重新上传
            </button>
          </div>
        </div>
      ) : null}

      {ocrState.kind === "success" ? (
        <div className="stack">
          <div className="ocr-success-feedback">
            <CheckCircle size={20} />
            <div className="ocr-success-text">
              <strong>已识别截图内容</strong>
              <span className="muted">
                已提取岗位描述,确认无误后即可解析岗位要求
              </span>
            </div>
          </div>

          <div
            className="muted"
            style={{ fontSize: "0.8rem", display: "flex", justifyContent: "space-between" }}
          >
            <span>
              {ocrState.fileName} · {editableText.length} 字
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={triggerUpload}
              style={{ padding: "4px 10px", fontSize: "0.8rem" }}
            >
              <Upload size={14} />
              重新上传
            </button>
          </div>

          {/* OCR 文本预览:识别成功后在编辑框上方显示一个简短预览,让用户快速确认内容 */}
          {editableText.trim().length > 0 ? (
            <p className="ocr-preview-text">
              {editableText.length > 120
                ? `${editableText.slice(0, 120)}…`
                : editableText}
            </p>
          ) : null}

          <textarea
            className="textarea"
            value={editableText}
            onChange={onTextChange}
            rows={10}
            style={{ minHeight: 200 }}
            placeholder="OCR 识别结果会显示在这里，你可以直接编辑修正后再解析岗位。"
            disabled={parseLoading}
          />
          <div className="button-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={parseFromText}
              disabled={!canParse}
            >
              <Sparkle size={18} />
              {parseLoading ? "正在解析岗位..." : "使用识别结果解析岗位"}
            </button>
          </div>
        </div>
      ) : null}
      </SectionCard>
    </div>
  );
}
