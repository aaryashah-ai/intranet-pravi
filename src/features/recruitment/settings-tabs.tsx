"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { recruitmentSettings } from "@/shared/lib/navigation";
import { useApp } from "@/shared/store/app-store";

/** Tabs across the recruitment settings pages. Hidden for people who can open only one of them. */
export function SettingsTabs() {
  const { me } = useApp();
  const pathname = usePathname();
  const pages = recruitmentSettings(me);
  if (pages.length < 2) return null;
  return (
    <nav aria-label="Settings" className="pv-sub mt-0!">
      {pages.map(({ label, href }) => (
        <Link key={href} href={href} aria-current={href === pathname ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
