"use client";

import { useState } from "react";
import { Checkbox } from "@/shared/ui/controls";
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
import type { Candidate, Round } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { PersonField } from "./person-field";
import { chosen, NOBODY, TWO_COLUMNS } from "./shared";

const isAhead = (time: number) => time > Date.now();

/** Books the candidate's next interview round, or changes who takes the booked one and when. */
export function ScheduleDialog({ candidate, moving }: { candidate: Candidate; moving?: Round }) {
  const { data, me, reloadCandidate } = useApp();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const number = moving?.number ?? candidate.round ?? 1;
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
  const [noFeedback, setNoFeedback] = useState(moving ? !moving.feedbackNeeded : false);
  const [reason, setReason] = useState("");

  const panel = [firstId, chosen(secondId)].filter((id): id is string => !!id && id !== NOBODY);
  const newPanel = !!moving && panel.join() !== moving.interviewerIds.join();
  const provider = moving?.provider ?? data.interviewers.find((p) => p.id === firstId)?.provider;

  // only people who manage leave can see who is away
  const { value: away } = useLoaded(can(me, "leave_requests.read") ? date : "", async () =>
    can(me, "leave_requests.read") && date ? (await loadCalendar(date, date)).leaves : [],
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
    const id = requestId([panel, slot, noFeedback, reason.trim()]);
    void submit(
      async () => {
        await (moving
          ? moveInterview(id, moving, panel, slot, !noFeedback, reason.trim())
          : scheduleInterview(id, candidate.id, number, panel, slot, !noFeedback));
        await reloadCandidate(candidate.id);
      },
      moving
        ? `${newPanel ? `${namesOf(panel)} will interview,` : "Interview moved to"} ${formatMoment(starts_at)}`
        : `Interview scheduled with ${namesOf(panel)}`,
    );
  };

  return (
    <Dialog title={moving ? `Edit Round ${number} Interview` : `Schedule Round ${number}`} note={candidate.name} notePerson>
      <DialogForm submitLabel={moving ? "Save Changes" : "Schedule Interview"} error={error} busy={busy} onSubmit={save}>
        <div className={TWO_COLUMNS}>
          <PersonField
            label="Interviewer"
            required
            value={firstId}
            people={interviewers.filter((id) => id !== secondId)}
            onChange={setFirstId}
          />
          <PersonField
            label="Second Interviewer"
            value={secondId}
            nobody="None"
            people={interviewers.filter((id) => id !== firstId)}
            onChange={setSecondId}
          />
        </div>
        <div className={TWO_COLUMNS}>
          <TextField label="Date" required type="date" min={today()} value={date} onChange={setDate} />
          <TextField label="Time (IST)" required type="time" value={time} onChange={setTime} />
          <SelectField label="Duration" required value={minutes} options={DURATIONS} onChange={setMinutes} />
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-[12px] border px-3.5 py-2.5 text-[14px]">
          <span className="mt-px">
            <Checkbox label="No Feedback Required" checked={noFeedback} onChange={setNoFeedback} />
          </span>
          <span>
            No Feedback Required
            <span className="block text-[12.5px] text-foreground/55">
              {namesOf(panel) || "The interviewer"} will not be asked for feedback on round {number}. HR decides without it.
            </span>
          </span>
        </label>
        {onLeave.length ? (
          <p role="status" className="text-[13px] text-(--st-danger)">
            {onLeave.map(nameOf).join(" and ")} {onLeave.length === 1 ? "is" : "are"} on approved leave that day.
          </p>
        ) : null}
        {provider ? (
          <p className="text-[13px] text-foreground/55">
            {provider === "in_person" ? "In person" : `On ${MEETING_NAMES[provider]}`}
            {moving ? "" : `, as ${nameOf(panel[0] ?? "")} prefers`}. The
            candidate, the interviewers and HR get an email, and it is put in their calendars.
          </p>
        ) : null}
        {moving ? <TextAreaField label="Reason for Change" required rows={2} value={reason} onChange={setReason} /> : null}
      </DialogForm>
    </Dialog>
  );
}
