"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { label: "New joiners", href: "/people/joiners" },
  { label: "Form templates", href: "/people/joiners/forms" },
];

/** The people, and the forms they can get. */
export function JoinersTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="New joiners" className="pv-sub mt-0!">
      {TABS.map(({ label, href }) => (
        <Link key={href} href={href} aria-current={href === pathname ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
