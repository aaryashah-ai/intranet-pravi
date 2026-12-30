"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { Panel, PanelRow } from "@/shared/ui/panel";
import { PillGroup } from "@/shared/ui/pill-group";
import { SearchField } from "@/shared/ui/search-field";
import { SelectField } from "@/shared/ui/select";
import { MUTED } from "@/shared/ui/styles";
import { can } from "@/shared/lib/access";
import { correctBalance, creditSpecialDay, loadBalance, loadBalances, loadLedger, type LedgerEntry, type SpecialDay, type SpecialLeave, type TypeBalance } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { dayOf, formatDay, formatNumber } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { usePersonTone } from "./leave-calendar";
import { Balance } from "./leave-page";
import { SPECIAL_DAYS } from "./leave-row";

const KINDS: Record<LedgerEntry["kind"], string> = {
  quarter_credit: "Leave credit",
  leave_taken: "Leave taken",
  year_end_expiry: "Expired at the end of the year",
  correction: "Correction",
};
/** The most the backend takes in one change. */
const MOST_DAYS = 60;

const COLUMNS = ["Days left", "Pending", "Taken", "Unpaid"];
/** Stands for ordinary leave in the list of types. */
const ORDINARY = "leave";

/** Everyone's balance. A name opens every change behind it. */
export function BalancesView() {
  const toneOf = usePersonTone();
  const [query, setQuery] = useState("");
  const { value, error, reload } = useLoaded("balances", loadBalances);
  if (!value) return <LoadState error={error} onRetry={reload} />;
  const words = query.trim().toLowerCase();
  const rows = value.filter((r) => `${r.employee_name} ${r.team_name ?? ""}`.toLowerCase().includes(words));
  // everyone has the same leave types
  const types = value[0]?.types ?? [];
  return (
    <div className={types.length ? undefined : "max-w-[860px]"}>
      <SearchField label="Search people" placeholder="Search name or team" value={query} onChange={setQuery} className="mb-4 sm:max-w-[320px]" />
      <section className="lc" aria-label="Leave balances">
        <div className="lt">
          <table className="fit">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" className="wide">Team</th>
                {COLUMNS.map((name) => (
                  <th key={name} scope="col" className="num">
                    {name}
                  </th>
                ))}
                {types.map((type) => (
                  <th key={type.leave_type_id} scope="col" className="num">
                    {type.name} left
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.employee_id} data-person={toneOf(r.employee_id)}>
                  <th scope="row">
                    <Link href={`/leave/config/balances/${r.employee_id}`} className="pv-link">
                      {r.employee_name}
                    </Link>
                  </th>
                  <td className="wide">{r.team_name ?? "–"}</td>
                  {[
                    r.remaining_after_pending,
                    r.pending_days,
                    r.total_taken,
                    [r, ...r.types].reduce((sum, { unpaid_days }) => sum + Number(unpaid_days), 0),
                  ].map((days, i) => (
                    <td key={COLUMNS[i]} className={cn("num", i === 0 && "font-semibold")}>
                      {formatNumber(days)}
                    </td>
                  ))}
                  {r.types.map((type) => (
                    <td key={type.leave_type_id} className="num">
                      {formatNumber(type.remaining_after_pending)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length ? null : <p>{value.length ? "Nobody matches." : "Add people first."}</p>}
        </div>
      </section>
    </div>
  );
}

/** One person's balance, with every entry behind it. HR adds and removes days here. */
export function PersonBalance({ id }: { id: string }) {
  const { me, openDialog, run } = useApp();
  // nobody changes their own balance
  const manage = can(me, "leave.manage") && id !== me.id;
  const { value, error, reload } = useLoaded(id, async () => {
    const [balance, entries] = await Promise.all([loadBalance(id), loadLedger(id)]);
    return { balance, entries };
  });
  if (!value) return <LoadState error={error} onRetry={reload} />;
  const { balance, entries } = value;
  const special = ([["birthday", balance.birthday_leave], ["anniversary", balance.anniversary_leave]] as const).filter(
    (row): row is [SpecialDay, SpecialLeave] => !!row[1],
  );
  const credit = (kind: SpecialDay) =>
    void run(async () => {
      await creditSpecialDay(id, kind);
      await reload();
    }, "Day credited");
  return (
    <div className="max-w-[640px]">
      <Link href="/leave/config/balances" className="pv-back">
        ← All balances
      </Link>
      <h2 className="mt-3 mb-4 text-[18px] font-semibold">{nameOf(id)}</h2>
      <Balance balance={balance} />
      <Panel
        title="Every change"
        description={id === me.id && can(me, "leave.manage") ? "Someone else in HR adds or removes your days." : undefined}
        action={
          manage ? <Button onClick={() => openDialog(<CorrectionDialog id={id} types={balance.types} onSaved={reload} />)}>Credit or remove days</Button> : null
        }
      >
        {entries.length ? (
          entries.map((entry) => (
            <div key={entry.id} className="flex items-start justify-between gap-3 px-4 py-3 text-[14px]">
              <span className="min-w-0">
                {entry.leave_type_name ? `${entry.leave_type_name}: ${KINDS[entry.kind].toLowerCase()}` : KINDS[entry.kind]}
                {entry.period ? ` ${entry.period}` : ""}
                <span className={cn("block text-[12.5px]", MUTED)}>
                  {[entry.note, nameOf(entry.created_by), formatDay(dayOf(entry.created_at))].filter(Boolean).join(" · ")}
                </span>
              </span>
              <b className="font-semibold tabular-nums">
                {Number(entry.days) > 0 ? "+" : ""}
                {formatNumber(entry.days)}
              </b>
            </div>
          ))
        ) : (
          <p className={cn("px-4 py-3.5 text-[13.5px]", MUTED)}>
            No days yet. They arrive with the next credit.
          </p>
        )}
      </Panel>
      {special.length ? (
        <div className="mt-8">
          <Panel title="Birthday and wedding anniversary" description="Credited by themselves when they are still to come. They do not use the balance.">
            {special.map(([kind, leave]) => (
              <PanelRow key={kind} label={SPECIAL_DAYS[kind]} description={aboutDay(leave)}>
                {manage && leave.status === "not_credited" ? <Button onClick={() => credit(kind)}>Credit the day</Button> : null}
              </PanelRow>
            ))}
          </Panel>
        </div>
      ) : null}
    </div>
  );
}

/** Where a birthday or anniversary day of this year stands. */
function aboutDay({ status, day }: SpecialLeave) {
  const on = day ? formatDay(day) : "";
  const texts: Record<SpecialLeave["status"], string> = {
    credited: `Day off on ${on}.`,
    not_credited: `${on}. Not credited.`,
    day_off: `${on} is on a weekend or holiday, so there is no day off this year.`,
    no_date_of_birth: "No date of birth on their profile.",
    no_wedding_date: "No wedding date on their profile.",
    too_early: "The first one is a year after the wedding.",
    on_birthday: "On their birthday, so it is one day off.",
  };
  return texts[status];
}

const WAYS = [
  { value: "add", label: "Credit days" },
  { value: "remove", label: "Remove days" },
];

function CorrectionDialog({ id, types, onSaved }: { id: string; types: TypeBalance[]; onSaved: () => Promise<void> }) {
  const { busy, error, setError, submit } = useSubmit();
  const [way, setWay] = useState("add");
  const [type, setType] = useState(ORDINARY);
  const [days, setDays] = useState("");
  const [note, setNote] = useState("");
  const save = () => {
    const amount = Number(days);
    if (!(amount > 0 && amount <= MOST_DAYS)) return setError(`Write a number of days up to ${MOST_DAYS}.`);
    if (!note.trim()) return setError("Say why.");
    void submit(async () => {
      await correctBalance(id, type === ORDINARY ? null : type, way === "add" ? amount : -amount, note.trim());
      await onSaved();
    }, way === "add" ? "Days credited" : "Days removed");
  };
  return (
    <Dialog title={`Change ${nameOf(id)}'s days`} note="This stays in the list of changes. To undo it, add the opposite.">
      <DialogForm submitLabel={way === "add" ? "Credit days" : "Remove days"} error={error} busy={busy} onSubmit={save}>
        <div>
          <PillGroup label="What to do" value={way} options={WAYS} onChange={setWay} />
        </div>
        {types.length ? (
          <SelectField
            label="Leave type"
            value={type}
            options={[{ value: ORDINARY, label: "Leave" }, ...types.map((t) => ({ value: t.leave_type_id, label: t.name }))]}
            onChange={setType}
          />
        ) : null}
        <TextField label="How many days" type="number" step={0.5} value={days} onChange={setDays} />
        <TextField label="Why?" placeholder="For example: opening balance" value={note} onChange={setNote} />
      </DialogForm>
    </Dialog>
  );
}
