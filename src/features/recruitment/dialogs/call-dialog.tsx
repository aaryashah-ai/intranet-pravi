"use client";

import { useState, type ChangeEvent, type ComponentProps } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextAreaField, TextField } from "@/shared/ui/field";
import { SelectField, toOptions } from "@/shared/ui/select";
import { CALL_RESULTS, DECLINE_REASONS, NEXT_STEPS, WORK_MODES } from "@/shared/config/options";
import { logCall, type CallDraft } from "@/shared/api/recruitment";
import { formatDay, indiaTime, nextWorkingDay, today } from "@/shared/lib/format";
import type { Candidate } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { TWO_COLUMNS } from "./shared";

type Result = (typeof CALL_RESULTS)[number]["value"];

const SUBMIT_LABEL: Record<Result, string> = {
  connected: "Save call",
  no_answer: "Save and try later",
  call_back: "Save callback",
  not_interested: "Mark not interested",
};

/** Groups digits the Indian way while typing (1200000 -> 12,00,000) and keeps the cursor in place. */
function formatRupees({ target }: ChangeEvent<HTMLInputElement>) {
  let digitsBefore = target.value.slice(0, target.selectionStart ?? 0).replace(/\D/g, "").length;
  const text = target.value
    .replace(/\..*/, "")
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, 9)
    .replace(/\B(?=(\d\d)*\d{3}$)/g, ",");
  let cursor = 0;
  for (; cursor < text.length && digitsBefore > 0; cursor++) {
    if (/\d/.test(text[cursor])) digitsBefore--;
  }
  target.value = text;
  target.setSelectionRange(cursor, cursor);
  return text;
}

const amount = (text: string) => (text ? Number(text.replace(/\D/g, "")) : null);
const number = (text: string) => (text.trim() ? Number(text) : null);
const words = (text: string) => text.trim() || null;

/** HR's screening call form. */
export function CallDialog({ candidate }: { candidate: Candidate }) {
  const { reloadCandidate } = useApp();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [result, setResult] = useState<Result>("connected");
  const [form, setForm] = useState({
    experience: candidate.experience === null ? "" : String(candidate.experience),
    currentPay: "",
    expectedPay: "",
    noticeDays: candidate.noticeDays === null ? "" : String(candidate.noticeDays),
    joinDate: "",
    city: candidate.city ?? "",
    workMode: WORK_MODES[0],
    whyMove: "",
    otherOffers: "",
    next: NEXT_STEPS[0].value as string,
    notes: "",
    callDate: nextWorkingDay(today()),
    callTime: "11:00",
    declineReason: DECLINE_REASONS[0],
  });
  const [willRelocate, setWillRelocate] = useState(false);

  type FormKey = keyof typeof form;
  const set = (key: FormKey) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key: FormKey, label: string, props: Omit<ComponentProps<"input">, "value" | "onChange"> = {}) => (
    <TextField label={label} value={form[key]} onChange={set(key)} {...props} />
  );
  const rupees = (key: FormKey, label: string, placeholder: string) => (
    <TextField label={label} inputMode="numeric" placeholder={placeholder} value={form[key]} onChange={set(key)} format={formatRupees} />
  );

  const connected = result === "connected";

  const save = () => {
    if (connected && (!form.expectedPay || !form.noticeDays.trim())) return setError("Add the expected pay and notice period.");
    const callbackAt = result === "call_back" ? indiaTime(form.callDate, form.callTime) : null;
    if (callbackAt && !(new Date(callbackAt).getTime() > Date.now())) return setError("Choose a day and time that is still to come.");
    const declined = result === "not_interested" ? `Reason: ${form.declineReason}` : "";
    const call: CallDraft = {
      outcome: result,
      callback_at: callbackAt,
      notes: [declined, form.notes.trim()].filter(Boolean).join(". ") || null,
      ...(connected && {
        experience_years: number(form.experience),
        current_pay: amount(form.currentPay),
        expected_pay: amount(form.expectedPay),
        notice_period_days: number(form.noticeDays),
        can_join_from: form.joinDate || null,
        city: words(form.city),
        willing_to_relocate: willRelocate,
        work_mode: form.workMode,
        reason_for_moving: words(form.whyMove),
        other_offers: words(form.otherOffers),
        recommendation: form.next,
      }),
    };
    void submit(
      async () => {
        await logCall(requestId(call), candidate.id, call);
        await reloadCandidate(candidate.id);
      },
      callbackAt ? `Saved. Call ${candidate.name} again on ${formatDay(form.callDate)}.` : "Call saved",
    );
  };

  return (
    <Dialog title={`Call with ${candidate.name}`} note={candidate.phone ?? "Only HR can see pay and call notes."}>
      <DialogForm
        submitLabel={SUBMIT_LABEL[result]}
        error={error}
        busy={busy}
        onSubmit={save}
        extra={
          connected ? (
            <label className="pv-x-field pv-check">
              <span>Willing to relocate</span>
              <input type="checkbox" checked={willRelocate} onChange={(e) => setWillRelocate(e.target.checked)} />
            </label>
          ) : undefined
        }
      >
        <div className={TWO_COLUMNS}>
          <SelectField
            label="Result"
            value={result}
            options={[...CALL_RESULTS]}
            onChange={(value) => {
              setError("");
              setResult(value as Result);
            }}
          />
          {connected ? (
            <>
              {text("experience", "Total experience (years)", { type: "number", min: 0, step: 0.5 })}
              {rupees("currentPay", "Current pay (₹ a year)", "9,00,000")}
              {rupees("expectedPay", "Expected pay (₹ a year)", "12,00,000")}
              {text("noticeDays", "Notice period (days)", { type: "number", min: 0, placeholder: "30" })}
              {text("joinDate", "Can join from", { type: "date" })}
              {text("city", "Current city")}
              <SelectField label="Work preference" value={form.workMode} onChange={set("workMode")} options={toOptions(WORK_MODES)} />
            </>
          ) : null}
          {result === "call_back" ? (
            <>
              {text("callDate", "Call back on", { type: "date", min: today() })}
              {text("callTime", "Time (IST)", { type: "time" })}
            </>
          ) : null}
          {result === "not_interested" ? (
            <SelectField
              label="Main reason"
              value={form.declineReason}
              onChange={set("declineReason")}
              options={toOptions(DECLINE_REASONS)}
            />
          ) : null}
        </div>
        {connected ? (
          <>
            {text("whyMove", "Why are they looking to move?")}
            {text("otherOffers", "Other offers")}
            <SelectField label="Next step" value={form.next} onChange={set("next")} options={[...NEXT_STEPS]} />
          </>
        ) : null}
        <TextAreaField
          label={result === "call_back" ? "What did they say?" : "Notes"}
          rows={2}
          value={form.notes}
          onChange={set("notes")}
        />
      </DialogForm>
    </Dialog>
  );
}
