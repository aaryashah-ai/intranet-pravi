"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/shared/lib/cn";
import { settingsPages } from "@/shared/lib/navigation";
import { useApp } from "@/shared/store/app-store";
import { MenuButton } from "@/shared/ui/menu-button";
import { FOCUS_RING } from "@/shared/ui/styles";

const LOOK = "size-9 shrink-0 text-foreground/65 hover:text-foreground";
const HERE = "bg-(--blue-pale) text-(--blue-deep)";

/** Gear beside the bell with the settings of this portal. Inside a job, those of the job come first. */
export function SettingsButton() {
  const { me, leavePage } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const pages = settingsPages(pathname, me);
  if (!pages.length) return null;
  const isHere = pages.some(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
  const icon = <Settings className="size-[18px]" strokeWidth={1.8} />;
  if (pages.length === 1) {
    return (
      <Link
        href={pages[0].href}
        aria-label={pages[0].label}
        title={pages[0].label}
        aria-current={isHere ? "page" : undefined}
        className={cn("grid place-items-center rounded-[7px]", LOOK, FOCUS_RING, isHere && HERE)}
      >
        {icon}
      </Link>
    );
  }
  return (
    <MenuButton
      variant="ghost"
      label="Settings"
      className={cn("rounded-[7px] px-0", LOOK, isHere && HERE)}
      items={pages.map(({ label, href }) => ({ label, onClick: () => leavePage(() => router.push(href)) }))}
    >
      {icon}
    </MenuButton>
  );
}
