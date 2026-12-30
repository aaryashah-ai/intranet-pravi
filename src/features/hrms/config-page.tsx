"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { configSections, leaveHref } from "@/shared/lib/navigation";
import { useApp } from "@/shared/store/app-store";
import { PageHeader } from "@/shared/ui/page-header";
import { BalancesView, PersonBalance } from "./balances-view";
import { HolidaysView } from "./holidays-view";
import { PolicyView } from "./policy-view";

/** Holidays, the leave policy and everyone's balances, for the people who run leave or look after it. */
export function ConfigPage({ section, person }: { section: string; person?: string }) {
  const { me } = useApp();
  const router = useRouter();
  const sections = configSections(me);
  const allowed = sections.some((s) => s.id === section);
  const elsewhere = sections[0]?.href ?? leaveHref("overview");
  useEffect(() => {
    if (!allowed) router.replace(elsewhere);
  }, [allowed, elsewhere, router]);
  if (!allowed) return null;

  return (
    <>
      <PageHeader title="Config & holidays" note="Company holidays, the leave policy and everyone's leave days." />
      {sections.length > 1 ? (
        <nav aria-label="Config & holidays" className="pv-sub mt-0!">
          {sections.map((s) => (
            <Link key={s.id} href={s.href} scroll={false} aria-current={s.id === section ? "page" : undefined}>
              {s.label}
            </Link>
          ))}
        </nav>
      ) : null}
      {section === "holidays" ? (
        <HolidaysView />
      ) : section === "policy" ? (
        <PolicyView />
      ) : person ? (
        <PersonBalance key={person} id={person} />
      ) : (
        <BalancesView />
      )}
    </>
  );
}
