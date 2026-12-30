"use client";

import { useState } from "react";
import type { CalendarFeed, Leave } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { initials, today } from "@/shared/lib/format";
import { monthName, monthOf } from "@/shared/lib/month";
import { useApp } from "@/shared/store/app-store";
import { Panel } from "@/shared/ui/panel";
import { PillGroup } from "@/shared/ui/pill-group";
import { FOCUS_RING, MUTED, THIN_SCROLLBAR } from "@/shared/ui/styles";
import { LeaveCalendar, usePersonTone, useMonthFeed } from "./leave-calendar";
import { LeavePanel, stampOf } from "./leave-panel";
import { leaveDates } from "./leave-row";
import { HistoryTable, LeaveTable } from "./leave-table";

const VIEWS = [
  { value: "calendar", label: "Calendar" },
  { value: "table", label: "Table" },
  { value: "history", label: "History" },
];

/** The leave of the people someone manages, as a calendar, a table or their history, with the people beside it. */
export function TeamLeave({ toApprove, reload }: { toApprove: Leave[]; reload: () => Promise<void> }) {
  const [view, setView] = useState("calendar");
  const [month, setMonth] = useState(() => monthOf(today()));
  const [chosen, setChosen] = useState<string[]>([]);
  const { value: feed, error } = useMonthFeed(month, stampOf(toApprove));
  const shared = { month, onMonth: setMonth, feed, error, chosen };
  const names = feed?.people.filter((p) => chosen.includes(p.employee_id)).map((p) => p.employee_name) ?? [];
  return (
    <>
      <div className="mb-4">
        <PillGroup as="tabs" label="How to show the team's leave" value={view} options={VIEWS} onChange={setView} />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
        {view === "history" ? (
          <HistoryTable names={names} chosen={chosen} toApprove={toApprove} onChanged={reload} />
        ) : view === "table" ? (
          <LeaveTable {...shared} toApprove={toApprove} onChanged={reload} />
        ) : (
          <LeaveCalendar team {...shared} />
        )}
        <div className="flex min-w-0 flex-col gap-6">
          <Members month={month} feed={feed} failed={!!error} chosen={chosen} onChoose={setChosen} />
          {/* the history has every waiting request, with the same buttons */}
          {view === "history" ? null : (
            <LeavePanel title="Waiting for your approval" leaves={toApprove} actions="decide" reload={reload} empty="Nothing is waiting for you." />
          )}
        </div>
      </div>
    </>
  );
}

interface MembersProps {
  month: string;
  feed?: CalendarFeed;
  failed: boolean;
  chosen: string[];
  onChoose: (ids: string[]) => void;
}

/** Everyone in the team. Choosing people highlights their leave, choosing someone again takes them out. */
function Members({ month, feed, failed, chosen, onChoose }: MembersProps) {
  const { me } = useApp();
  const toneOf = usePersonTone();
  // the list stays while another month loads
  const [last, setLast] = useState(feed);
  if (feed && feed !== last) setLast(feed);
  const people = (feed ?? last)?.people.filter((p) => p.employee_id !== me.id);

  const toggle = (id: string) => onChoose(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  /** What the person has in this month, in a few words. */
  const away = (id: string) => {
    if (!feed) return "";
    const inMonth = (from: string, to: string) => monthOf(from) <= month && monthOf(to) >= month;
    const parts = [
      ...feed.leaves
        .filter((l) => l.employee_id === id && inMonth(l.from_day, l.to_day))
        .map((l) => leaveDates(l) + (l.status === "pending" ? " (waiting)" : "")),
      ...feed.birthdays
        .filter((b) => b.employee_id === id && inMonth(b.day, b.day))
        .map((b) => `birthday ${leaveDates({ from_day: b.day, to_day: b.day })}`),
    ];
    return parts.length ? parts.join(", ") : `No leave in ${monthName(month).split(" ")[0]}`;
  };

  return (
    <Panel
      title="Team members"
      action={
        chosen.length ? (
          <button type="button" className="pv-link text-[13px]" onClick={() => onChoose([])}>
            Show everyone
          </button>
        ) : null
      }
    >
      {people?.length ? (
        <ul className={cn("lm divide-y divide-foreground/[0.07]", THIN_SCROLLBAR)}>
          {people.map((p) => (
            <li key={p.employee_id}>
              <button
                type="button"
                aria-pressed={chosen.includes(p.employee_id)}
                data-person={toneOf(p.employee_id)}
                className={FOCUS_RING}
                onClick={() => toggle(p.employee_id)}
              >
                <i aria-hidden="true">{initials(p.employee_name)}</i>
                <span>
                  <b>{p.employee_name}</b>
                  <small>{away(p.employee_id) || p.job_title}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={cn("px-4 py-3.5 text-[13.5px]", MUTED)}>
          {people ? "No one is in your team." : failed ? "Could not load your team." : "Loading…"}
        </p>
      )}
    </Panel>
  );
}
