"use client";

import Link from "next/link";
import { useState } from "react";
import { Switch } from "@/shared/ui/controls";
import { inputClass } from "@/shared/ui/field";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel, PanelRow } from "@/shared/ui/panel";
import { Select } from "@/shared/ui/select";
import { loadPolicy, savePolicy, type LeavePolicy } from "@/shared/api/leave";
import { saveInterviewSettings, saveReviewSettings } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { useLoaded } from "@/shared/lib/use-loaded";
import { errorText, useApp } from "@/shared/store/app-store";
import { chosen, NOBODY, orNobody, personOptions } from "./dialogs/shared";
import { SettingsTabs } from "./settings-tabs";

/** Super admin settings for hiring and leave. */
export function SettingsView() {
  const { value: policy, error, reload } = useLoaded("policy", loadPolicy);
  return (
    <>
      <PageHeader title="Settings" note="A change applies from now on. What is already booked or credited stays as it is." />
      <SettingsTabs />
      {policy ? <SettingsForm policy={policy} onSaved={reload} /> : <LoadState error={error} onRetry={reload} />}
    </>
  );
}

function SettingsForm({ policy, onSaved }: { policy: LeavePolicy; onSaved: () => Promise<void> }) {
  const { data, toast, reload } = useApp();
  const { config } = data;
  const saved = {
    screeningCall: config.screeningCall,
    reminderTime: config.reminderTime,
    mainReviewerId: config.mainReviewerId,
    helperReviewerId: config.helperReviewerId,
    reviewHours: config.reviewHours,
    ...policy,
  };
  type Draft = typeof saved;
  const [draft, setDraft] = useState(saved);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  type NumberKey = "reviewHours" | keyof LeavePolicy;
  const isInvalid: Record<NumberKey, boolean> = {
    leave_days_per_quarter: !(draft.leave_days_per_quarter >= 0 && draft.leave_days_per_quarter <= 92),
    escalate_after_days: !(draft.escalate_after_days >= 1 && draft.escalate_after_days <= 60),
    leave_carry_limit: !(draft.leave_carry_limit >= 0 && draft.leave_carry_limit <= 366),
    reviewHours: !(draft.reviewHours >= 1),
  };
  const sameReviewer = !!draft.helperReviewerId && draft.helperReviewerId === draft.mainReviewerId;
  const invalid = [
    ...Object.values(isInvalid),
    !draft.reminderTime,
    sameReviewer,
    !!draft.helperReviewerId && !draft.mainReviewerId,
  ].filter(Boolean).length;

  const onSave = async (next: Draft) => {
    try {
      const changed = (keys: (keyof Draft)[]) => keys.some((key) => next[key] !== saved[key]);
      if (changed(["screeningCall", "mainReviewerId", "helperReviewerId", "reviewHours"])) {
        await saveReviewSettings({ ...config, ...next });
      }
      if (changed(["reminderTime"])) await saveInterviewSettings({ rounds: config.rounds, reminderTime: next.reminderTime });
      if (changed(["leave_days_per_quarter", "leave_carry_limit", "escalate_after_days"])) {
        const { leave_days_per_quarter, leave_carry_limit, escalate_after_days } = next;
        await savePolicy({ leave_days_per_quarter, leave_carry_limit, escalate_after_days });
      }
      await Promise.all([reload(), onSaved()]);
    } catch (problem) {
      toast(errorText(problem), { durationMs: 7000 });
      throw problem;
    }
  };
  const { state, save } = useDraft(saved, draft, onSave);

  const numberRow = (key: NumberKey, label: string, description: string, unit: string) => (
    <PanelRow label={label} description={description} htmlFor={key}>
      <span className="flex items-center gap-2 text-[13px] text-foreground/55">
        <input
          id={key}
          type="number"
          min={0}
          value={Number.isNaN(draft[key]) ? "" : draft[key]}
          className={cn(inputClass(isInvalid[key]), "w-20 text-right")}
          onChange={(event) => set(key, event.target.value === "" ? NaN : Math.floor(Number(event.target.value)))}
        />
        <span className="w-9">{unit}</span>
      </span>
    </PanelRow>
  );
  const reviewerRow = (key: "mainReviewerId" | "helperReviewerId", label: string, description: string) => (
    <PanelRow label={label} description={description} htmlFor={key}>
      <div className="w-[190px]">
        <Select
          id={key}
          label={label}
          value={draft[key] ?? NOBODY}
          options={[orNobody("Not set"), ...personOptions(data.reviewers)]}
          onChange={(id) => set(key, chosen(id))}
        />
      </div>
    </PanelRow>
  );

  return (
    <>
      <div className="pv-columns">
        <div>
          <Panel title="Resume reviews">
            {reviewerRow("mainReviewerId", "Main reviewer", "Gets every new application straight away.")}
            {reviewerRow("helperReviewerId", "Helper reviewer", sameReviewer ? "Choose someone else than the main reviewer." : "Shares resumes when you split them.")}
            {numberRow("reviewHours", "Review time limit", "For each resume.", "hours")}
          </Panel>
          <Panel title="Who can review and interview" footer="Open a person under IAM Permissions to change what they can do.">
            <PanelRow label="Review resumes" description={data.reviewers.length ? personOptions(data.reviewers).map((p) => p.label).join(", ") : "Nobody yet"}>
              <Link href="/people" className="pv-link">
                Change
              </Link>
            </PanelRow>
            <PanelRow
              label="Interview candidates"
              description={data.interviewers.length ? personOptions(data.interviewers.map((p) => p.id)).map((p) => p.label).join(", ") : "Nobody yet"}
            >
              <Link href="/people" className="pv-link">
                Change
              </Link>
            </PanelRow>
          </Panel>
        </div>
        <div>
          <Panel title="Hiring">
            <PanelRow label="Screening call" description="HR calls shortlisted candidates before interviews.">
              <Switch label="Screening call" checked={draft.screeningCall} onChange={(on) => set("screeningCall", on)} />
            </PanelRow>
            <PanelRow
              label="Feedback reminder"
              description={config.rounds.length ? "Sent on working days, IST." : "Set up the interview rounds first."}
              htmlFor="remind"
            >
              <input
                id="remind"
                type="time"
                disabled={!config.rounds.length}
                value={draft.reminderTime}
                onChange={(event) => set("reminderTime", event.target.value)}
                className={cn(inputClass(!draft.reminderTime), "w-32")}
              />
            </PanelRow>
          </Panel>
          <Panel title="Leave">
            {numberRow("leave_days_per_quarter", "Leave days a quarter", "One balance for everyone.", "days")}
            {numberRow("leave_carry_limit", "Carry forward limit", "Most days that move into the next year.", "days")}
            {numberRow("escalate_after_days", "Move up after", "Working days a manager has before it goes to HR.", "days")}
          </Panel>
        </div>
      </div>
      <SaveBar state={state} invalid={invalid} noun="setting" onSave={save} onDiscard={() => setDraft(saved)} />
    </>
  );
}
