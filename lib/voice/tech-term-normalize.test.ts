import { describe, expect, it } from "vitest";

import { normalizeTechTerms } from "./tech-term-normalize";

describe("voice/tech-term-normalize — normalizeTechTerms", () => {
  it("空字符串直接返回", () => {
    expect(normalizeTechTerms("")).toBe("");
  });

  it("纯中文句子不被动(没有技术词)", () => {
    expect(normalizeTechTerms("我在做后端实习")).toBe("我在做后端实习");
    expect(normalizeTechTerms("数据库用的 MySQL 缓存用的 Redis")).toBe(
      "数据库用的 MySQL 缓存用的 Redis",
    );
  });

  it("redis -> Redis(大小写归一)", () => {
    expect(normalizeTechTerms("我用 redis 做缓存")).toBe("我用 Redis 做缓存");
    expect(normalizeTechTerms("用 REDIS 做缓存")).toBe("用 Redis 做缓存");
  });

  it("mysql / my sql -> MySQL", () => {
    expect(normalizeTechTerms("数据库用 mysql")).toBe("数据库用 MySQL");
    expect(normalizeTechTerms("数据库用 my sql")).toBe("数据库用 MySQL");
    expect(normalizeTechTerms("数据库用 MYSQL")).toBe("数据库用 MySQL");
  });

  it("springboot / spring boot -> Spring Boot", () => {
    expect(normalizeTechTerms("用 springboot 开发")).toBe("用 Spring Boot 开发");
    expect(normalizeTechTerms("用 spring boot 开发")).toBe("用 Spring Boot 开发");
    expect(normalizeTechTerms("用 SPRINGBOOT 开发")).toBe("用 Spring Boot 开发");
  });

  it("reactjs / react js / react -> React(单词边界)", () => {
    expect(normalizeTechTerms("用 reactjs 开发")).toBe("用 React 开发");
    expect(normalizeTechTerms("用 react js 开发")).toBe("用 React 开发");
    expect(normalizeTechTerms("用 react 开发")).toBe("用 React 开发");
  });

  it("vuejs / vue js / vue -> Vue(单词边界)", () => {
    expect(normalizeTechTerms("用 vuejs 开发")).toBe("用 Vue 开发");
    expect(normalizeTechTerms("用 vue js 开发")).toBe("用 Vue 开发");
    expect(normalizeTechTerms("用 vue 开发")).toBe("用 Vue 开发");
  });

  it("api -> API", () => {
    expect(normalizeTechTerms("我设计 api 接口")).toBe("我设计 API 接口");
    expect(normalizeTechTerms("写一个 api")).toBe("写一个 API");
  });

  it("sdk -> SDK", () => {
    expect(normalizeTechTerms("用 sdk 接入")).toBe("用 SDK 接入");
  });

  it("websocket / web socket -> WebSocket", () => {
    expect(normalizeTechTerms("用 websocket 通信")).toBe("用 WebSocket 通信");
    expect(normalizeTechTerms("用 web socket 通信")).toBe("用 WebSocket 通信");
  });

  it("kafka -> Kafka", () => {
    expect(normalizeTechTerms("用 kafka 做队列")).toBe("用 Kafka 做队列");
  });

  it("rabbit mq / rabbitmq -> RabbitMQ", () => {
    expect(normalizeTechTerms("用 rabbitmq 做队列")).toBe("用 RabbitMQ 做队列");
    expect(normalizeTechTerms("用 rabbit mq 做队列")).toBe("用 RabbitMQ 做队列");
  });

  it("rag -> RAG", () => {
    expect(normalizeTechTerms("用 rag 做检索")).toBe("用 RAG 做检索");
  });

  it("prompt -> Prompt", () => {
    expect(normalizeTechTerms("改一下 prompt")).toBe("改一下 Prompt");
  });

  it("agent -> Agent", () => {
    expect(normalizeTechTerms("做了个 agent")).toBe("做了个 Agent");
  });

  it("workflow -> Workflow", () => {
    expect(normalizeTechTerms("用 workflow 编排")).toBe("用 Workflow 编排");
  });

  it("tool calling -> Tool Calling", () => {
    expect(normalizeTechTerms("用 tool calling 调用")).toBe("用 Tool Calling 调用");
    expect(normalizeTechTerms("用 toolcalling 调用")).toBe("用 Tool Calling 调用");
  });

  it("docker -> Docker", () => {
    expect(normalizeTechTerms("用 docker 部署")).toBe("用 Docker 部署");
  });

  it("kubernetes / k8s -> Kubernetes / K8s", () => {
    expect(normalizeTechTerms("用 kubernetes 编排")).toBe("用 Kubernetes 编排");
    expect(normalizeTechTerms("用 k8s 编排")).toBe("用 K8s 编排");
  });

  it("nginx -> Nginx", () => {
    expect(normalizeTechTerms("用 nginx 反向代理")).toBe("用 Nginx 反向代理");
  });

  it("grpc -> gRPC", () => {
    expect(normalizeTechTerms("用 grpc 通信")).toBe("用 gRPC 通信");
  });

  // ---- 防误伤测试 ----
  it("正常英文句子不被动(没有技术词)", () => {
    expect(normalizeTechTerms("I am a backend developer")).toBe(
      "I am a backend developer",
    );
  });

  it("含'application'不应被错改为 API", () => {
    // application 不是 api,不应被替换
    expect(normalizeTechTerms("application layer")).toBe("application layer");
  });

  it("已经正确大小写的技术词不被动", () => {
    expect(normalizeTechTerms("用 Redis 做缓存")).toBe("用 Redis 做缓存");
    expect(normalizeTechTerms("用 MySQL 数据库")).toBe("用 MySQL 数据库");
    expect(normalizeTechTerms("用 Spring Boot 开发")).toBe("用 Spring Boot 开发");
  });

  it("混合场景:中英混合回答归一化", () => {
    const input = "我用 springboot 和 my sql 开发,用 redis 做缓存,用 kafka 做消息队列";
    const expected = "我用 Spring Boot 和 MySQL 开发,用 Redis 做缓存,用 Kafka 做消息队列";
    expect(normalizeTechTerms(input)).toBe(expected);
  });

  it("技术词作为子串不误伤(单词边界)", () => {
    // 'reactive' 里的 'react' 不应被替换
    expect(normalizeTechTerms("reactive programming")).toBe("reactive programming");
    // 'dockerize' 里的 'docker' 不应被替换(只匹配 docker 单词本身)
    expect(normalizeTechTerms("dockerize the app")).toBe("dockerize the app");
  });

  it("多个相同技术词都归一化", () => {
    expect(normalizeTechTerms("redis 和 redis 是同一个")).toBe("Redis 和 Redis 是同一个");
  });
});
