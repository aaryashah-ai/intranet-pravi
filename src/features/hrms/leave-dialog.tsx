"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { SelectField } from "@/shared/ui/select";
import { PillGroup } from "@/shared/ui/pill-group";
import { SearchField } from "@/shared/ui/search-field";
import { DocumentPicker } from "./leave-documents";
import { clashesOn, LeaveRange, type Range } from "./leave-range";
import { PARTS } from "./leave-row";
import { PeopleChecklist } from "@/features/recruitment/dialogs/people-checklist";
import { loadApprover, loadBalance, loadMine, previewDays, requestLeave, type DayPart } from "@/shared/api/leave";
import { addDays, formatDay, formatNumber, plural, today } from "@/shared/lib/format";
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
/** Stands for ordinary leave in the list of types. */
const ORDINARY = "leave";
const PART_OPTIONS = Object.entries(PARTS).map(([value, label]) => ({ value, label }));

export function LeaveDialog({ onSaved }: { onSaved: () => Promise<void> }) {
  const { data, me, checkNotifications } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const [range, setRange] = useState<Range | null>(null);
  const [half, setHalf] = useState<DayPart>("full");
  const [files, setFiles] = useState<File[]>([]);
  const [reason, setReason] = useState("");
  const [cc, setCc] = useState<PersonId[]>([]);
  const [query, setQuery] = useState("");
  const [type, setType] = useState(ORDINARY);

  const { value: approver, error: noApprover } = useLoaded("approver", loadApprover);
  const { value: mine } = useLoaded("mine", async () => {
    const [balance, leaves] = await Promise.all([loadBalance(), loadMine()]);
    return { balance, leaves };
  });
  // a super admin's leave counts at once, and nobody is told
  const atOnce = !!approver && !approver.employee_id;
  const types = mine?.balance.types ?? [];
  const chosen = types.find((t) => t.leave_type_id === type);
  // a balance can be below zero after a correction
  const left = mine && Math.max(0, Number((chosen ?? mine.balance).remaining_after_pending));
  const from = range?.from ?? "";
  const to = range?.to ?? from;
  // half a day only goes with a single day
  const part = from === to ? half : "full";
  const { value: preview } = useLoaded(`${from}-${to}-${part}-${type}`, async () =>
    from ? previewDays(from, to, part, chosen?.leave_type_id ?? null) : null,
  );
  const days = preview ? Number(preview.working_days) : 0;
  const clash = !!from && !!mine && clashesOn(mine.leaves, from, to, part).length > 0;
  const unpaid = preview ? Number(preview.unpaid_days) : 0;
  const holidays = preview?.excluded_days.filter((d) => d.reason === "holiday").map((d) => `${d.name} (${formatDay(d.day)})`) ?? [];

  const people = atOnce ? [] : data.people.filter((p) => p.id !== me.id && p.id !== approver?.employee_id);
  const shown = people.filter((p) => cc.includes(p.id) || p.name.toLowerCase().includes(query.trim().toLowerCase()));

  const save = () => {
    if (!from) return setError("Pick the days in the calendar.");
    if (!preview) return setError("The days are still being counted. Try again in a moment.");
    if (!days) return setError("You are already off on those days.");
    if (!reason.trim()) return setError("Add a reason.");
    void submit(async () => {
      await requestLeave(
        {
          from_day: from,
          to_day: to,
          day_part: part,
          reason: reason.trim(),
          cc_employee_ids: cc,
          leave_type_id: chosen?.leave_type_id ?? null,
          accept_unpaid: preview.unpaid_days,
        },
        files,
      );
      await onSaved();
      void checkNotifications();
    }, atOnce ? "Leave added" : approver && !approver.with_hr ? `Leave request sent to ${approver.name}` : "Leave request sent");
  };

  const decides = atOnce ? "It needs no approval." : approver ? `${approver.name}${approver.with_hr ? " (HR)" : ""} approves it.` : "";
  return (
    <Dialog title={atOnce ? "Add leave" : "Apply for leave"} note={`${left === undefined ? "" : `${plural(left, "day")} left. `}${decides}`}>
      <DialogForm
        submitLabel={unpaid ? `${atOnce ? "Add" : "Send"} with ${plural(unpaid, "unpaid day")}` : atOnce ? "Add leave" : "Send for approval"}
        error={error || noApprover}
        busy={busy}
        disabled={clash || !!noApprover}
        onSubmit={save}
      >
        {types.length ? (
          <SelectField
            label="Leave type"
            value={type}
            options={[{ value: ORDINARY, label: "Leave" }, ...types.map((t) => ({ value: t.leave_type_id, label: t.name }))]}
            onChange={setType}
          />
        ) : null}
        <LeaveRange value={range} onChange={setRange} min={earliestStart()} leaves={mine?.leaves ?? []} part={part} />
        {from && from === to ? (
          <div>
            <PillGroup label="How much of the day" value={half} options={PART_OPTIONS} onChange={(value) => setHalf(value as DayPart)} />
          </div>
        ) : null}
        <p aria-live="polite" className="min-h-5 text-[13px] text-foreground/55">
          {preview
            ? `${days === 0.5 ? "Half a working day" : `${formatNumber(days)} working ${days === 1 ? "day" : "days"}`}${holidays.length ? `, without ${holidays.join(" and ")}` : ""}`
            : ""}
        </p>
        <div role="status">
          {unpaid ? (
            <p className="lc-warn unpaid">
              <TriangleAlert className="size-4" aria-hidden="true" />
              <span>
                {left ? `You have ${plural(left, "day")} left, so ` : "You have no days left, so "}
                <b>
                  {unpaid === days ? (days === 1 ? "this day" : "all of it") : `${formatNumber(unpaid)} of these ${formatNumber(days)} days`} will
                  be counted as unpaid leave
                </b>
                .
              </span>
            </p>
          ) : null}
        </div>
        <TextField label={atOnce ? "Reason (only HR sees it)" : "Reason (only your manager and HR see it)"} value={reason} onChange={setReason} />
        <DocumentPicker files={files} onChange={setFiles} onProblem={setError} atOnce={atOnce} />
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
