"use client";

import { Minus, Plus } from "lucide-react";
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
import { can, isSuperAdmin } from "@/shared/lib/access";
import { correctBalance, creditSpecialDay, loadBalance, loadBalances, loadLedger, ORDINARY, type LedgerEntry, type SpecialDay, type SpecialLeave, type TypeBalance } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { dayOf, formatDay, formatNumber, plural, withInitials } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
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

/** The first three are ordinary leave. */
const COLUMNS = ["Leaves Left", "Pending", "Taken", "Unpaid"];

/** Everyone's balance. HR and super admins add and remove days here, and a name opens every change behind it. */
export function BalancesView() {
  const { me, openDialog } = useApp();
  const mayChange = can(me, "leave_balances.update");
  const [query, setQuery] = useState("");
  const { value, error, reload } = useLoaded("balances", loadBalances);
  if (!value) return <LoadState error={error} onRetry={reload} />;
  const words = query.trim().toLowerCase();
  const rows = value.filter((r) => `${r.employee_name} ${r.team_name ?? ""}`.toLowerCase().includes(words));
  // everyone has the same leave types
  const types = value[0]?.types ?? [];
  const ordinary = value[0]?.leave_is_active ?? true;
  const columns = ordinary ? COLUMNS : COLUMNS.slice(3);
  const manage = mayChange && (ordinary || types.length > 0);
  return (
    <div className={types.length || manage ? undefined : "max-w-[860px]"}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchField label="Search people" placeholder="Search name or team" value={query} onChange={setQuery} className="w-[320px] max-w-full" />
        <p className={cn("text-[13px]", MUTED)}>{plural(rows.length, "person", "people")}</p>
      </div>
      <section className="lc" aria-label="Leave balances">
        <div className="lt lb">
          <table className="fit">
            <thead>
              <tr>
                <th scope="col">Name</th>
                {columns.map((name) => (
                  <th key={name} scope="col" className="num">
                    {name}
                  </th>
                ))}
                {types.map((type) => (
                  <th key={type.leave_type_id} scope="col" className="num">
                    {type.name} Left
                  </th>
                ))}
                {manage ? <th scope="col" className="lb-head">Change Leaves</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.employee_id}>
                  <th scope="row">
                    <Link href={`/leave/config/balances/${r.employee_id}`} className="lb-who">
                      <span aria-hidden="true" {...withInitials(r.employee_name)} />
                      <span>
                        {r.employee_name}
                        <small>{r.team_name ?? "No team"}</small>
                      </span>
                    </Link>
                  </th>
                  {[
                    ...(ordinary ? [r.remaining_after_pending, r.pending_days, r.total_taken] : []),
                    [r, ...r.types].reduce((sum, { unpaid_days }) => sum + Number(unpaid_days), 0),
                  ].map((days, i) => (
                    <td key={columns[i]} className="num" data-column={columns[i]} data-none={Number(days) === 0 || undefined}>
                      <span>{formatNumber(days)}</span>
                    </td>
                  ))}
                  {r.types.map((type) => (
                    <td key={type.leave_type_id} className="num">
                      {formatNumber(type.remaining_after_pending)}
                    </td>
                  ))}
                  {manage ? (
                    <td className="lb-change">
                      {r.employee_id === me.id && !isSuperAdmin(me) ? (
                        <small>Someone else changes yours</small>
                      ) : (
                        WAYS.map(({ value: way, short, icon: Icon }) => (
                          <Button
                            key={way}
                            data-way={way}
                            title={`${short} Leaves`}
                            aria-label={`${short} leaves of ${r.employee_name}`}
                            onClick={() => openDialog(<CorrectionDialog id={r.employee_id} balance={r} startWith={way} onSaved={reload} />)}
                          >
                            <Icon className="size-3.5" aria-hidden="true" />
                            <span className="word">{short}</span>
                          </Button>
                        ))
                      )}
                    </td>
                  ) : null}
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
  // only super admins change their own balance, and nobody credits their own birthday
  const mayCreditDay = can(me, "leave_balances.update") && id !== me.id;
  const mayChange = mayCreditDay || (id === me.id && isSuperAdmin(me));
  const { value, error, reload } = useLoaded(id, async () => {
    const [balance, entries] = await Promise.all([loadBalance(id), loadLedger(id)]);
    return { balance, entries };
  });
  if (!value) return <LoadState error={error} onRetry={reload} />;
  const { balance, entries } = value;
  const manage = mayChange && (balance.leave_is_active || balance.types.length > 0);
  const special = ([["birthday", balance.birthday_leave], ["anniversary", balance.anniversary_leave]] as const).filter(
    (row): row is [SpecialDay, SpecialLeave] => !!row[1],
  );
  const credit = (kind: SpecialDay) =>
    run(async () => {
      await creditSpecialDay(id, kind);
      await reload();
    }, "Day credited", "Crediting the day…");
  return (
    <div className="max-w-[640px]">
      <Link href="/leave/config/balances" className="pv-back">
        ← All Balances
      </Link>
      <h2 className="mt-3 mb-4 text-[18px] font-semibold">{nameOf(id)}</h2>
      <Balance balance={balance} />
      <Panel
        title="Every Change"
        description={id === me.id && can(me, "leave_balances.update") && !mayChange ? "Someone else in HR adds or removes your days." : undefined}
        action={
          manage ? <Button onClick={() => openDialog(<CorrectionDialog id={id} balance={balance} onSaved={reload} />)}>Credit or Remove Days</Button> : null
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
          <Panel title="Birthday or Anniversary Leave" description="One day a year, for either of the two.">
            {special.map(([kind, leave]) => (
              <PanelRow key={kind} label={SPECIAL_DAYS[kind]} description={aboutDay(leave)}>
                {mayCreditDay && leave.status === "not_credited" ? <Button onClick={() => credit(kind)}>Credit the Day</Button> : null}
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
    not_credited: `${on}. Not used yet.`,
    other_taken: "This year's day went to the other one.",
    day_off: `${on} is on a weekend or holiday, so there is no day off this year.`,
    no_date_of_birth: "No date of birth on their profile.",
    no_wedding_date: "No wedding date on their profile.",
    too_early: "The first one is a year after the wedding.",
    on_birthday: "On their birthday, so it is one day off.",
  };
  return texts[status];
}

const WAYS = [
  { value: "add", label: "Credit Days", short: "Credit", icon: Plus },
  { value: "remove", label: "Remove Days", short: "Remove", icon: Minus },
];

interface CorrectionDialogProps {
  id: string;
  balance: { leave_is_active: boolean; remaining_after_pending: string; types: TypeBalance[] };
  /** One of WAYS. */
  startWith?: string;
  onSaved: () => Promise<void>;
}

function CorrectionDialog({ id, balance, startWith = "add", onSaved }: CorrectionDialogProps) {
  const { types } = balance;
  const { busy, error, setError, submit } = useSubmit();
  const [way, setWay] = useState(startWith);
  const [type, setType] = useState(balance.leave_is_active ? ORDINARY : (types[0]?.leave_type_id ?? ORDINARY));
  const [days, setDays] = useState("");
  const [note, setNote] = useState("");
  const left = Number((types.find((t) => t.leave_type_id === type) ?? balance).remaining_after_pending);
  const change = Number(days) * (way === "add" ? 1 : -1);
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
    <Dialog title={`Change ${nameOf(id)}'s Days`} note="This stays in the list of changes. To undo it, add the opposite.">
      <DialogForm submitLabel={way === "add" ? "Credit Days" : "Remove Days"} error={error} busy={busy} onSubmit={save}>
        <div>
          <PillGroup label="What to do" value={way} options={WAYS} onChange={setWay} />
        </div>
        {types.length ? (
          <SelectField
            label="Leave type"
            value={type}
            options={[...(balance.leave_is_active ? [{ value: ORDINARY, label: "Personal Leave" }] : []), ...types.map((t) => ({ value: t.leave_type_id, label: t.name }))]}
            onChange={setType}
          />
        ) : null}
        <TextField label="How many days" required type="number" step={0.5} value={days} onChange={setDays} />
        <p aria-live="polite" className={cn("-mt-1 text-[13px]", MUTED)}>
          Leaves left: {formatNumber(left)}
          {change ? <b className="font-semibold text-foreground"> → {formatNumber(left + change)}</b> : null}
        </p>
        <TextField label="Why?" required placeholder="For example: opening balance" value={note} onChange={setNote} />
      </DialogForm>
    </Dialog>
  );
}
