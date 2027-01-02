"use client";

import { Cake, CalendarDays, CalendarOff, Clock, Heart, Lock, Plus, RotateCcw, Tag, Trash2, type LucideIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import {
  addType,
  loadPolicy,
  loadRemoved,
  loadTypes,
  ORDINARY,
  removeType,
  restoreType,
  savePolicy,
  saveType,
  type LeaveEvery,
  type LeaveNumbers,
  type LeavePolicy,
  type LeaveType,
} from "@/shared/api/leave";
import { can, isSuperAdmin } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { addDays, formatDay, formatNumber, plural, today } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { errorText, useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { Field, inputClass, TextField } from "@/shared/ui/field";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { LoadState } from "@/shared/ui/load-state";
import { FOCUS_RING } from "@/shared/ui/styles";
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

/** Birthday and wedding anniversary can also be one day off on the date itself. */
const ON_DATE = "date";
const DATE_OPTIONS = [{ value: ON_DATE, label: "The date itself" }, ...DAY_OPTIONS];

/** The icon of a leave type, and its colour in leave.css. */
const lookOf = (id: string, special?: LeaveType["special"]): { icon: LucideIcon; kind: string } =>
  id === ORDINARY
    ? { icon: CalendarDays, kind: "leave" }
    : special === "birthday"
      ? { icon: Cake, kind: "birthday" }
      : special
        ? { icon: Heart, kind: "anniversary" }
        : { icon: Tag, kind: "added" };

interface Policy {
  policy: LeavePolicy;
  types: LeaveType[];
}
/** Birthday and wedding anniversary come after the added types. */
const inOrder = (types: LeaveType[]) => [...types].sort((a, b) => Number(!!a.special) - Number(!!b.special) || a.name.localeCompare(b.name));

export function PolicyView() {
  const { me } = useApp();
  const { value, error, reload } = useLoaded("policy", async (): Promise<Policy> => {
    const [policy, types] = await Promise.all([loadPolicy(), loadTypes()]);
    return { policy, types: inOrder(types) };
  });
  if (!value) return <LoadState error={error} onRetry={reload} />;
  return (
    <PolicyTable
      saved={value}
      onSaved={reload}
      canEdit={can(me, "leave_policy.update") || isSuperAdmin(me)}
      canSetWeek={isSuperAdmin(me)}
      canAdd={can(me, "leave_types.create") || isSuperAdmin(me)}
      canRename={can(me, "leave_types.update") || isSuperAdmin(me)}
      canRemove={can(me, "leave_types.delete") || isSuperAdmin(me)}
    />
  );
}

/** What is wrong with the numbers of a leave type. */
/** The Saturdays of a month, counted from its first. */
const SATURDAYS = [1, 2, 3, 4, 5];

const problemsOf = ({ leave_days, leave_every, leave_carry_limit, on_date, per_occasion }: LeaveNumbers & { on_date?: boolean; per_occasion?: boolean }) => {
  if (on_date) return { days: "", carry: "" }; // always one day
  // leave per occasion has only a most number of days each time
  const { most } = per_occasion ? SCHEDULES.year : SCHEDULES[leave_every];
  return {
    days: leave_days >= 0 && leave_days <= most && Number.isInteger(leave_days * 2) ? "" : `Number of days: from 0 to ${most}, in whole or half days.`,
    // no number carries everything over
    carry: per_occasion || leave_carry_limit === null || isWhole(leave_carry_limit, 0, 120) ? "" : "Most carried over: a whole number from 0 to 120.",
  };
};

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface PolicyTableProps {
  saved: Policy;
  onSaved: () => Promise<void>;
  canEdit: boolean;
  /** The weekly off changes how every day of leave is counted. */
  canSetWeek: boolean;
  canAdd: boolean;
  canRename: boolean;
  canRemove: boolean;
}

/** The leave types, one row each. HR and super admins change the numbers right in the table. */
function PolicyTable({ saved, onSaved, canEdit, canSetWeek, canAdd, canRename, canRemove }: PolicyTableProps) {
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
      toast(errorText(problem), { kind: "error" });
      await onSaved();
      throw problem;
    }
  });

  const setPolicy = (changes: Partial<LeavePolicy>) => setDraft((d) => ({ ...d, policy: { ...d.policy, ...changes } }));
  const setType = (id: string, changes: Partial<LeaveType>) =>
    setDraft((d) => ({ ...d, types: d.types.map((t) => (t.id === id ? { ...t, ...changes } : t)) }));

  const rows = [
    ...(draft.policy.leave_is_active
      ? [{ id: ORDINARY, special: null, perOccasion: false, yearLimit: null, onDate: false, wasOnDate: false, until: null, name: "Personal Leave", now: draft.policy, old: saved.policy, set: setPolicy }]
      : []),
    ...draft.types.map((type) => ({
      id: type.id,
      special: type.special,
      perOccasion: type.per_occasion,
      yearLimit: type.year_limit,
      onDate: type.on_date,
      wasOnDate: saved.types.find((t) => t.id === type.id)?.on_date ?? type.on_date,
      /** Until this day it is still given the other way. */
      until: type.other_way_until,
      name: type.name,
      now: type,
      old: saved.types.find((t) => t.id === type.id) ?? type,
      set: (changes: Partial<LeaveType>) => setType(type.id, changes),
    })),
  ];
  const wrongDays = isWhole(draft.policy.escalate_after_days, 1, 30) ? "" : "Days to answer: a whole number from 1 to 30.";
  const wrong = [
    ...draft.types.map((type) =>
      type.year_limit === null || (type.year_limit >= 0 && type.year_limit <= 366) ? "" : `${type.name}: days a year, from 0 to 366.`,
    ),
    ...rows.flatMap(({ now, name }) => Object.values(problemsOf(now)).map((problem) => problem && `${name || "Leave type"}: ${problem}`)),
    ...draft.types.map((type) => (type.name.trim() ? "" : "A leave type needs a name.")),
    wrongDays,
  ].filter(Boolean);

  const add = () =>
    openDialog(
      <AddTypeDialog
        onAdded={async (type) => {
          setDraft((d) => ({ ...d, types: inOrder([...d.types, type]) }));
          await onSaved();
        }}
        onRestored={async (type) => {
          setDraft((d) => (type ? { ...d, types: inOrder([...d.types, type]) } : { ...d, policy: { ...d.policy, leave_is_active: true } }));
          await onSaved();
        }}
        ordinaryRemoved={!draft.policy.leave_is_active}
      />,
    );
  const remove = (id: string, name: string, special: LeaveType["special"], perOccasion: boolean) =>
    openDialog(
      <ConfirmDialog
        title={`Remove ${name}?`}
        note={
          perOccasion
            ? "Nobody can ask for it any more. Leave that was already asked for stays. You can bring it back later under Add leave type."
            : id === ORDINARY || special
            ? `Nobody gets days for it or can ask for it any more. ${special ? "Days off that were already given" : "Leave that was already asked for"} stay${special ? "" : "s"}. You can bring it back later under Add leave type.`
            : "Nobody can ask for it any more, and the days left are gone from the balances. Leave that was already asked for stays."
        }
        confirmLabel="Remove Leave Type"
        onConfirm={() =>
          run(async () => {
            await removeType(id);
            setDraft((d) =>
              id === ORDINARY ? { ...d, policy: { ...d.policy, leave_is_active: false } } : { ...d, types: d.types.filter((t) => t.id !== id) },
            );
            await onSaved();
          }, "Leave type removed", "Removing the leave type…")
        }
      />,
    );

  return (
    <div>
      <div className="mb-3.5 flex min-h-9 flex-wrap items-center justify-between gap-3">
        <h2>Leave Types</h2>
        {canAdd ? (
          <Button variant="primary" onClick={add}>
            <Plus className="size-4" />
            Add Leave Type
          </Button>
        ) : null}
      </div>
      <section className="lc" aria-label="Leave types">
        <div className="lt lp">
          <table>
            <thead>
              <tr>
                <th scope="col">Leave Type</th>
                <th scope="col">Number of Days</th>
                <th scope="col">Given</th>
                <th scope="col">Added On</th>
                <th scope="col">Next Credit</th>
                <th scope="col">Most Carried Over</th>
                {canRemove ? (
                  <th scope="col">
                    <span className="sr-only">Remove</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, special, perOccasion, yearLimit, onDate, wasOnDate, name, now, old, set }) => {
                const problems = problemsOf(now);
                const schedule = SCHEDULES[now.leave_every];
                const oldName = saved.types.find((t) => t.id === id)?.name ?? name;
                const moved = onDate !== wasOnDate || now.leave_every !== old.leave_every || now.leave_credit_day !== old.leave_credit_day;
                return (
                  <tr key={id}>
                    <th scope="row">
                      <TypeName
                        {...lookOf(id, special)}
                        note={
                          problems.days
                            ? ""
                            : perOccasion
                              ? now.leave_days
                                ? `Up to ${plural(now.leave_days, "day")} each time${yearLimit === null ? "" : `, ${plural(yearLimit, "day")} a year`}`
                                : "As the law requires"
                              : onDate
                                ? "1 day a year, birthday or anniversary"
                                : `${plural(now.leave_days * schedule.times, "day")} a year`
                        }
                      >
                        {id !== ORDINARY && !special && canRename ? (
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
                      </TypeName>
                    </th>
                    <td>
                      <div className={yearLimit === null ? undefined : "lp-two"}>
                        <NumberBox
                          label={`${oldName}: number of days`}
                          step={0.5}
                          value={onDate ? 1 : now.leave_days}
                          problem={problems.days}
                          canEdit={canEdit && !onDate}
                          onChange={(leave_days) => set({ leave_days })}
                        />
                        {yearLimit === null ? null : (
                          <>
                            <span>at a time</span>
                            <NumberBox
                              label={`${oldName}: most days in a year`}
                              step={0.5}
                              value={yearLimit}
                              problem={yearLimit >= 0 && yearLimit <= 366 ? "" : "wrong"}
                              canEdit={canEdit}
                              onChange={(year_limit) => setType(id, { year_limit })}
                            />
                            <span>a year</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td>
                      {perOccasion ? (
                        "When needed"
                      ) : onDate ? (
                        SCHEDULES.year.label
                      ) : canEdit ? (
                        <div className="lp-given">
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
                      {perOccasion ? (
                        "–"
                      ) : canEdit ? (
                        <div className="lp-on" data-date={onDate || undefined}>
                          <div>
                            <Select
                              label={`${oldName}: day it is added on`}
                              value={onDate ? ON_DATE : String(now.leave_credit_day)}
                              options={special ? DATE_OPTIONS : DAY_OPTIONS}
                              onChange={(value) =>
                                value === ON_DATE
                                  ? setType(id, { on_date: true })
                                  : set({ leave_credit_day: Number(value), ...(special ? { on_date: false } : {}) })
                              }
                            />
                          </div>
                          {onDate ? null : <span>{schedule.months}</span>}
                        </div>
                      ) : onDate ? (
                        DATE_OPTIONS[0].label
                      ) : (
                        `${ordinal(now.leave_credit_day)} ${schedule.months}`
                      )}
                    </td>
                    <td>
                      {perOccasion ? (
                        "–"
                      ) : onDate ? (
                        <span className="lp-lock">
                          <Lock aria-hidden="true" />
                          Fixed
                        </span>
                      ) : moved || !now.leave_next_credit ? (
                        <span className="text-foreground/55">After saving</span>
                      ) : (
                        <span className="lp-next">{formatDay(now.leave_next_credit)}</span>
                      )}
                    </td>
                    <td>
                      {perOccasion ? (
                        "–"
                      ) : (
                        <NumberBox
                          label={`${oldName}: most days carried over`}
                          value={onDate ? 0 : now.leave_carry_limit}
                          // an empty box carries everything over, which only personal leave can
                          empty={id === ORDINARY ? "All" : undefined}
                          problem={problems.carry}
                          canEdit={canEdit && !onDate}
                          onChange={(value) => set({ leave_carry_limit: id === ORDINARY && Number.isNaN(value) ? null : value })}
                        />
                      )}
                    </td>
                    {canRemove ? (
                      <td>
                        <Button variant="ghost" className="px-2" title="Remove" aria-label={`Remove ${oldName}`} onClick={() => remove(id, oldName, special, perOccasion)}>
                          <Trash2 className="size-4" />
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length ? null : <p>There are no leave types{canAdd ? ". Add one, or bring one back." : " at the moment."}</p>}
        </div>
      </section>
      <div className="mt-3 flex flex-col gap-1 text-[13px] text-foreground/60" aria-live="polite">
        {wrong.map((problem) => (
          <p key={problem} className="pv-err">
            {problem}
          </p>
        ))}
        {rows.map(({ id, name, onDate, wasOnDate, until }) =>
          until && onDate === wasOnDate ? (
            <p key={id} className="font-medium text-foreground">
              {onDate
                ? `${name}: the date itself starts on ${formatDay(addDays(until, 1))}. Until then the days are in the balance.`
                : `${name}: days in the balance start on ${formatDay(addDays(until, 1))}. Until then everyone gets the date itself.`}
            </p>
          ) : null,
        )}
        {rows.map(({ id, name, onDate, now, old }) =>
          !onDate && now.leave_every === old.leave_every && old.leave_now ? (
            <p key={id} className="font-medium text-foreground">
              {name}: {SCHEDULES[old.leave_every].label.toLowerCase()} starts on {formatDay(addDays(old.leave_now.until, 1))}. Until then:{" "}
              {formatNumber(old.leave_now.days)} days, {SCHEDULES[old.leave_now.every].label.toLowerCase()}.
            </p>
          ) : null,
        )}
      </div>

      <h2 className="mt-9 mb-3.5">Weekly Off</h2>
      <div className="lp-approval">
        <TypeName icon={CalendarOff} kind="time" note="Sunday is always off.">
          Saturdays Off
        </TypeName>
        <div className="lp-week" role="group" aria-label="Saturdays of the month that are off">
          {SATURDAYS.map((n) => {
            const off = draft.policy.saturdays_off.includes(n);
            return (
              <button
                key={n}
                type="button"
                aria-pressed={off}
                disabled={!canSetWeek}
                className={FOCUS_RING}
                onClick={() => {
                  const others = draft.policy.saturdays_off.filter((x) => x !== n);
                  setPolicy({ saturdays_off: off ? others : [...others, n].sort() });
                }}
              >
                {ordinal(n)}
              </button>
            );
          })}
        </div>
      </div>

      <h2 className="mt-9 mb-3.5">Approval</h2>
      <div className="lp-approval">
        <TypeName icon={Clock} kind="time" note="Without an answer, the request moves to HR.">
          Time to Answer a Request
        </TypeName>
        <p>
          <NumberBox
            label="Working days before a request moves to HR"
            value={draft.policy.escalate_after_days}
            problem={wrongDays}
            canEdit={canEdit}
            onChange={(escalate_after_days) => setPolicy({ escalate_after_days })}
          />
          {" "}
          working days
        </p>
      </div>
      {canEdit ? (
        <SaveBar state={state} invalid={wrong.length} noun="number" onSave={save} onDiscard={() => setDraft(saved)} />
      ) : (
        <p className="mt-3 text-[13px] text-foreground/60">HR and super admins change these.</p>
      )}
    </div>
  );
}

interface TypeNameProps {
  icon: LucideIcon;
  /** Its colour in leave.css. */
  kind: string;
  note: string;
  children: ReactNode;
}

/** The first cell of a row: an icon, the name and a few words under it. */
function TypeName({ icon: Icon, kind, note, children }: TypeNameProps) {
  return (
    <div className="lp-name" data-kind={kind}>
      <i aria-hidden="true">
        <Icon />
      </i>
      <span>
        {children}
        <small>{note}</small>
      </span>
    </div>
  );
}

interface NumberBoxProps {
  label: string;
  /** null shows what empty says. */
  value: number | null;
  empty?: string;
  problem: string;
  canEdit: boolean;
  step?: number;
  onChange: (value: number) => void;
}

/** A number in the table, with a box around it for the people who may change it. */
function NumberBox({ label, value, empty, problem, canEdit, step = 1, onChange }: NumberBoxProps) {
  if (!canEdit) return value === null ? (empty ?? "–") : formatNumber(value);
  return (
    <input
      type="number"
      aria-label={label}
      min={0}
      step={step}
      value={value === null || Number.isNaN(value) ? "" : value}
      placeholder={empty}
      aria-invalid={problem ? true : undefined}
      className={cn(inputClass(!!problem), "lp-number tabular-nums")}
      onChange={(event) => onChange(event.target.value === "" ? NaN : Number(event.target.value))}
    />
  );
}

/** The day on which the next month, quarter, half year or year gives its days. */
function nextCredit(every: LeaveEvery, day: number) {
  const [year, month] = today().split("-").map(Number);
  const length = 12 / SCHEDULES[every].times;
  const next = (Math.floor((month - 1) / length) + 1) * length;
  return `${year + Math.floor(next / 12)}-${String((next % 12) + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

interface AddTypeDialogProps {
  onAdded: (type: LeaveType) => Promise<void>;
  /** Without a type it is ordinary leave. */
  onRestored: (type?: LeaveType) => Promise<void>;
  ordinaryRemoved: boolean;
}

/** A new kind of leave with its own balance. People choose it when they ask for leave. */
function AddTypeDialog({ onAdded, onRestored, ordinaryRemoved }: AddTypeDialogProps) {
  const { busy, error, setError, submit } = useSubmit();
  const { me } = useApp();
  const { value: removed } = useLoaded("removed", loadRemoved);
  const [name, setName] = useState("");
  const [days, setDays] = useState("");
  const [every, setEvery] = useState<LeaveEvery>("year");
  const [day, setDay] = useState("1");
  const [carry, setCarry] = useState("");
  const [starts, setStarts] = useState<"now" | "next">("now");
  const { one, months, times } = SCHEDULES[every];
  // the day and the month stay on one line
  const first = formatDay(nextCredit(every, Number(day))).replaceAll(" ", "\u00a0");
  const amount = Number(days) > 0 ? plural(Number(days), "day") : "the days";

  const save = () => {
    const numbers = {
      leave_days: days === "" ? NaN : Number(days),
      leave_every: every,
      leave_credit_day: Number(day),
      leave_carry_limit: Number(carry),
    };
    if (!name.trim()) return setError("Give it a name.");
    const problem = Object.values(problemsOf({ ...numbers, leave_now: null, leave_next_credit: null })).find(Boolean);
    if (problem) return setError(problem);
    void submit(async () => {
      await onAdded(await addType({ name: name.trim(), ...numbers, starts }));
    }, "Leave type added");
  };
  // bringing back is the other half of removing
  const restorable = !(can(me, "leave_types.delete") || isSuperAdmin(me)) ? [] : [...(ordinaryRemoved ? [{ id: ORDINARY, name: "Personal Leave", type: undefined }] : []), ...(removed ?? []).map((type) => ({ id: type.id, name: type.name, type }))];
  const restore = ({ id, name: title, type }: (typeof restorable)[number]) =>
    void submit(async () => {
      await restoreType(id);
      await onRestored(type);
    }, `${title} is back`);

  return (
    <Dialog title="Add Leave Type" note="It gets its own balance, and everyone can ask for it.">
      <DialogForm submitLabel="Add Leave Type" error={error} busy={busy} onSubmit={save}>
        {restorable.length ? (
          <div className="at-back">
            <p>Bring back a removed type, with the numbers and balances it had</p>
            {restorable.map((row) => {
              const { icon: Icon, kind } = lookOf(row.id, row.type?.special);
              return (
                <Button key={row.id} disabled={busy} aria-label={`Bring back ${row.name}`} onClick={() => restore(row)}>
                  <Icon className="size-4" data-kind={kind} aria-hidden="true" />
                  {row.name}
                  <RotateCcw className="size-3.5 opacity-50" aria-hidden="true" />
                </Button>
              );
            })}
          </div>
        ) : null}
        <TextField label="Name" required placeholder="For example: Sick leave" maxLength={60} value={name} onChange={setName} />
        <div className="at-numbers">
          <TextField label="Number of days" required type="number" min={0} step={0.5} placeholder="For example: 6" value={days} onChange={setDays} />
          <SelectField label="Given" required value={every} options={SCHEDULE_OPTIONS} onChange={(value) => setEvery(value as LeaveEvery)} />
          <Field label="Added on" required>
            {(id) => (
              <div className="at-on">
                <div>
                  <Select id={id} label="Added on" value={day} options={DAY_OPTIONS} onChange={setDay} />
                </div>
                <span>{months}</span>
              </div>
            )}
          </Field>
          <TextField label="Most carried over to the next year" type="number" min={0} placeholder="0" value={carry} onChange={setCarry} />
          {Number(days) > 0 ? (
            <p>
              <b>{plural(Number(days) * times, "day")} a year</b> for everyone
            </p>
          ) : null}
        </div>
        <fieldset className="at-start">
          <legend>First Credit</legend>
          <StartCard title="Credit Now" text={`Everyone gets ${amount} today, then again on ${first}.`} checked={starts === "now"} onPick={() => setStarts("now")} />
          <StartCard title={`Credit from Next ${one}`} text={`Everyone gets ${amount} on ${first}.`} checked={starts === "next"} onPick={() => setStarts("next")} />
        </fieldset>
      </DialogForm>
    </Dialog>
  );
}

interface StartCardProps {
  title: string;
  text: string;
  checked: boolean;
  onPick: () => void;
}

/** One of the two answers to when a new leave type starts. */
function StartCard({ title, text, checked, onPick }: StartCardProps) {
  const id = useId();
  return (
    <label>
      <input type="radio" name="starts" checked={checked} aria-describedby={id} aria-label={title} onChange={onPick} />
      <span>
        <b>{title}</b>
        <small id={id}>{text}</small>
      </span>
    </label>
  );
}

const isWhole = (value: number, least: number, most: number) => Number.isInteger(value) && value >= least && value <= most;

/** 1st, 2nd, 3rd, 4th, for the days of a month. */
function ordinal(day: number) {
  const ending = day > 3 && day < 21 ? "th" : (["th", "st", "nd", "rd"][day % 10] ?? "th");
  return `${day}${ending}`;
}
