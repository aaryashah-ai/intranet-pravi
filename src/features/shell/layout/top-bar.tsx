"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/lib/cn";
import { areaOf, HOME_ITEM, isCurrent, navItems, PORTAL_NAMES } from "@/shared/lib/navigation";
import { useApp } from "@/shared/store/app-store";
import { Logo } from "@/shared/ui/logo";
import { FOCUS_RING } from "@/shared/ui/styles";
import { NavLink } from "./nav-link";
import { SettingsButton } from "./settings-button";
import { UserMenu } from "./user-menu";

/** Logo, page links, settings, bell and account. On phones the links move to the tab bar at the bottom. */
export function TopBar({ isHome }: { isHome: boolean }) {
  const { me, data, unreadCount, panelOpen, setPanelOpen } = useApp();
  const pathname = usePathname();
  const area = areaOf(pathname);
  return (
    <header className="pv-top">
      <Link href="/" className="pv-brand" aria-label="Pravi Intranet home">
        <Logo alt="" />
        {area in PORTAL_NAMES ? <span>{PORTAL_NAMES[area as keyof typeof PORTAL_NAMES]}</span> : null}
      </Link>
      {isHome ? null : (
        <nav aria-label="Main" className="pv-nav">
          {[HOME_ITEM, ...navItems(area, me, data.people)].map((item) => (
            <NavLink key={item.href} item={item} current={isCurrent(item, pathname)} />
          ))}
        </nav>
      )}
      <SettingsButton />
      <button
        type="button"
        data-bell
        data-count={unreadCount || undefined}
        aria-label={unreadCount ? `Notifications, ${unreadCount} new` : "Notifications"}
        aria-expanded={panelOpen}
        onClick={() => setPanelOpen(!panelOpen)}
        className={cn(
          "relative grid size-9 shrink-0 cursor-pointer place-items-center rounded-[7px] text-foreground/65 hover:text-foreground",
          FOCUS_RING,
        )}
      >
        <Bell className="size-[18px]" strokeWidth={1.8} />
      </button>
      <UserMenu />
    </header>
  );
}
