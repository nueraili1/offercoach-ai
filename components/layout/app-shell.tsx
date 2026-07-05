"use client";

import { House, ListChecks, Notebook, PencilSimpleLine, Target } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";

import { apiClient } from "@/lib/api/client";
import { listCachedReviews } from "@/lib/client/interview-cache";
import { mergeReviewHistory } from "@/lib/review/merge-history";
import { ReviewHistoryEntry, ReviewReport } from "@/types";

import { BottomNav } from "./bottom-nav";

const navItems = [
  { href: "/", label: "首页", icon: House },
  { href: "/interview/scenarios", label: "模拟面试", icon: PencilSimpleLine },
  { href: "/job-target", label: "岗位导入", icon: Target },
  { href: "/practice", label: "题库练习", icon: ListChecks },
  { href: "/me/reviews", label: "复盘记录", icon: Notebook },
];

function getWorkspaceTitle(pathname: string) {
  if (pathname.startsWith("/interview/session")) return "面试进行中";
  if (pathname.startsWith("/interview/followup")) return "压力追问";
  if (pathname.startsWith("/interview/scenarios")) return "场景选择";
  if (pathname.startsWith("/job-target")) return "岗位导入";
  if (pathname.startsWith("/practice")) return "题库练习";
  if (pathname.startsWith("/review")) return "本轮复盘";
  if (pathname.startsWith("/me/reviews")) return "复盘记录";
  return "面试工作台";
}

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const title = getWorkspaceTitle(pathname);
  const isInterviewSession = pathname.startsWith("/interview/session");
  const [latestScore, setLatestScore] = useState<string>("--");
  const [totalCount, setTotalCount] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    async function loadOverview() {
      try {
        const [mockHistory, cachedReviews] = await Promise.all([
          apiClient.getReviewHistory(),
          Promise.resolve(listCachedReviews() as ReviewReport[]),
        ]);
        if (cancelled) return;
        const merged: ReviewHistoryEntry[] =
          cachedReviews.length > 0
            ? mergeReviewHistory([], cachedReviews)
            : mockHistory;
        setTotalCount(merged.length);
        setLatestScore(merged[0] ? String(merged[0].score) : "--");
      } catch {
        // 静默降级，保留占位
      }
    }
    void loadOverview();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="shell">
      <div className={`app-frame ${isInterviewSession ? "app-frame-interview" : ""}`}>
        <header className="workspace-topbar">
          <Link href="/" className="brand-mark" aria-label="OfferCoach 首页">
            <span className="brand-dot" />
            <span>OfferCoach</span>
          </Link>
          <span className="workspace-title">{title}</span>
        </header>

        <div className="workspace-body">
          <aside className="workspace-sidebar" aria-label="桌面导航">
            <div className="sidebar-section-label">导航</div>
            <nav className="sidebar-nav">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={active ? "sidebar-link sidebar-link-active" : "sidebar-link"}
                  >
                    <Icon size={18} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="sidebar-status">
              <span className="sidebar-section-label">今日概览</span>
              <strong>{latestScore}</strong>
              <span>最近得分</span>
              <span>累计已练 {totalCount} 次</span>
            </div>
          </aside>

          <section className="app-content">{children}</section>
        </div>
      </div>
      <BottomNav />
    </main>
  );
}
