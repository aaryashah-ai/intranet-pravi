"use client";

import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { PillGroup } from "@/shared/ui/pill-group";
import { SearchField } from "@/shared/ui/search-field";
import { DocumentPicker, sendDocuments } from "./leave-documents";
import { clashesOn, LeaveRange, type Range } from "./leave-range";
import { PARTS } from "./leave-row";
import { PeopleChecklist } from "@/features/recruitment/dialogs/people-checklist";
import { loadBalance, loadMine, previewDays, requestLeave, type DayPart } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { addDays, formatDay, formatNumber, plural, today } from "@/shared/lib/format";
import { nameOf, personOf } from "@/shared/lib/people";
import type { PersonId } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";

/** Sick leave is often entered afterwards. The backend takes a week back, within this year. */
const earliestStart = () => {
  const weekAgo = addDays(today(), -7);
  const newYear = `${today().slice(0, 4)}-01-01`;
  return weekAgo > newYear ? weekAgo : newYear;
};
/** Fewer names than this need no search box. */
const MANY_PEOPLE = 8;
const PART_OPTIONS = Object.entries(PARTS).map(([value, label]) => ({ value, label }));

export function LeaveDialog({ onSaved }: { onSaved: () => Promise<void> }) {
  const { data, me, checkNotifications, toast } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const [range, setRange] = useState<Range | null>(null);
  const [half, setHalf] = useState<DayPart>("full");
  const [files, setFiles] = useState<File[]>([]);
  const [reason, setReason] = useState("");
  const [cc, setCc] = useState<PersonId[]>([]);
  const [query, setQuery] = useState("");

  const managerId = personOf(me.id)?.managerId ?? null;
  const { value: mine } = useLoaded("mine", async () => {
    const [balance, leaves] = await Promise.all([loadBalance(), loadMine()]);
    return { left: Number(balance.remaining_after_pending), leaves };
  });
  const from = range?.from ?? "";
  const to = range?.to ?? from;
  // half a day only goes with a single day
  const part = from === to ? half : "full";
  const { value: preview } = useLoaded(`${from}-${to}-${part}`, async () => (from ? previewDays(from, to, part) : null));
  const days = preview ? Number(preview.working_days) : 0;
  const clash = !!from && !!mine && clashesOn(mine.leaves, from, to, part).length > 0;
  const tooMany = !!mine && days > mine.left;
  const holidays = preview?.excluded_days.filter((d) => d.reason === "holiday").map((d) => `${d.name} (${formatDay(d.day)})`) ?? [];

  const people = data.people.filter((p) => p.id !== me.id && p.id !== managerId);
  const shown = people.filter((p) => cc.includes(p.id) || p.name.toLowerCase().includes(query.trim().toLowerCase()));

  const save = () => {
    if (!from) return setError("Pick the days in the calendar.");
    if (preview && !days) return setError("You are already off on those days.");
    if (!reason.trim()) return setError("Add a reason.");
    void submit(async () => {
      const leave = await requestLeave({ from_day: from, to_day: to, day_part: part, reason: reason.trim(), cc_employee_ids: cc });
      const failed = await sendDocuments(leave.id, files);
      await onSaved();
      void checkNotifications();
      if (failed.length) toast(`Request sent, but not ${failed.join(", ")}. Add it again under My requests.`, { durationMs: 9000 });
      else toast(managerId ? `Leave request sent to ${nameOf(managerId)}` : "Leave request sent");
    });
  };

  const left = mine ? `${plural(mine.left, "day")} left. ` : "";
  return (
    <Dialog title="Apply for leave" note={`${left}${managerId ? `${nameOf(managerId)} approves it.` : ""}`}>
      <DialogForm submitLabel="Send for approval" error={error} busy={busy} disabled={clash || tooMany} onSubmit={save}>
        <LeaveRange value={range} onChange={setRange} min={earliestStart()} leaves={mine?.leaves ?? []} part={part} />
        {from && from === to ? (
          <div>
            <PillGroup label="How much of the day" value={half} options={PART_OPTIONS} onChange={(value) => setHalf(value as DayPart)} />
          </div>
        ) : null}
        <p aria-live="polite" className={cn("min-h-5 text-[13px]", tooMany ? "text-(--st-danger)" : "text-foreground/55")}>
          {preview
            ? `${days === 0.5 ? "Half a working day" : `${formatNumber(days)} working ${days === 1 ? "day" : "days"}`}${holidays.length ? `, without ${holidays.join(" and ")}` : ""}${
                tooMany ? `. You have only ${plural(mine.left, "day")} left.` : ""
              }`
            : ""}
        </p>
        <TextField label="Reason (only your manager and HR see it)" value={reason} onChange={setReason} />
        <DocumentPicker files={files} onChange={setFiles} onProblem={setError} />
        {people.length ? (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium">Also tell (optional)</legend>
            {people.length > MANY_PEOPLE ? (
              <div className="mb-2">
                <SearchField value={query} onChange={setQuery} label="Search people" placeholder="Search by name" />
              </div>
            ) : null}
            <PeopleChecklist people={shown.map((p) => p.id)} selected={cc} onChange={setCc} />
          </fieldset>
        ) : null}
      </DialogForm>
    </Dialog>
  );
}
