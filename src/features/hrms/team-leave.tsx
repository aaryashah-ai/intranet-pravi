"use client";

import { useState } from "react";
import type { CalendarPerson, Leave } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { initials, today } from "@/shared/lib/format";
import { monthName, monthOf } from "@/shared/lib/month";
import { hasTeam } from "@/shared/lib/navigation";
import { useApp } from "@/shared/store/app-store";
import { Panel } from "@/shared/ui/panel";
import { PillGroup } from "@/shared/ui/pill-group";
import { SearchField } from "@/shared/ui/search-field";
import { Select } from "@/shared/ui/select";
import { FOCUS_RING, MUTED, THIN_SCROLLBAR } from "@/shared/ui/styles";
import { OwnTeams } from "@/features/people/own-teams";
import { LeaveCalendar, usePersonTone, useMonthFeed, type LeaveCalendarProps } from "./leave-calendar";
import { stampOf } from "./leave-panel";
import { leaveDates } from "./leave-row";
import { HistoryTable, LeaveTable } from "./leave-table";

const ALL_TEAMS = "all";
/** With more people than this, the list of members gets a search field. */
const MANY = 8;

/** The leave of the people someone manages, as a table, a calendar or their history, with the people beside it, and who reports to whom. */
export function TeamLeave({ toApprove, reload }: { toApprove: Leave[]; reload: () => Promise<void> }) {
  const [view, setView] = useState("table");
  const [month, setMonth] = useState(() => monthOf(today()));
  const [chosen, setChosen] = useState<string[]>([]);
  const [team, setTeam] = useState(ALL_TEAMS);
  const { data, me } = useApp();
  const { value: loaded, error } = useMonthFeed(month, stampOf(toApprove));
  // the people stay on the screen while another month loads
  const [last, setLast] = useState(loaded);
  if (loaded && loaded !== last) setLast(loaded);
  const everyone = (loaded ?? last)?.people.filter((p) => p.employee_id !== me.id);

  const teams = new Map(everyone?.map((p) => [p.team_id ?? "", p.team_name ?? "No team"]));
  const people = everyone?.filter((p) => team === ALL_TEAMS || (p.team_id ?? "") === team);
  const inTeam = new Set(people?.map((p) => p.employee_id));
  const only = <T extends { employee_id: string }>(rows: T[]) => (team === ALL_TEAMS ? rows : rows.filter((r) => inTeam.has(r.employee_id)));
  const feed = loaded && { ...loaded, leaves: only(loaded.leaves), birthdays: only(loaded.birthdays) };
  const waiting = only(toApprove);

  const shared = { month, onMonth: setMonth, feed, error, chosen };
  const names = everyone?.filter((p) => chosen.includes(p.employee_id)).map((p) => p.employee_name) ?? [];
  const views = [
    { value: "table", label: "Table", count: toApprove.length || undefined },
    { value: "calendar", label: "Calendar" },
    { value: "history", label: "History" },
    ...(hasTeam(me, data.people) ? [{ value: "structure", label: "Structure" }] : []),
  ];
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <PillGroup as="tabs" label="How to show the team's leave" value={view} options={views} onChange={setView} />
        {teams.size > 1 && view !== "structure" ? (
          <div className="w-[240px] max-w-full">
            <Select
              label="Team"
              value={team}
              options={[
                { value: ALL_TEAMS, label: "All teams" },
                ...[...teams].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
              ]}
              onChange={(id) => {
                setTeam(id);
                setChosen([]);
              }}
            />
          </div>
        ) : null}
      </div>
      {view === "structure" ? (
        <OwnTeams />
      ) : (
        <div className="leave-fill">
          {view === "history" ? (
            <HistoryTable names={names} chosen={chosen} onChoose={setChosen} toApprove={waiting} only={team === ALL_TEAMS ? undefined : inTeam} onChanged={reload} />
          ) : view === "table" ? (
            <LeaveTable {...shared} toApprove={waiting} onChanged={reload} />
          ) : (
            <LeaveCalendar team {...shared} />
          )}
          <div className="leave-side">
            <Members month={month} people={people} feed={feed} failed={!!error} chosen={chosen} onChoose={setChosen} single={view === "history"} />
          </div>
        </div>
      )}
    </>
  );
}

interface MembersProps {
  month: string;
  people?: CalendarPerson[];
  feed?: LeaveCalendarProps["feed"];
  failed: boolean;
  chosen: string[];
  onChoose: (ids: string[]) => void;
  /** Choosing someone replaces who was chosen before. */
  single: boolean;
}

/** Everyone in the team. Choosing people highlights their leave, or opens the history of one. Choosing someone again takes them out. */
function Members({ month, people, feed, failed, chosen, onChoose, single }: MembersProps) {
  const toneOf = usePersonTone();
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const found = people?.filter((p) => p.employee_name.toLowerCase().includes(words));

  const toggle = (id: string) => {
    if (single) onChoose(chosen.length === 1 && chosen[0] === id ? [] : [id]);
    else onChoose(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  };
  /** What the person has in this month, in a few words. */
  const away = (id: string) => {
    if (!feed) return "";
    const inMonth = (from: string, to: string) => monthOf(from) <= month && monthOf(to) >= month;
    const parts = [
      ...feed.leaves
        .filter((l) => l.employee_id === id && inMonth(l.from_day, l.to_day))
        .map((l) => (l.working ? "home " : "") + leaveDates(l) + (l.status === "pending" ? " (pending)" : "")),
      ...feed.birthdays
        .filter((b) => b.on_leave && b.employee_id === id && inMonth(b.day, b.day))
        .map((b) => `${b.leave_type} leave ${leaveDates({ from_day: b.day, to_day: b.day })}`),
    ];
    return parts.length ? parts.join(", ") : `No leave in ${monthName(month).split(" ")[0]}`;
  };

  return (
    <Panel
      title="Team Members"
      action={
        chosen.length ? (
          <button type="button" className="pv-link text-[13px]" onClick={() => onChoose([])}>
            Show Everyone
          </button>
        ) : null
      }
    >
      {people && people.length > MANY ? (
        <div className="p-3">
          <SearchField label="Search team members" placeholder="Search a name" value={query} onChange={setQuery} />
        </div>
      ) : null}
      {found?.length ? (
        <ul className={cn("lm divide-y divide-foreground/[0.07]", THIN_SCROLLBAR)}>
          {found.map((p) => (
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
          {words ? "Nobody matches." : people ? "No one is in your team." : failed ? "Could not load your team." : "Loading…"}
        </p>
      )}
    </Panel>
  );
}
