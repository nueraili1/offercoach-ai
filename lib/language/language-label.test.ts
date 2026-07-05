import { describe, expect, it } from "vitest";

import { PRACTICE_LANGUAGE_FILTER_OPTIONS, languageLabel } from "./language-label";

describe("language-label", () => {
  it("languageLabel 能返回基础中文标签", () => {
    expect(languageLabel("cpp")).toBe("C++");
    expect(languageLabel("go")).toBe("Go");
    expect(languageLabel(null)).toBe("未指定");
  });

  it("题库语言筛选保留四个主流选项并移除 TypeScript", () => {
    expect(PRACTICE_LANGUAGE_FILTER_OPTIONS.map((item) => item.value)).toEqual([
      "all",
      "java",
      "python",
      "go",
      "cpp",
    ]);
  });
});
