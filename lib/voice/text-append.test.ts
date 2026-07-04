import { describe, expect, it } from "vitest";

import { appendTranscript } from "./text-append";

describe("voice/text-append — appendTranscript", () => {
  it("existing 为空时直接返回 newText(trim 后)", () => {
    expect(appendTranscript("", "我在做后端实习")).toBe("我在做后端实习");
  });

  it("existing 全是空白时也直接返回 newText", () => {
    expect(appendTranscript("   \n  ", "我在做后端实习")).toBe(
      "我在做后端实习",
    );
  });

  it("newText 为空时返回 existing(不变)", () => {
    expect(appendTranscript("已有内容", "")).toBe("已有内容");
  });

  it("existing 末尾是中文标点(句号/问号/感叹号)时,直接拼接不加分隔", () => {
    expect(appendTranscript("第一段。", "第二段")).toBe("第一段。第二段");
    expect(appendTranscript("第一段？", "第二段")).toBe("第一段？第二段");
    expect(appendTranscript("第一段！", "第二段")).toBe("第一段！第二段");
  });

  it("existing 末尾是逗号/顿号/分号时,直接拼接不加分隔", () => {
    expect(appendTranscript("第一段，", "第二段")).toBe("第一段，第二段");
    expect(appendTranscript("第一段、", "第二段")).toBe("第一段、第二段");
    expect(appendTranscript("第一段；", "第二段")).toBe("第一段；第二段");
  });

  it("existing 末尾是空格/换行时,直接拼接(已有分隔)", () => {
    expect(appendTranscript("第一段 ", "第二段")).toBe("第一段 第二段");
    expect(appendTranscript("第一段\n", "第二段")).toBe("第一段\n第二段");
  });

  it("existing 末尾是英文字母/数字 且 newText 以英文开头时,补空格分隔", () => {
    // 例如 "used Redis" + "Spring Boot" -> "used Redis Spring Boot"
    expect(appendTranscript("used Redis", "Spring Boot")).toBe(
      "used Redis Spring Boot",
    );
  });

  it("existing 末尾是英文字母 且 newText 以中文开头时,补中文逗号更自然", () => {
    // 例如 "Redis" + "数据库用的" -> "Redis，数据库用的"
    expect(appendTranscript("数据库用的 Redis", "数据库用的")).toBe(
      "数据库用的 Redis，数据库用的",
    );
  });

  it("existing 末尾是中文 且 newText 以英文开头时,补中文逗号", () => {
    // 例如 "数据库用的" + "Redis" -> "数据库用的，Redis"
    expect(appendTranscript("数据库用的", "Redis")).toBe(
      "数据库用的，Redis",
    );
  });

  it("existing 末尾是中文 且 newText 以中文开头时,补中文逗号", () => {
    expect(appendTranscript("第一段", "第二段")).toBe("第一段，第二段");
  });

  it("newText 以标点开头时,直接拼接(不重复加分隔)", () => {
    expect(appendTranscript("第一段", "，第二段")).toBe("第一段，第二段");
    expect(appendTranscript("第一段", "。第二段")).toBe("第一段。第二段");
  });

  it("existing 末尾有空白时保留 existing 原样直接拼接(已有分隔)", () => {
    // existing 末尾空白视为已有分隔,保留 existing 原样 + newText
    expect(appendTranscript("第一段  ", "第二段")).toBe("第一段  第二段");
  });

  it("trim newText 开头空白后再判是否标点开头", () => {
    expect(appendTranscript("第一段", "  第二段")).toBe("第一段，第二段");
  });

  it("混合场景:中英混合回答追加", () => {
    // 真实场景:第一段已含 Redis,第二段说 MySQL
    expect(
      appendTranscript(
        "我在项目里用 Redis 做缓存",
        "数据库用的是 MySQL",
      ),
    ).toBe("我在项目里用 Redis 做缓存，数据库用的是 MySQL");
  });

  it("英文场景:两段都是英文时补空格", () => {
    expect(
      appendTranscript("I used Spring Boot", "and Redis for caching"),
    ).toBe("I used Spring Boot and Redis for caching");
  });

  it("不修改 existing 原文(只拼接,不替换)", () => {
    const existing = "用户手动改过的内容";
    const result = appendTranscript(existing, "追加内容");
    expect(result.startsWith(existing.replace(/\s+$/, ""))).toBe(true);
    expect(result).toContain("用户手动改过的内容");
    expect(result).toContain("追加内容");
  });
});
