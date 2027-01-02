"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { can } from "@/shared/lib/access";
import { useApp } from "@/shared/store/app-store";

const TABS = [
  { label: "New joiners", href: "/people/joiners", see: "onboarding.read" },
  { label: "Form templates", href: "/people/joiners/forms", see: "onboarding_forms.read" },
] as const;

/** The people, and the forms they can get. */
export function JoinersTabs() {
  const pathname = usePathname();
  const { me } = useApp();
  return (
    <nav aria-label="New joiners" className="pv-sub mt-0!">
      {TABS.filter((tab) => can(me, tab.see)).map(({ label, href }) => (
        <Link key={href} href={href} aria-current={href === pathname ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
