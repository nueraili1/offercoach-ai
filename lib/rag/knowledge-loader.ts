/**
 * 知识库加载器
 *
 * 从 data/knowledge 目录加载本地知识库文档,每个方向一个子目录:
 *   backend / frontend / ai-application / testdev / common
 *
 * 服务端(Node 运行时)用 fs 读取 JSON 文件,带模块级缓存。
 * 客户端无 fs,不应直接调用本模块(由 retrieval.ts 在服务端调用)。
 *
 * server-only 标记:如果客户端组件间接 import 本模块,构建时会直接报错,
 * 防止 node:fs 泄漏到客户端 bundle。
 */
import "server-only";

import fs from "node:fs";
import path from "node:path";

import type { KnowledgeDoc } from "@/types";

const KNOWLEDGE_BASE_DIR = path.join(process.cwd(), "data", "knowledge");

const VALID_DIRECTIONS = ["backend", "frontend", "ai-application", "testdev", "common"] as const;

let cachedDocs: KnowledgeDoc[] | null = null;
const cachedByDirection = new Map<string, KnowledgeDoc[]>();

/** 加载全部知识库文档(带缓存) */
export function loadAllKnowledgeDocs(): KnowledgeDoc[] {
  if (cachedDocs) {
    return cachedDocs;
  }
  const docs: KnowledgeDoc[] = [];
  for (const dir of VALID_DIRECTIONS) {
    const dirDocs = loadDocsFromDirectory(dir);
    docs.push(...dirDocs);
  }
  cachedDocs = docs;
  return docs;
}

/** 按方向加载知识库文档 */
export function loadKnowledgeDocsByDirection(direction: string): KnowledgeDoc[] {
  const normalized = normalizeDirection(direction);
  const cached = cachedByDirection.get(normalized);
  if (cached) {
    return cached;
  }
  const docs = loadDocsFromDirectory(normalized);
  cachedByDirection.set(normalized, docs);
  return docs;
}

function loadDocsFromDirectory(direction: string): KnowledgeDoc[] {
  const dirPath = path.join(KNOWLEDGE_BASE_DIR, direction);
  if (!fs.existsSync(dirPath)) {
    return [];
  }
  const files = fs.readdirSync(dirPath).filter((f) => f.endsWith(".json"));
  const docs: KnowledgeDoc[] = [];
  for (const file of files) {
    const filePath = path.join(dirPath, file);
    try {
      const raw = fs.readFileSync(filePath, "utf-8");
      const doc = JSON.parse(raw) as KnowledgeDoc;
      if (isValidKnowledgeDoc(doc)) {
        // keywords 统一小写,保证检索匹配时大小写不敏感
        docs.push({
          ...doc,
          keywords: doc.keywords.map((k) => k.toLowerCase()),
        });
      }
    } catch {
      // 单个文件解析失败不影响其他文件
    }
  }
  return docs;
}

/** 把岗位解析的中文方向映射到知识库目录名,英文直通 */
function normalizeDirection(direction: string): string {
  const map: Record<string, string> = {
    后端: "backend",
    前端: "frontend",
    "AI 应用": "ai-application",
    AI应用: "ai-application",
    测开: "testdev",
    测试: "testdev",
    综合: "common",
    backend: "backend",
    frontend: "frontend",
    "ai-application": "ai-application",
    testdev: "testdev",
    common: "common",
  };
  return map[direction] ?? "common";
}

function isValidKnowledgeDoc(doc: unknown): doc is KnowledgeDoc {
  if (!doc || typeof doc !== "object") return false;
  const d = doc as Record<string, unknown>;
  return (
    typeof d.id === "string" &&
    typeof d.title === "string" &&
    typeof d.direction === "string" &&
    Array.isArray(d.keywords) &&
    Array.isArray(d.keyPoints) &&
    Array.isArray(d.commonPitfalls) &&
    Array.isArray(d.interviewQuestions) &&
    Array.isArray(d.tags)
  );
}

/** 测试用:清空缓存(知识库变更时重新加载) */
export function clearKnowledgeCache(): void {
  cachedDocs = null;
  cachedByDirection.clear();
}
