"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  addType,
  loadPolicy,
  loadTypes,
  removeType,
  savePolicy,
  saveType,
  type LeaveEvery,
  type LeaveNumbers,
  type LeavePolicy,
  type LeaveType,
} from "@/shared/api/leave";
import { can, isSuperAdmin } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { addDays, formatDay, formatNumber } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { errorText, useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { inputClass, TextField } from "@/shared/ui/field";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { LoadState } from "@/shared/ui/load-state";
import { PillGroup } from "@/shared/ui/pill-group";
import { Select, SelectField } from "@/shared/ui/select";

/** How often leave can be given: the word for it, the months it is given in, and the most days each time. */
const SCHEDULES: Record<LeaveEvery, { label: string; one: string; months: string; times: number; most: number }> = {
  month: { label: "Monthly", one: "month", months: "of each month", times: 12, most: 10 },
  quarter: { label: "Quarterly", one: "quarter", months: "of Jan, Apr, Jul and Oct", times: 4, most: 30 },
  half_year: { label: "Half-yearly", one: "half year", months: "of Jan and Jul", times: 2, most: 60 },
  year: { label: "Yearly", one: "year", months: "of January", times: 1, most: 120 },
};
const SCHEDULE_OPTIONS = Object.entries(SCHEDULES).map(([value, { label }]) => ({ value, label }));
/** Every month has these days. */
const DAY_OPTIONS = Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: ordinal(i + 1) }));

/** Birthday and wedding anniversary: always one day, on the date itself. */
const FIXED = ["Birthday", "Wedding anniversary"];

interface Policy {
  policy: LeavePolicy;
  types: LeaveType[];
}

export function PolicyView() {
  const { me } = useApp();
  const { value, error, reload } = useLoaded("policy", async (): Promise<Policy> => {
    const [policy, types] = await Promise.all([loadPolicy(), loadTypes()]);
    return { policy, types };
  });
  if (!value) return <LoadState error={error} onRetry={reload} />;
  return (
    <PolicyTable
      saved={value}
      onSaved={reload}
      canEdit={can(me, "leave.manage") || isSuperAdmin(me)}
      canAdd={can(me, "leave.types") || isSuperAdmin(me)}
    />
  );
}

/** What is wrong with the numbers of a leave type. */
const problemsOf = ({ leave_days, leave_every, leave_carry_limit }: LeaveNumbers) => {
  const { most } = SCHEDULES[leave_every];
  return {
    days: leave_days >= 0 && leave_days <= most && Number.isInteger(leave_days * 2) ? "" : `Number of days: from 0 to ${most}, in whole or half days.`,
    carry: isWhole(leave_carry_limit, 0, 120) ? "" : "Most carried over: a whole number from 0 to 120.",
  };
};

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface PolicyTableProps {
  saved: Policy;
  onSaved: () => Promise<void>;
  canEdit: boolean;
  canAdd: boolean;
}

/** The leave types, one row each. HR and super admins change the numbers right in the table. */
function PolicyTable({ saved, onSaved, canEdit, canAdd }: PolicyTableProps) {
  const { toast, openDialog, run } = useApp();
  const [draft, setDraft] = useState(saved);
  const { state, save } = useDraft(saved, draft, async (next) => {
    try {
      // the answers say when a new schedule starts
      if (!isSame(next.policy, saved.policy)) {
        const policy = await savePolicy(next.policy);
        setDraft((d) => ({ ...d, policy }));
      }
      for (const type of next.types) {
        const old = saved.types.find((t) => t.id === type.id);
        if (isSame(type, old)) continue;
        const answer = await saveType(type, type.name !== old?.name);
        setDraft((d) => ({ ...d, types: d.types.map((t) => (t.id === type.id ? answer : t)) }));
      }
      await onSaved();
    } catch (problem) {
      toast(errorText(problem), { durationMs: 7000 });
      await onSaved();
      throw problem;
    }
  });

  const setPolicy = (changes: Partial<LeavePolicy>) => setDraft((d) => ({ ...d, policy: { ...d.policy, ...changes } }));
  const setType = (id: string, changes: Partial<LeaveType>) =>
    setDraft((d) => ({ ...d, types: d.types.map((t) => (t.id === id ? { ...t, ...changes } : t)) }));

  const rows = [
    { id: "", name: "Leave", now: draft.policy, old: saved.policy, set: setPolicy },
    ...draft.types.map((type) => ({
      id: type.id,
      name: type.name,
      now: type,
      old: saved.types.find((t) => t.id === type.id) ?? type,
      set: (changes: Partial<LeaveType>) => setType(type.id, changes),
    })),
  ];
  const wrongDays = isWhole(draft.policy.escalate_after_days, 1, 30) ? "" : "Days to answer: a whole number from 1 to 30.";
  const wrong = [
    ...rows.flatMap(({ now, name }) => Object.values(problemsOf(now)).map((problem) => problem && `${name || "Leave type"}: ${problem}`)),
    ...draft.types.map((type) => (type.name.trim() ? "" : "A leave type needs a name.")),
    wrongDays,
  ].filter(Boolean);

  const add = () =>
    openDialog(
      <AddTypeDialog
        onAdded={async (type) => {
          setDraft((d) => ({ ...d, types: [...d.types, type].sort((a, b) => a.name.localeCompare(b.name)) }));
          await onSaved();
        }}
      />,
    );
  const remove = (type: LeaveType) =>
    openDialog(
      <ConfirmDialog
        title={`Remove ${type.name}?`}
        note="Nobody can ask for it any more, and the days left are gone from the balances. Leave that was already asked for stays."
        confirmLabel="Remove leave type"
        onConfirm={() =>
          void run(async () => {
            await removeType(type.id);
            setDraft((d) => ({ ...d, types: d.types.filter((t) => t.id !== type.id) }));
            await onSaved();
          }, "Leave type removed")
        }
      />,
    );

  return (
    <div>
      {canAdd ? (
        <div className="mb-4 flex justify-end">
          <Button variant="primary" onClick={add}>
            <Plus className="size-4" />
            Add leave type
          </Button>
        </div>
      ) : null}
      <section className="lc" aria-label="Leave types">
        <div className="lt lp">
          <table>
            <thead>
              <tr>
                <th scope="col">Leave type</th>
                <th scope="col">Number of days</th>
                <th scope="col">Given</th>
                <th scope="col">Added on</th>
                <th scope="col">Next credit</th>
                <th scope="col">Days a year</th>
                <th scope="col">Most carried over</th>
                {canAdd && draft.types.length ? (
                  <th scope="col">
                    <span className="sr-only">Remove</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, name, now, old, set }) => {
                const problems = problemsOf(now);
                const schedule = SCHEDULES[now.leave_every];
                const type = draft.types.find((t) => t.id === id);
                const oldName = saved.types.find((t) => t.id === id)?.name ?? name;
                const moved = now.leave_every !== old.leave_every || now.leave_credit_day !== old.leave_credit_day;
                return (
                  <tr key={id}>
                    <th scope="row">
                      {type && canAdd ? (
                        <input
                          aria-label={`Name of ${oldName}`}
                          maxLength={60}
                          value={name}
                          aria-invalid={name.trim() ? undefined : true}
                          className={cn(inputClass(!name.trim()), "w-[150px] font-semibold")}
                          onChange={(event) => setType(id, { name: event.target.value })}
                        />
                      ) : (
                        name
                      )}
                    </th>
                    <td>
                      <NumberBox
                        label={`${oldName}: number of days`}
                        step={0.5}
                        value={now.leave_days}
                        problem={problems.days}
                        canEdit={canEdit}
                        onChange={(leave_days) => set({ leave_days })}
                      />
                    </td>
                    <td>
                      {canEdit ? (
                        <div className="w-[136px]">
                          <Select
                            label={`${oldName}: how often it is given`}
                            value={now.leave_every}
                            options={SCHEDULE_OPTIONS}
                            onChange={(value) => set({ leave_every: value as LeaveEvery })}
                          />
                        </div>
                      ) : (
                        schedule.label
                      )}
                    </td>
                    <td>
                      {canEdit ? (
                        <div className="flex items-center gap-2">
                          <div className="w-[84px] shrink-0">
                            <Select
                              label={`${oldName}: day of the month it is added on`}
                              value={String(now.leave_credit_day)}
                              options={DAY_OPTIONS}
                              onChange={(value) => set({ leave_credit_day: Number(value) })}
                            />
                          </div>
                          <span className="w-[92px] text-[12.5px] leading-[1.35] whitespace-normal">{schedule.months}</span>
                        </div>
                      ) : (
                        `${ordinal(now.leave_credit_day)} ${schedule.months}`
                      )}
                    </td>
                    <td>{moved ? <span className="text-foreground/55">After saving</span> : formatDay(now.leave_next_credit)}</td>
                    <td>{problems.days ? "–" : formatNumber(now.leave_days * schedule.times)}</td>
                    <td>
                      <NumberBox
                        label={`${oldName}: most days carried over`}
                        value={now.leave_carry_limit}
                        problem={problems.carry}
                        canEdit={canEdit}
                        onChange={(leave_carry_limit) => set({ leave_carry_limit })}
                      />
                    </td>
                    {canAdd && draft.types.length ? (
                      <td>
                        {type ? (
                          <Button variant="ghost" className="px-2" aria-label={`Remove ${oldName}`} onClick={() => remove({ ...type, name: oldName })}>
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
              {FIXED.map((name) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>1</td>
                  <td>Yearly</td>
                  <td>The date itself</td>
                  <td>–</td>
                  <td>1</td>
                  <td>0</td>
                  {canAdd && draft.types.length ? <td /> : null}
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
        {rows.map(({ id, name, now, old }) =>
          now.leave_every !== old.leave_every ? (
            <p key={id}>{name}: the new schedule starts when the days already given run out, so nobody gets them twice. You will see the date after saving.</p>
          ) : old.leave_now ? (
            <p key={id} className="font-medium text-foreground">
              {name}: {SCHEDULES[old.leave_every].label.toLowerCase()} starts on {formatDay(addDays(old.leave_now.until, 1))}. Until then:{" "}
              {formatNumber(old.leave_now.days)} days, {SCHEDULES[old.leave_now.every].label.toLowerCase()}.
            </p>
          ) : null,
        )}
        {canEdit ? (
          <p>Leave can be added on any day from the 1st to the 28th. If that day has passed this month, days not given yet come the next morning.</p>
        ) : null}
        <p>Days above the balance can still be asked for. They count as unpaid leave.</p>
        <p>Birthday and wedding anniversary are fixed. On a weekend or holiday there is no day off that year.</p>
      </div>

      <section className="lc mt-8 max-w-[640px]" aria-label="Approval">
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
                <td>
                  <NumberBox
                    label="Working days before a request moves to HR"
                    value={draft.policy.escalate_after_days}
                    problem={wrongDays}
                    canEdit={canEdit}
                    onChange={(escalate_after_days) => setPolicy({ escalate_after_days })}
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      {canEdit ? (
        <SaveBar state={state} invalid={wrong.length} noun="number" onSave={save} onDiscard={() => setDraft(saved)} />
      ) : (
        <p className="mt-3 text-[13px] text-foreground/60">HR and super admins change these.</p>
      )}
    </div>
  );
}

interface NumberBoxProps {
  label: string;
  value: number;
  problem: string;
  canEdit: boolean;
  step?: number;
  onChange: (value: number) => void;
}

/** A number in the table, with a box around it for the people who may change it. */
function NumberBox({ label, value, problem, canEdit, step = 1, onChange }: NumberBoxProps) {
  if (!canEdit) return formatNumber(value);
  return (
    <input
      type="number"
      aria-label={label}
      min={0}
      step={step}
      value={Number.isNaN(value) ? "" : value}
      aria-invalid={problem ? true : undefined}
      className={cn(inputClass(!!problem), "w-20 tabular-nums")}
      onChange={(event) => onChange(event.target.value === "" ? NaN : Number(event.target.value))}
    />
  );
}

/** A new kind of leave with its own balance. People choose it when they ask for leave. */
function AddTypeDialog({ onAdded }: { onAdded: (type: LeaveType) => Promise<void> }) {
  const { busy, error, setError, submit } = useSubmit();
  const [name, setName] = useState("");
  const [days, setDays] = useState("");
  const [every, setEvery] = useState<LeaveEvery>("year");
  const [day, setDay] = useState("1");
  const [carry, setCarry] = useState("0");
  const [starts, setStarts] = useState("now");
  const { one, months } = SCHEDULES[every];

  const save = () => {
    const numbers = {
      leave_days: days === "" ? NaN : Number(days),
      leave_every: every,
      leave_credit_day: Number(day),
      leave_carry_limit: carry === "" ? NaN : Number(carry),
    };
    if (!name.trim()) return setError("Give it a name.");
    const problem = Object.values(problemsOf({ ...numbers, leave_now: null, leave_next_credit: "" })).find(Boolean);
    if (problem) return setError(problem);
    void submit(async () => {
      await onAdded(await addType({ name: name.trim(), ...numbers, starts: starts === "now" ? "now" : "next" }));
    }, "Leave type added");
  };
  return (
    <Dialog title="Add leave type" note="It gets its own balance, and everyone can ask for it.">
      <DialogForm submitLabel="Add leave type" error={error} busy={busy} onSubmit={save}>
        <TextField label="Name" placeholder="For example: Sick leave" maxLength={60} value={name} onChange={setName} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Number of days" type="number" min={0} step={0.5} value={days} onChange={setDays} />
          <SelectField label="Given" value={every} options={SCHEDULE_OPTIONS} onChange={(value) => setEvery(value as LeaveEvery)} />
          <SelectField label="Added on" value={day} options={DAY_OPTIONS} onChange={setDay} hint={months} />
          <TextField label="Most carried over to the next year" type="number" min={0} value={carry} onChange={setCarry} />
        </div>
        <div>
          <p className="mb-1.5 text-[13px] leading-5 font-medium">First days</p>
          <PillGroup
            label="First days"
            value={starts}
            options={[
              { value: "now", label: "Give them now" },
              { value: "next", label: `From the next ${one}` },
            ]}
            onChange={setStarts}
          />
        </div>
      </DialogForm>
    </Dialog>
  );
}

const isWhole = (value: number, least: number, most: number) => Number.isInteger(value) && value >= least && value <= most;

/** 1st, 2nd, 3rd, 4th, for the days of a month. */
function ordinal(day: number) {
  const ending = day > 3 && day < 21 ? "th" : (["th", "st", "nd", "rd"][day % 10] ?? "th");
  return `${day}${ending}`;
}
