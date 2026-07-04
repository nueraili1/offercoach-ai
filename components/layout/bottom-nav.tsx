"use client";

import { House, ChatCircleDots, Stack, TrendUp } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "首页", icon: House },
  { href: "/interview/scenarios", label: "模拟面试", icon: ChatCircleDots },
  { href: "/practice", label: "题库练习", icon: Stack },
  { href: "/me/reviews", label: "我的复盘", icon: TrendUp },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="bottom-nav" aria-label="主导航">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href !== "/" && pathname.startsWith(href));
        return (
          <Link key={href} href={href} className={`nav-link ${active ? "nav-link-active" : ""}`.trim()}>
            <Icon size={22} weight={active ? "fill" : "regular"} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
