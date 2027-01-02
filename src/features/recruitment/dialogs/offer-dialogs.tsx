"use client";

import { Phone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { FormattedField } from "@/shared/ui/markdown-field";
import { SubjectField } from "@/shared/ui/subject-field";
import { SelectField } from "@/shared/ui/select";
import { STARTER_OFFER } from "@/shared/config/options";
import {
  isKind,
  loadTemplates,
  logOfferCall,
  saveJoining,
  saveOfferAnswer,
  sendOfferEmail,
  type OfferCallResult,
  type Template,
} from "@/shared/api/recruitment";
import { formatDay, today } from "@/shared/lib/format";
import { can } from "@/shared/lib/access";
import { newEmployeeHref } from "@/shared/lib/stages";
import type { Candidate } from "@/shared/lib/types";
import { filled, filledBody, knownValues, type Values } from "@/shared/lib/variables";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { AskedValues, askedValues } from "./asked-values";
import { ReasonDialog } from "./reason-dialogs";

interface OfferDialogProps {
  candidate: Candidate;
}

/** HR phones the candidate about the offer. Closed without an answer, the call stays pending. */
export function OfferCallDialog({ candidate }: OfferDialogProps) {
  const { openDialog, reloadCandidate } = useApp();
  const { busy, error, submit, requestId } = useSubmit();
  const save = (outcome: OfferCallResult, done: string) =>
    void submit(async () => {
      await logOfferCall(requestId(outcome), candidate.id, outcome);
      await reloadCandidate(candidate.id);
    }, done);
  return (
    <Dialog title={`Offer Call with ${candidate.name}`} note={candidate.jobTitle}>
      <div className="pv-call">
        {candidate.phone ? (
          <a href={`tel:${candidate.phone.replace(/[^\d+]/g, "")}`}>
            <Phone className="size-5" />
            {candidate.phone}
          </a>
        ) : (
          <p>No phone number was given. Email {candidate.email}.</p>
        )}
        <p role="alert" className="text-[13px] text-(--st-danger) empty:hidden">
          {error}
        </p>
        <div className="acts">
          <Button variant="primary" busy={busy} onClick={() => save("communicated", "Offer call completed")}>
            Offer Communicated
          </Button>
          <Button disabled={busy} onClick={() => save("no_answer", "Still pending. Call again later.")}>
            No Answer
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => openDialog(<OfferDeclinedDialog candidate={candidate} />)}>
            Offer Declined
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** They turned it down on the phone, before or after HR told them. */
export function OfferDeclinedDialog({ candidate }: OfferDialogProps) {
  const { reloadCandidate } = useApp();
  return (
    <ReasonDialog
      title={`Mark the Offer to ${candidate.name} as Declined?`}
      note="They move to Offer Declined. This cannot be undone."
      optional
      destructive
      submitLabel="Mark as Declined"
      done="Offer marked as declined"
      onSave={async (reason, id) => {
        await logOfferCall(id, candidate.id, "declined", reason);
        await reloadCandidate(candidate.id);
      }}
    />
  );
}

/** Writes the offer email from a template. Sending it rolls out the offer. */
export function OfferEmailDialog({ candidate }: OfferDialogProps) {
  const { value, error, reload } = useLoaded("templates", loadTemplates);
  return (
    <Dialog title="Send Offer Email" note={`To ${candidate.email}`}>
      {value ? (
        <OfferEmailForm candidate={candidate} templates={value.filter((t) => t.is_active && isKind(t, "offer"))} />
      ) : (
        <LoadState error={error} onRetry={reload} />
      )}
    </Dialog>
  );
}

function OfferEmailForm({ candidate, templates }: { candidate: Candidate; templates: Template[] }) {
  const { data, me, reloadCandidate } = useApp();
  const known = knownValues(candidate, data.jobs, me);
  const [typed, setTyped] = useState<Values>({});
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const start = templates[0] ?? STARTER_OFFER;
  const [subject, setSubject] = useState(filled(start.subject, known));
  const [body, setBody] = useState(filledBody(start.body, known));

  const choose = (id: string) => {
    const template = templates.find((t) => t.id === id)!;
    setTemplateId(id);
    setSubject(filled(template.subject, known));
    setBody(filledBody(template.body, known));
  };
  const save = () => {
    if (!subject.trim() || !body.trim()) return setError("Write a subject and a message.");
    const asked = askedValues(subject, body, typed);
    if (asked.problem) return setError(asked.problem);
    const email = { template_id: templateId || null, subject: subject.trim(), body: body.trim(), values: asked.values };
    void submit(async () => {
      await sendOfferEmail(requestId(email), candidate.id, email);
      await reloadCandidate(candidate.id);
    }, "Offer sent");
  };

  return (
    <DialogForm submitLabel="Send Offer" error={error} busy={busy} onSubmit={save}>
      {templates.length > 1 ? (
        <SelectField
          label="Template"
          value={templateId}
          onChange={choose}
          options={templates.map((t) => ({ value: t.id, label: t.name }))}
        />
      ) : null}
      {/* another template starts a new text */}
      <SubjectField key={`subject ${templateId}`} label="Subject" required value={subject} onChange={setSubject} />
      <FormattedField key={templateId} variables="show" label="Message" required value={body} onChange={setBody} />
      <AskedValues subject={subject} body={body} values={typed} onChange={setTyped} />
    </DialogForm>
  );
}

/** They answered the offer email with yes. */
export function AcceptedDialog({ candidate }: OfferDialogProps) {
  const { me, reloadCandidate } = useApp();
  const router = useRouter();
  return (
    <DateDialog
      title={`Mark the Offer to ${candidate.name} as Accepted?`}
      label="Joining Date (If Known)"
      min={today()}
      submitLabel="Mark as Accepted"
      done={() => "Offer accepted"}
      onSave={async (day, id) => {
        await saveOfferAnswer(id, candidate.id, { answer: "accepted", joining_on: day || null });
        await reloadCandidate(candidate.id);
      }}
      // they have left this list, and the next step is on their own page
      onDone={() => can(me, "onboarding.read") && router.push(`/recruitment/applications/${candidate.id}`)}
    />
  );
}

export function OfferRejectedDialog({ candidate }: OfferDialogProps) {
  const { reloadCandidate } = useApp();
  return (
    <ReasonDialog
      title={`Mark the Offer to ${candidate.name} as Declined?`}
      note="This cannot be undone."
      optional
      destructive
      submitLabel="Mark as Declined"
      done="Offer marked as declined"
      onSave={async (reason, id) => {
        await saveOfferAnswer(id, candidate.id, { answer: "rejected", reason: reason || null });
        await reloadCandidate(candidate.id);
      }}
    />
  );
}

export function JoiningDateDialog({ candidate }: OfferDialogProps) {
  const { reloadCandidate } = useApp();
  return (
    <DateDialog
      title={`Joining Date for ${candidate.name}`}
      label="Joining Date"
      start={candidate.joiningOn ?? ""}
      needed
      submitLabel="Save Date"
      done={(day) => `Joins on ${formatDay(day)}`}
      onSave={async (day, id) => {
        await saveJoining(id, candidate.id, { result: "date", joining_on: day });
        await reloadCandidate(candidate.id);
      }}
    />
  );
}

export function JoinedDialog({ candidate }: OfferDialogProps) {
  const { me, reloadCandidate, openDialog } = useApp();
  const router = useRouter();
  const planned = candidate.joiningOn;
  return (
    <DateDialog
      title={`Mark ${candidate.name} as Joined?`}
      label="Joined On"
      start={planned && planned < today() ? planned : today()}
      max={today()}
      needed
      submitLabel="Mark as Joined"
      done={() => `${candidate.name} joined`}
      onSave={async (day, id) => {
        await saveJoining(id, candidate.id, { result: "joined", joining_on: day });
        await reloadCandidate(candidate.id);
      }}
      // after this dialog has closed
      onDone={() => {
        // after onboarding they already have an account
        if (!can(me, "people.create") || candidate.hasEmployee || candidate.onboarding) return;
        openDialog(
          <Dialog
            title={`Create an Employee Account for ${candidate.name}?`}
            note="Their name, job title, joining date and contact details are filled in. You add the company email and the team."
          >
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => openDialog(null)}>Later</Button>
              <Button
                variant="primary"
                onClick={() => {
                  openDialog(null);
                  router.push(newEmployeeHref(candidate.id));
                }}
              >
                Create Account
              </Button>
            </div>
          </Dialog>,
        );
      }}
    />
  );
}

export function DidNotJoinDialog({ candidate }: OfferDialogProps) {
  const { reloadCandidate } = useApp();
  return (
    <ReasonDialog
      title={`Mark ${candidate.name} as a No-Show?`}
      note="They accepted the offer but did not join. This cannot be undone."
      optional
      destructive
      submitLabel="Mark as No-Show"
      done="Marked as a no-show"
      onSave={async (reason, id) => {
        await saveJoining(id, candidate.id, { result: "did_not_join", reason: reason || null });
        await reloadCandidate(candidate.id);
      }}
    />
  );
}

interface DateDialogProps {
  title: string;
  label: string;
  start?: string;
  min?: string;
  max?: string;
  needed?: boolean;
  submitLabel: string;
  done: (day: string) => string;
  onSave: (day: string, requestId: string) => Promise<unknown>;
  /** Runs after it was saved and this pop-up has closed. */
  onDone?: () => void;
}

/** Pop-up that asks for one day. */
function DateDialog({ title, label, start = "", min, max, needed = false, submitLabel, done, onSave, onDone }: DateDialogProps) {
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [day, setDay] = useState(start);
  const save = () => {
    if (needed && !day) return setError("Choose a date.");
    if (day && ((min && day < min) || (max && day > max)))
      return setError(max ? "Choose today or an earlier day." : "Choose today or a later day.");
    void submit(() => onSave(day, requestId(day)), done(day)).then((saved) => saved && onDone?.());
  };
  return (
    <Dialog title={title}>
      <DialogForm submitLabel={submitLabel} error={error} busy={busy} onSubmit={save}>
        <TextField label={label} required={needed} type="date" min={min} max={max} value={day} onChange={setDay} />
      </DialogForm>
    </Dialog>
  );
}
