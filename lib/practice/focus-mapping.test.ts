import { describe, expect, it } from "vitest";

import { buildFocusTags, getFallbackTags, mapWeaknessToTags } from "./focus-mapping";

describe("focus-mapping", () => {
  describe("mapWeaknessToTags", () => {
    it("项目量化 映射到高频题标签", () => {
      const tags = mapWeaknessToTags("项目量化");
      expect(tags).toContain("high-frequency");
    });

    it("缓存一致性 映射到 redis 和 cache 标签", () => {
      const tags = mapWeaknessToTags("缓存一致性");
      expect(tags).toEqual(expect.arrayContaining(["redis", "cache"]));
    });

    it("慢查询排查 映射到 mysql 和 slow-query 标签", () => {
      const tags = mapWeaknessToTags("慢查询排查");
      expect(tags).toEqual(expect.arrayContaining(["mysql", "slow-query", "troubleshooting"]));
    });

    it("性能优化 映射到性能相关标签", () => {
      const tags = mapWeaknessToTags("性能优化");
      expect(tags).toContain("performance");
    });

    it("RAG 评测 映射到 rag 和 evaluation 标签", () => {
      const tags = mapWeaknessToTags("RAG 评测");
      expect(tags).toEqual(expect.arrayContaining(["rag", "evaluation"]));
    });

    it("长句子中包含关键词也能匹配(把两个项目都补出可量化指标)", () => {
      const tags = mapWeaknessToTags("把两个项目都补出可量化指标");
      expect(tags.length).toBeGreaterThan(0);
    });

    it("复习缓存一致性和慢查询排查能匹配多个标签", () => {
      const tags = mapWeaknessToTags("复习缓存一致性和慢查询排查");
      expect(tags).toEqual(
        expect.arrayContaining(["redis", "cache", "mysql", "slow-query", "troubleshooting"]),
      );
    });

    it("完全无法识别的弱项返回空数组", () => {
      const tags = mapWeaknessToTags("zzz完全不存在的弱项xxx");
      expect(tags).toEqual([]);
    });
  });

  describe("buildFocusTags", () => {
    it("合并多个弱项的标签并去重", () => {
      const tags = buildFocusTags(["缓存一致性", "慢查询排查"]);
      expect(tags).toEqual(
        expect.arrayContaining(["redis", "cache", "mysql", "slow-query", "troubleshooting"]),
      );
      expect(new Set(tags).size).toBe(tags.length);
    });

    it("空数组返回兜底标签", () => {
      const tags = buildFocusTags([]);
      expect(tags).toEqual(getFallbackTags());
    });

    it("所有弱项都匹配不到时返回兜底标签", () => {
      const tags = buildFocusTags(["zzz无法识别", "yyy也不识别"]);
      expect(tags).toEqual(getFallbackTags());
    });

    it("部分能匹配时只用匹配到的标签,不加兜底", () => {
      const tags = buildFocusTags(["缓存一致性", "zzz无法识别"]);
      expect(tags).toEqual(expect.arrayContaining(["redis", "cache"]));
      expect(tags).not.toContain("high-frequency");
    });

    it("兜底标签是高频题", () => {
      expect(getFallbackTags()).toEqual(["high-frequency"]);
    });
  });
});
