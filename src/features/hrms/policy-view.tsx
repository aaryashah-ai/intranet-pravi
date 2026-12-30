"use client";

import { useState } from "react";
import { loadPolicy, savePolicy, type LeaveEvery, type LeavePolicy } from "@/shared/api/leave";
import { can, isSuperAdmin } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { addDays, formatDay, formatNumber } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { errorText, useApp } from "@/shared/store/app-store";
import { inputClass } from "@/shared/ui/field";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { LoadState } from "@/shared/ui/load-state";
import { Select } from "@/shared/ui/select";

/** How often leave can be given: the word for it, how many times a year, and the most days each time. */
const SCHEDULES: Record<LeaveEvery, { label: string; first: string; times: number; most: number }> = {
  month: { label: "Monthly", first: "1st of each month", times: 12, most: 10 },
  quarter: { label: "Quarterly", first: "1st day of each quarter", times: 4, most: 30 },
  half_year: { label: "Half-yearly", first: "1 January and 1 July", times: 2, most: 60 },
  year: { label: "Yearly", first: "1 January", times: 1, most: 120 },
};
const SCHEDULE_OPTIONS = Object.entries(SCHEDULES).map(([value, { label }]) => ({ value, label }));

/** Birthday and wedding anniversary: always one day, on the date itself. */
const FIXED = ["Birthday", "Wedding anniversary"];

type NumberKey = "leave_days" | "leave_carry_limit" | "escalate_after_days";

export function PolicyView() {
  const { me } = useApp();
  const { value: policy, error, reload } = useLoaded("policy", loadPolicy);
  if (!policy) return <LoadState error={error} onRetry={reload} />;
  return <PolicyTable policy={policy} onSaved={reload} canEdit={can(me, "leave.manage") || isSuperAdmin(me)} />;
}

/** The leave types, one row each. HR and super admins change the numbers right in the table. */
function PolicyTable({ policy, onSaved, canEdit }: { policy: LeavePolicy; onSaved: () => Promise<void>; canEdit: boolean }) {
  const { toast } = useApp();
  const [draft, setDraft] = useState(policy);
  const { state, save } = useDraft(policy, draft, async (next) => {
    try {
      // the answer says when a new schedule starts
      setDraft(await savePolicy(next));
      await onSaved();
    } catch (problem) {
      toast(errorText(problem), { durationMs: 7000 });
      throw problem;
    }
  });
  const schedule = SCHEDULES[draft.leave_every];

  const problems: Record<NumberKey, string> = {
    leave_days:
      draft.leave_days >= 0 && draft.leave_days <= schedule.most && Number.isInteger(draft.leave_days * 2)
        ? ""
        : `Leave days: from 0 to ${schedule.most}, in whole or half days.`,
    leave_carry_limit: isWhole(draft.leave_carry_limit, 0, 120) ? "" : "Carry over: a whole number from 0 to 120.",
    escalate_after_days: isWhole(draft.escalate_after_days, 1, 30) ? "" : "Days to answer: a whole number from 1 to 30.",
  };
  const wrong = Object.values(problems).filter(Boolean);

  const number = (key: NumberKey, label: string, step = 1) =>
    canEdit ? (
      <input
        type="number"
        aria-label={label}
        min={0}
        step={step}
        value={Number.isNaN(draft[key]) ? "" : draft[key]}
        aria-invalid={problems[key] ? true : undefined}
        className={cn(inputClass(!!problems[key]), "w-20 tabular-nums")}
        onChange={(event) => {
          const { value } = event.target;
          setDraft((d) => ({ ...d, [key]: value === "" ? NaN : Number(value) }));
        }}
      />
    ) : (
      formatNumber(draft[key])
    );

  const now = policy.leave_now;
  const isNewSchedule = draft.leave_every !== policy.leave_every;

  return (
    <div className="max-w-[980px]">
      <section className="lc" aria-label="Leave types">
        <div className="lt lp">
          <table>
            <thead>
              <tr>
                <th scope="col">Leave type</th>
                <th scope="col">Number of days</th>
                <th scope="col">Given</th>
                <th scope="col">Added on</th>
                <th scope="col">Days a year</th>
                <th scope="col">Most carried over</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Leave</th>
                <td>{number("leave_days", "Number of leave days", 0.5)}</td>
                <td>
                  {canEdit ? (
                    <div className="w-[150px]">
                      <Select
                        label="How often leave is given"
                        value={draft.leave_every}
                        options={SCHEDULE_OPTIONS}
                        onChange={(value) => setDraft((d) => ({ ...d, leave_every: value as LeaveEvery }))}
                      />
                    </div>
                  ) : (
                    schedule.label
                  )}
                </td>
                <td>{schedule.first}</td>
                <td>{problems.leave_days ? "–" : formatNumber(draft.leave_days * schedule.times)}</td>
                <td>{number("leave_carry_limit", "Most days carried over")}</td>
              </tr>
              {FIXED.map((name) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>1</td>
                  <td>Yearly</td>
                  <td>The date itself</td>
                  <td>1</td>
                  <td>0</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="mt-3 flex flex-col gap-1 text-[13px] text-foreground/60" aria-live="polite">
        {wrong.map((problem) => (
          <p key={problem} className="pv-err">
            {problem}
          </p>
        ))}
        {isNewSchedule ? (
          <p>The new schedule starts when the days already given run out, so nobody gets them twice. You will see the date after saving.</p>
        ) : now ? (
          <p className="font-medium text-foreground">
            {SCHEDULES[policy.leave_every].label} starts on {formatDay(addDays(now.until, 1))}. Until then: {formatNumber(now.days)} days,{" "}
            {SCHEDULES[now.every].label.toLowerCase()}.
          </p>
        ) : null}
        <p>Birthday and wedding anniversary are fixed. On a weekend or holiday there is no day off that year.</p>
      </div>

      <section className="lc mt-8" aria-label="Approval">
        <div className="lt lp">
          <table>
            <thead>
              <tr>
                <th scope="col">Approval</th>
                <th scope="col">Working days</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Time to answer before a request moves to HR</th>
                <td>{number("escalate_after_days", "Working days before a request moves to HR")}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      {canEdit ? (
        <SaveBar state={state} invalid={wrong.length} noun="number" onSave={save} onDiscard={() => setDraft(policy)} />
      ) : (
        <p className="mt-3 text-[13px] text-foreground/60">HR and super admins change these.</p>
      )}
    </div>
  );
}

const isWhole = (value: number, least: number, most: number) => Number.isInteger(value) && value >= least && value <= most;
