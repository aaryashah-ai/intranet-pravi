"use client";

import { useState, type ComponentProps } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { FormattedField } from "@/shared/ui/markdown-field";
import { SelectField, toOptions } from "@/shared/ui/select";
import { CALL_RESULTS, DECLINE_REASONS, NEXT_STEPS, WORK_MODES } from "@/shared/config/options";
import { logCall, type CallDraft } from "@/shared/api/recruitment";
import { formatDay, indiaTime, nextWorkingDay, today } from "@/shared/lib/format";
import type { Candidate } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { managerOf } from "./assign-dialog";
import { missesFixed, NO_PAY, PayField, payOf } from "./pay-field";
import { PersonField } from "./person-field";
import { chosen, NOBODY, TWO_COLUMNS } from "./shared";

type Result = (typeof CALL_RESULTS)[number]["value"];

const SUBMIT_LABEL: Record<Result, string> = {
  connected: "Save call",
  no_answer: "Save and try later",
  call_back: "Save callback",
  not_interested: "Mark not interested",
};

const number = (text: string) => (text.trim() ? Number(text) : null);
const words = (text: string) => text.trim() || null;

/** HR's screening call form. */
export function CallDialog({ candidate }: { candidate: Candidate }) {
  const { data, reloadCandidate } = useApp();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [result, setResult] = useState<Result>("connected");
  const [form, setForm] = useState({
    experience: candidate.experience === null ? "" : String(candidate.experience),
    noticeDays: candidate.noticeDays === null ? "" : String(candidate.noticeDays),
    joinDate: "",
    city: candidate.city ?? "",
    workMode: WORK_MODES[0],
    whyMove: "",
    otherOffers: "",
    next: NEXT_STEPS[0].value as string,
    approver: managerOf(data, candidate) ?? NOBODY,
    notes: "",
    callDate: nextWorkingDay(today()),
    callTime: "11:00",
    declineReason: DECLINE_REASONS[0],
  });
  const [currentPay, setCurrentPay] = useState(NO_PAY);
  const [expectedPay, setExpectedPay] = useState(NO_PAY);
  const [willRelocate, setWillRelocate] = useState(false);

  type FormKey = keyof typeof form;
  const set = (key: FormKey) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key: FormKey, label: string, props: Omit<ComponentProps<"input">, "value" | "onChange"> = {}) => (
    <TextField label={label} value={form[key]} onChange={set(key)} {...props} />
  );

  const connected = result === "connected";

  const save = () => {
    const current = payOf(currentPay);
    const expected = payOf(expectedPay);
    if (connected && [currentPay, expectedPay].some(missesFixed)) return setError("Add the fixed part of the pay too.");
    if (connected && (expected.total === null || !form.noticeDays.trim())) return setError("Add the expected pay and notice period.");
    const callbackAt = result === "call_back" ? indiaTime(form.callDate, form.callTime) : null;
    if (callbackAt && !(new Date(callbackAt).getTime() > Date.now())) return setError("Choose a day and time that is still to come.");
    const declined = result === "not_interested" ? `Reason: ${form.declineReason}` : "";
    const call: CallDraft = {
      outcome: result,
      callback_at: callbackAt,
      notes: [declined, form.notes.trim()].filter(Boolean).join(". ") || null,
      ...(connected && {
        experience_years: number(form.experience),
        current_pay: current.total,
        current_pay_variable: current.variable,
        expected_pay: expected.total,
        expected_pay_variable: expected.variable,
        notice_period_days: number(form.noticeDays),
        can_join_from: form.joinDate || null,
        city: words(form.city),
        willing_to_relocate: willRelocate,
        work_mode: form.workMode,
        reason_for_moving: words(form.whyMove),
        other_offers: words(form.otherOffers),
        recommendation: form.next,
        approver_id: form.next === "proceed" ? chosen(form.approver) : null,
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
            label="Result" required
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
              <PayField name="Current" placeholder="9,00,000" value={currentPay} onChange={setCurrentPay} />
              <PayField name="Expected" placeholder="12,00,000" value={expectedPay} onChange={setExpectedPay} />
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
            <div className={TWO_COLUMNS}>
              <SelectField label="Next step" value={form.next} onChange={set("next")} options={[...NEXT_STEPS]} />
              {form.next === "proceed" ? (
                <PersonField
                  label="Who approves the interview?"
                  value={form.approver}
                  onChange={set("approver")}
                  nobody="Choose later"
                  people={data.reviewers}
                />
              ) : null}
            </div>
          </>
        ) : null}
        <FormattedField
          label={result === "call_back" ? "What did they say?" : "Notes"}
          short
          value={form.notes}
          onChange={set("notes")}
        />
      </DialogForm>
    </Dialog>
  );
}
