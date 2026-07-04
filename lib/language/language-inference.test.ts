import { describe, expect, it } from "vitest";

import { inferPrimaryLanguage, resolvePrimaryLanguage } from "./language-inference";

describe("inferPrimaryLanguage", () => {
  it("空输入返回 null", () => {
    expect(inferPrimaryLanguage("").primary).toBeNull();
    expect(inferPrimaryLanguage("   ").primary).toBeNull();
  });

  it("命中 spring boot -> java", () => {
    const result = inferPrimaryLanguage("需要熟悉 Spring Boot、MyBatis、JVM 调优");
    expect(result.primary).toBe("java");
    expect(result.matched).toContain("java");
  });

  it("命中 jvm 单词边界 -> java", () => {
    const result = inferPrimaryLanguage("了解 JVM 内存模型");
    expect(result.primary).toBe("java");
  });

  it("命中 django / fastapi -> python", () => {
    expect(inferPrimaryLanguage("熟练使用 Django 或 FastAPI").primary).toBe("python");
    expect(inferPrimaryLanguage("熟悉 FastAPI / celery / pandas").primary).toBe("python");
  });

  it("命中 gin / goroutine -> go", () => {
    expect(inferPrimaryLanguage("熟悉 Gin / Gorm 框架").primary).toBe("go");
    expect(inferPrimaryLanguage("理解 goroutine 和 channel").primary).toBe("go");
    expect(inferPrimaryLanguage("使用 golang 开发").primary).toBe("go");
  });

  // ============================================================
  // Go 误判修复:短词 "go" / "gin" 不再走 includes,避免子串误命中
  // ============================================================
  it("不误命中包含 go 子串的普通英文单词(going / good / google)", () => {
    // 这些以前会被 includes("go") 误命中为 go
    expect(inferPrimaryLanguage("going forward with the plan").primary).toBeNull();
    expect(inferPrimaryLanguage("good morning team").primary).toBeNull();
    expect(inferPrimaryLanguage("google it for me").primary).toBeNull();
    expect(inferPrimaryLanguage("we are going to ship soon").primary).toBeNull();
  });

  it("不误命中包含 gin 子串的普通单词(begin / engine / origin)", () => {
    // 以前 includes("gin") 会命中这些
    expect(inferPrimaryLanguage("begin the task now").primary).toBeNull();
    expect(inferPrimaryLanguage("search engine optimization").primary).toBeNull();
    expect(inferPrimaryLanguage("origin of the data").primary).toBeNull();
  });

  it("go 关键词仍能正确命中(golang / goroutine / channel / gin / gorm)", () => {
    // 短词移到 wordRegex 后,词边界命中仍然有效
    expect(inferPrimaryLanguage("gin 框架开发").primary).toBe("go");
    expect(inferPrimaryLanguage("gorm orm").primary).toBe("go");
    expect(inferPrimaryLanguage("golang 后端").primary).toBe("go");
    expect(inferPrimaryLanguage("goroutine + channel").primary).toBe("go");
  });

  it("go 独立词仍可命中(\\bgo\\b 词边界)", () => {
    // "Go" 作为独立词在 JD 里通常是语言,词边界命中是可接受的
    expect(inferPrimaryLanguage("Go 后端开发").primary).toBe("go");
    expect(inferPrimaryLanguage("use Go for backend").primary).toBe("go");
  });

  it("命中 tsx / react + ts -> typescript", () => {
    expect(inferPrimaryLanguage("React + TS 项目经验").primary).toBe("typescript");
    expect(inferPrimaryLanguage("写过 tsx 组件").primary).toBe("typescript");
    expect(inferPrimaryLanguage("熟悉 TypeScript 类型系统").primary).toBe("typescript");
  });

  it("命中 express / node -> javascript", () => {
    expect(inferPrimaryLanguage("使用 Node.js + Express 开发").primary).toBe("javascript");
    expect(inferPrimaryLanguage("熟悉 Vue / Koa 框架").primary).toBe("javascript");
  });

  it("命中 c++ / cpp / stl -> cpp", () => {
    expect(inferPrimaryLanguage("熟悉 C++ STL").primary).toBe("cpp");
    expect(inferPrimaryLanguage("了解 cpp boost 库").primary).toBe("cpp");
  });

  it("无关键词命中返回 null", () => {
    expect(inferPrimaryLanguage("需要一个能讲清项目落地的实习生").primary).toBeNull();
    expect(inferPrimaryLanguage("沟通能力好,有责任心").primary).toBeNull();
  });

  it("多语言同时命中按优先级返回 primary,matched 包含全部", () => {
    // 同时命中 java 和 python(spring + django)
    const result = inferPrimaryLanguage("Spring Boot 和 Django 都用过");
    expect(result.matched).toContain("java");
    expect(result.matched).toContain("python");
    // 优先级:java > python
    expect(result.primary).toBe("java");
  });

  it("不误命中相似单词(available / aviation 等)", () => {
    // available / aviation 不应误命中任何语言
    expect(inferPrimaryLanguage("available aviation").primary).toBeNull();
    // 短 ai / agent / gpt 不在 language 关键词里,不应误命中
    expect(inferPrimaryLanguage("this is an agent for ai").primary).toBeNull();
  });
});

describe("resolvePrimaryLanguage", () => {
  it("用户手动选择优先于推断", () => {
    const r = resolvePrimaryLanguage({ preference: "python", inferred: "java" });
    expect(r.primary).toBe("python");
    expect(r.source).toBe("manual");
  });

  it("auto 退回推断", () => {
    const r = resolvePrimaryLanguage({ preference: "auto", inferred: "java" });
    expect(r.primary).toBe("java");
    expect(r.source).toBe("inferred");
  });

  it("preference 为 null 退回推断", () => {
    const r = resolvePrimaryLanguage({ preference: null, inferred: "go" });
    expect(r.primary).toBe("go");
    expect(r.source).toBe("inferred");
  });

  it("generic 不当作手动选择,退回推断", () => {
    const r = resolvePrimaryLanguage({ preference: "generic", inferred: "java" });
    expect(r.primary).toBe("java");
    expect(r.source).toBe("inferred");
  });

  it("无 preference 无推断 -> unknown", () => {
    const r = resolvePrimaryLanguage({ preference: null, inferred: null });
    expect(r.primary).toBeNull();
    expect(r.source).toBe("unknown");
  });

  it("preference undefined -> 走推断", () => {
    const r = resolvePrimaryLanguage({ preference: undefined, inferred: "python" });
    expect(r.primary).toBe("python");
    expect(r.source).toBe("inferred");
  });
});
