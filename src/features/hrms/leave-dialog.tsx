"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { SelectField } from "@/shared/ui/select";
import { PillGroup } from "@/shared/ui/pill-group";
import { DocumentPicker } from "./leave-documents";
import { clashesOn, LeaveRange, type Halves, type Range } from "./leave-range";
import { PARTS } from "./leave-row";
import { PeopleChecklist } from "@/features/recruitment/dialogs/people-checklist";
import { loadApprover, loadBalance, loadMine, ORDINARY, previewDays, requestLeave, type DayPart } from "@/shared/api/leave";
import { addDays, formatDay, formatNumber, plural, today, withInitials } from "@/shared/lib/format";
import { isWeekend, shortDay } from "@/shared/lib/month";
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
const optionsFor = (...parts: DayPart[]) => parts.map((value) => ({ value, label: PARTS[value] }));

export function LeaveDialog({ onSaved }: { onSaved: () => Promise<void> }) {
  const { data, me, checkNotifications } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const [range, setRange] = useState<Range | null>(null);
  const [half, setHalf] = useState<DayPart>("full");
  // the days themselves, so that picking other days starts with whole ones
  const [startsMidday, setStartsMidday] = useState<string | null>(null);
  const [endsMidday, setEndsMidday] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [reason, setReason] = useState("");
  const [cc, setCc] = useState<PersonId[]>([]);
  const [picked, setPicked] = useState("");

  const { value: approver, error: noApprover } = useLoaded("approver", loadApprover);
  const { value: mine } = useLoaded("mine", async () => {
    const [balance, leaves] = await Promise.all([loadBalance(), loadMine()]);
    return { balance, leaves };
  });
  // a super admin's leave counts at once, and nobody is told
  const atOnce = !!approver && !approver.employee_id;
  const types = [
    ...(mine?.balance.leave_is_active ? [{ value: ORDINARY, label: "Leave" }] : []),
    ...(mine?.balance.types.map((t) => ({ value: t.leave_type_id, label: t.name })) ?? []),
  ];
  const type = picked || (types[0]?.value ?? "");
  const noTypes = mine && !types.length ? "There are no leave types to ask for at the moment." : "";
  const chosen = mine?.balance.types.find((t) => t.leave_type_id === type);
  // a balance can be below zero after a correction
  const left = mine && Math.max(0, Number((chosen ?? mine.balance).remaining_after_pending));
  const from = range?.from ?? "";
  const to = range?.to ?? from;
  const single = from === to;
  const halves: Halves = {
    part: single ? half : "full",
    starts_midday: !single && startsMidday === from,
    ends_midday: !single && endsMidday === to,
  };
  const { part, ...middays } = halves;
  const asked = { from_day: from, to_day: to, day_part: part, ...middays, leave_type_id: chosen?.leave_type_id ?? null };
  const { value: preview } = useLoaded(JSON.stringify([asked, type]), async () => (from && type ? previewDays(asked) : null));
  const days = preview ? Number(preview.working_days) : 0;
  const clash = !!from && !!mine && clashesOn(mine.leaves, from, to, halves).length > 0;
  const unpaid = preview ? Number(preview.unpaid_days) : 0;
  const holidays = preview?.excluded_days.filter((d) => d.reason === "holiday").map((d) => `${d.name} (${formatDay(d.day)})`) ?? [];

  const dayOff = (day: string) => isWeekend(day) || !!preview?.excluded_days.some((d) => d.day === day);

  const people = atOnce ? [] : data.people.filter((p) => p.id !== me.id && p.id !== approver?.employee_id);

  const save = () => {
    if (!from) return setError("Pick the days in the calendar.");
    if (!preview) return setError("The days are still being counted. Try again in a moment.");
    if (!days) return setError("You are already off on those days.");
    if (!reason.trim()) return setError("Add a reason.");
    void submit(async () => {
      await requestLeave(
        {
          ...asked,
          reason: reason.trim(),
          cc_employee_ids: cc,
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
    <Dialog title={atOnce ? "Add Leave" : "Apply for Leave"} note={noTypes || `${left === undefined ? "" : `${plural(left, "day")} left. `}${decides}`}>
      <DialogForm
        submitLabel={unpaid ? `${atOnce ? "Add" : "Send"} with ${plural(unpaid, "unpaid day")}` : atOnce ? "Add Leave" : "Send for Approval"}
        error={error || noApprover}
        busy={busy}
        disabled={clash || !!noTypes || !!noApprover}
        onSubmit={save}
      >
        {types.length > 1 || (types.length && chosen) ? <SelectField label="Leave type" required value={type} options={types} onChange={setPicked} /> : null}
        <LeaveRange value={range} onChange={setRange} min={earliestStart()} leaves={mine?.leaves ?? []} halves={halves} />
        {from && single ? (
          <div className="lc-part">
            <p className="mb-2 text-[13px] font-medium">How much of the day</p>
            <PillGroup label="How much of the day" value={half} options={optionsFor("full", "first_half", "second_half")} onChange={(value) => setHalf(value as DayPart)} />
          </div>
        ) : from ? (
          <div className="lc-part lc-ends">
            <EndDay
              title="First Day"
              day={from}
              half="second_half"
              chosen={middays.starts_midday}
              off={dayOff(from)}
              onChange={(yes) => setStartsMidday(yes ? from : null)}
            />
            <EndDay
              title="Last Day"
              day={to}
              half="first_half"
              chosen={middays.ends_midday}
              off={dayOff(to)}
              onChange={(yes) => setEndsMidday(yes ? to : null)}
            />
          </div>
        ) : null}
        <div>
          <p aria-live="polite" className="min-h-5 text-[13px] text-foreground/55">
            {preview
              ? `${days === 0.5 ? "Half a working day" : `${formatNumber(days)} working ${days === 1 ? "day" : "days"}`}${holidays.length ? `, without ${holidays.join(" and ")}` : ""}`
              : ""}
          </p>
          <div role="status">
            {unpaid ? (
              <p className="lc-warn unpaid mt-2">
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
        </div>
        <TextField label="Reason" required value={reason} onChange={setReason} />
        <DocumentPicker files={files} onChange={setFiles} onProblem={setError} atOnce={atOnce} />
        {approver?.name ? (
          <div>
            <p className="mb-2 text-[13px] font-medium">Goes to</p>
            <div className="flex min-h-[52px] items-center justify-between gap-3 rounded-[12px] border px-3.5 py-1.5 text-[14px]">
              <span {...withInitials(approver.name)} className="font-medium">
                {approver.name}
              </span>
              <span className="text-[13px] text-foreground/55">{approver.with_hr ? "Approves it for HR" : "Approves it"}</span>
            </div>
          </div>
        ) : null}
        {people.length ? (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium">Also Tell</legend>
            <PeopleChecklist people={people.map((p) => p.id)} selected={cc} onChange={setCc} />
          </fieldset>
        ) : null}
      </DialogForm>
    </Dialog>
  );
}

interface EndDayProps {
  title: string;
  day: string;
  /** The half that is leave when it is not the whole day. */
  half: DayPart;
  chosen: boolean;
  /** A weekend or holiday, which nobody can take half of. */
  off: boolean;
  onChange: (half: boolean) => void;
}

/** How much of the first or the last day of longer leave. The days between them are always whole. */
function EndDay({ title, day, half, chosen, off, onChange }: EndDayProps) {
  return (
    <div>
      <p className="mb-2 text-[13px] font-medium">
        {title} <span className="font-normal text-foreground/55">{shortDay(day)}</span>
      </p>
      {off ? (
        <p className="text-[13px] text-foreground/55">Already a day off</p>
      ) : (
        <PillGroup
          label={`How much of the ${title.toLowerCase()}`}
          value={chosen ? half : "full"}
          options={optionsFor("full", half)}
          onChange={(value) => onChange(value === half)}
        />
      )}
    </div>
  );
}
