"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { configSections, leaveHref, runsLeave } from "@/shared/lib/navigation";
import { useApp } from "@/shared/store/app-store";
import { PageHeader } from "@/shared/ui/page-header";
import { BalancesView, PersonBalance } from "./balances-view";
import { HolidaysView } from "./holidays-view";
import { PolicyView } from "./policy-view";

/** Holidays, the leave policy and everyone's balances, for the people who run leave or look after it. */
export function ConfigPage({ section, person }: { section: string; person?: string }) {
  const { me } = useApp();
  const router = useRouter();
  const runs = runsLeave(me);
  const sections = configSections(me);
  const allowed = sections.some((s) => s.id === section);
  const elsewhere = sections[0]?.href ?? leaveHref("overview");
  useEffect(() => {
    if (!allowed) router.replace(elsewhere);
  }, [allowed, elsewhere, router]);
  if (!allowed) return null;

  return (
    <>
      <PageHeader
        title={runs ? "Leave settings" : "Holidays and policy"}
        note={runs ? "Company holidays, the leave policy and everyone's leave days." : "Company holidays, and how leave works."}
      />
      {sections.length > 1 ? (
        <nav aria-label={runs ? "Leave settings" : "Holidays and policy"} className="pv-sub mt-0!">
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
