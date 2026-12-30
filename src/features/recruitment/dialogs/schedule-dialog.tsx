"use client";

import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextAreaField, TextField } from "@/shared/ui/field";
import { SelectField } from "@/shared/ui/select";
import { DURATIONS } from "@/shared/config/options";
import { can } from "@/shared/lib/access";
import { loadCalendar } from "@/shared/api/leave";
import { MEETING_NAMES, moveInterview, scheduleInterview } from "@/shared/api/recruitment";
import { dayOf, formatMoment, indiaTime, nextWorkingDay, timeOf, today } from "@/shared/lib/format";
import { nameOf, namesOf } from "@/shared/lib/people";
import { isOver } from "@/shared/lib/selectors";
import { roundProgress } from "@/shared/lib/stages";
import type { Candidate, Round } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { chosen, NOBODY, orNobody, personOptions, TWO_COLUMNS } from "./shared";

const isAhead = (time: number) => time > Date.now();

/** Books the candidate's next interview round, or changes who takes the booked one and when. */
export function ScheduleDialog({ candidate, moving }: { candidate: Candidate; moving?: Round }) {
  const { data, me, reloadCandidate } = useApp();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const number = moving?.number ?? roundProgress(data, candidate).next ?? 1;
  // whoever has the interview now stays in the list, even if they no longer interview
  const interviewers = [...new Set([...(moving?.interviewerIds ?? []), ...data.interviewers.map((p) => p.id)])];
  const hiringManager = data.jobs.find((j) => j.id === candidate.jobId)?.managerId;
  const booked = moving && !isOver(moving) ? moving : undefined;

  const [firstId, setFirstId] = useState(
    moving?.interviewerIds[0] ??
      (hiringManager && interviewers.includes(hiringManager) ? hiringManager : (interviewers[0] ?? "")),
  );
  const [secondId, setSecondId] = useState(moving?.interviewerIds[1] ?? NOBODY);
  const [date, setDate] = useState(() => (booked ? dayOf(booked.startsAt) : nextWorkingDay(today())));
  const [time, setTime] = useState(booked ? timeOf(booked.startsAt) : "11:00");
  const [minutes, setMinutes] = useState(() => {
    const length = moving && (new Date(moving.endsAt).getTime() - new Date(moving.startsAt).getTime()) / 60_000;
    return DURATIONS.some((d) => d.value === String(length)) ? String(length) : "60";
  });
  const [reason, setReason] = useState("");

  const panel = [firstId, chosen(secondId)].filter((id): id is string => !!id && id !== NOBODY);
  const newPanel = !!moving && panel.join() !== moving.interviewerIds.join();
  const provider = moving?.provider ?? data.interviewers.find((p) => p.id === firstId)?.provider;

  // only people who manage leave can see who is away
  const { value: away } = useLoaded(can(me, "leave.requests") ? date : "", async () =>
    can(me, "leave.requests") && date ? (await loadCalendar(date, date)).leaves : [],
  );
  const onLeave = panel.filter((id) => away?.some((l) => l.employee_id === id && l.status === "approved"));

  const save = () => {
    if (!panel.length) return setError("Choose an interviewer. Give someone the power to interview under IAM Permissions.");
    if (!date || !time) return setError("Choose a date and time.");
    const starts_at = indiaTime(date, time);
    const start = new Date(starts_at).getTime();
    if (!isAhead(start)) return setError("Choose a time that is still to come.");
    if (moving && !reason.trim()) return setError("Say why it changes.");
    const slot = { starts_at, ends_at: new Date(start + Number(minutes) * 60_000).toISOString() };
    const id = requestId([panel, slot, reason.trim()]);
    void submit(
      async () => {
        await (moving
          ? moveInterview(id, moving, panel, slot, reason.trim())
          : scheduleInterview(id, candidate.id, number, panel, slot));
        await reloadCandidate(candidate.id);
      },
      moving
        ? `${newPanel ? `${namesOf(panel)} will interview,` : "Interview moved to"} ${formatMoment(starts_at)}`
        : `Interview scheduled with ${namesOf(panel)}`,
    );
  };

  return (
    <Dialog title={moving ? `Change round ${number}` : `Schedule round ${number}`} note={candidate.name} notePerson>
      <DialogForm submitLabel={moving ? "Save changes" : "Schedule interview"} error={error} busy={busy} onSubmit={save}>
        <div className={TWO_COLUMNS}>
          <SelectField
            label="Interviewer"
            value={firstId}
            options={personOptions(interviewers.filter((id) => id !== secondId))}
            onChange={setFirstId}
          />
          <SelectField
            label="Second interviewer (optional)"
            value={secondId}
            options={[orNobody("Nobody"), ...personOptions(interviewers.filter((id) => id !== firstId))]}
            onChange={setSecondId}
          />
        </div>
        <div className={TWO_COLUMNS}>
          <TextField label="Date" type="date" min={today()} value={date} onChange={setDate} />
          <TextField label="Time (IST)" type="time" value={time} onChange={setTime} />
          <SelectField label="Length" value={minutes} options={DURATIONS} onChange={setMinutes} />
        </div>
        {onLeave.length ? (
          <p role="status" className="text-[13px] text-(--st-danger)">
            {onLeave.map(nameOf).join(" and ")} {onLeave.length === 1 ? "is" : "are"} on approved leave that day.
          </p>
        ) : null}
        {provider ? (
          <p className="text-[13px] text-foreground/55">
            {provider === "in_person" ? "In person" : `On ${MEETING_NAMES[provider]}`}
            {moving ? "" : `, as ${nameOf(panel[0] ?? "")} prefers`}. The
            candidate and the interviewers get a calendar invitation.
          </p>
        ) : null}
        {moving ? <TextAreaField label="Why does it change?" rows={2} value={reason} onChange={setReason} /> : null}
      </DialogForm>
    </Dialog>
  );
}
