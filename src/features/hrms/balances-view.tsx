"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { Panel } from "@/shared/ui/panel";
import { SelectField } from "@/shared/ui/select";
import { MUTED } from "@/shared/ui/styles";
import { personOptions } from "@/features/recruitment/dialogs/shared";
import { correctBalance, loadBalance, loadLedger, type LedgerEntry } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { dayOf, formatDay, formatNumber } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { Balance, balanceTiles } from "./leave-page";

const KINDS: Record<LedgerEntry["kind"], string> = {
  quarter_credit: "Credit for the quarter",
  leave_taken: "Leave taken",
  year_end_expiry: "Expired at the end of the year",
  correction: "Correction",
};

/** HR sees anyone's balance here, with every entry behind it, and corrects it. */
export function BalancesView() {
  const { data, me } = useApp();
  const [id, setId] = useState(me.id || (data.people[0]?.id ?? ""));
  if (!data.people.length) return <p className="text-[14px]">Add people first.</p>;
  return (
    <div className="max-w-[640px]">
      <div className="mb-6 max-w-[320px]">
        <SelectField label="Person" value={id} onChange={setId} options={personOptions(data.people.map((p) => p.id))} />
      </div>
      <PersonBalance key={id} id={id} />
    </div>
  );
}

function PersonBalance({ id }: { id: string }) {
  const { openDialog } = useApp();
  const { value, error, reload } = useLoaded(id, async () => {
    const [balance, entries] = await Promise.all([loadBalance(id), loadLedger(id)]);
    return { balance, entries };
  });
  if (!value) return <LoadState error={error} onRetry={reload} />;
  const { balance, entries } = value;
  return (
    <>
      <Balance tiles={balanceTiles(balance)} />
      <Panel
        title="Every change"
        action={<Button onClick={() => openDialog(<CorrectionDialog id={id} onSaved={reload} />)}>Correct the balance</Button>}
      >
        {entries.length ? (
          entries.map((entry) => (
            <div key={entry.id} className="flex items-start justify-between gap-3 px-4 py-3 text-[14px]">
              <span className="min-w-0">
                {KINDS[entry.kind]}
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
            No days yet. They arrive at the start of each quarter, or add them as a correction.
          </p>
        )}
      </Panel>
    </>
  );
}

function CorrectionDialog({ id, onSaved }: { id: string; onSaved: () => Promise<void> }) {
  const { busy, error, setError, submit } = useSubmit();
  const [days, setDays] = useState("");
  const [note, setNote] = useState("");
  const save = () => {
    const amount = Number(days);
    if (!days.trim() || !amount) return setError("Add how many days to add, or a minus number to take away.");
    if (!note.trim()) return setError("Say why.");
    void submit(async () => {
      await correctBalance(id, amount, note.trim());
      await onSaved();
    }, "Balance corrected");
  };
  return (
    <Dialog title={`Correct ${nameOf(id)}'s balance`} note="This stays in the list. To undo it, add the opposite correction.">
      <DialogForm submitLabel="Save correction" error={error} busy={busy} onSubmit={save}>
        <TextField label="Days to add (use - to take away)" type="number" step={0.5} value={days} onChange={setDays} />
        <TextField label="Why?" placeholder="Opening balance" value={note} onChange={setNote} />
      </DialogForm>
    </Dialog>
  );
}
