"use client";

import { usePathname } from "next/navigation";
import { areaOf, HOME_ITEM, isCurrent, navItems } from "@/shared/lib/navigation";
import { useApp } from "@/shared/store/app-store";
import { NavLink } from "./nav-link";

/** Small tab bar at the bottom on phones and tablets. */
export function MobileTabs() {
  const { me, data } = useApp();
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="pv-tabs">
      {[HOME_ITEM, ...navItems(areaOf(pathname), me, data.people)].map((item) => (
        <NavLink key={item.href} showIcon item={item} current={isCurrent(item, pathname)} />
      ))}
    </nav>
  );
}
