"use client";

import { Briefcase, CalendarDays, Users } from "lucide-react";
import Link from "next/link";
import { PendingDocuments } from "@/features/onboarding/staff-documents";
import { Logo } from "@/shared/ui/logo";
import { CARD, FOCUS_RING, MUTED } from "@/shared/ui/styles";
import { usesPeople, usesRecruitment } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { ATS_HOME, PORTAL_NAMES } from "@/shared/lib/navigation";
import type { Me } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { Greeting } from "./greeting";

/** Add an entry here to put another portal on the landing page. */
const PORTALS = [
  {
    name: PORTAL_NAMES.recruitment,
    description: "Jobs, candidates, interviews and feedback",
    icon: Briefcase,
    href: ATS_HOME,
    allow: usesRecruitment,
  },
  {
    name: PORTAL_NAMES.leave,
    description: "Leave, approvals and holidays",
    icon: CalendarDays,
    href: "/leave/dashboard",
    allow: () => true,
  },
  {
    name: PORTAL_NAMES.people,
    description: "Accounts, roles, departments and teams",
    icon: Users,
    href: "/people",
    allow: usesPeople,
  },
] satisfies { allow: (me: Me) => boolean; [key: string]: unknown }[];

export function HomePage() {
  const { me } = useApp();
  return (
    <>
      <Logo className="pv-land-logo" />
      <header className="pv-land-head">
        <Greeting name={me.name.split(" ")[0]} />
        <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.55] text-foreground/55">
          Everything Pravi Research runs on, behind one sign-in.
        </p>
      </header>
      <PendingDocuments />
      <div className="pv-portals">
        {PORTALS.filter(({ allow }) => allow(me)).map(({ name, description, icon: Icon, href }) => (
          <Link
            key={name}
            href={href}
            className={cn(CARD, "flex cursor-pointer flex-col items-start gap-5 p-6 text-left sm:p-7", FOCUS_RING)}
          >
            <span className="grid size-12 place-items-center rounded-[10px] bg-foreground/[0.06]">
              <Icon className="size-6" />
            </span>
            <span>
              <span className="block text-[19px] leading-7 font-semibold">{name}</span>
              <span className={cn("mt-1 block text-[15px] leading-[1.5]", MUTED)}>{description}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
