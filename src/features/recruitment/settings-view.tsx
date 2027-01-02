"use client";

import { Briefcase, ShieldCheck, UserRound, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Switch } from "@/shared/ui/controls";
import { inputClass } from "@/shared/ui/field";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel, PanelRow } from "@/shared/ui/panel";
import { saveInterviewSettings, saveReviewSettings } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { errorText, useApp } from "@/shared/store/app-store";
import { personOptions } from "./dialogs/shared";
import { SettingsTabs } from "./settings-tabs";

/** Who is told, besides the interviewers, when nobody has given feedback for the hours set. usual is what switching on starts with. */
const LEVELS = [
  { key: "manager", label: "Hiring Manager", who: "The job's manager", icon: Briefcase, usual: 12 },
  { key: "hr", label: "HR Owner", who: "The job's HR person", icon: UserRound, usual: 24 },
  { key: "admin", label: "Super Admin", who: "Admins get a copy", icon: ShieldCheck, usual: 24 },
] as const;

interface StepProps {
  icon: LucideIcon;
  /** Its colour in recruitment.css. */
  kind: string;
  label: string;
  who: string;
  off?: boolean;
  htmlFor: string;
  /** When the email goes. */
  children: ReactNode;
  /** The switch, for those who can be left out. */
  toggle?: ReactNode;
}

/** One reader of the missing feedback emails, on the line from the first to hear to the last. */
function Step({ icon: Icon, kind, label, who, off = false, htmlFor, children, toggle }: StepProps) {
  return (
    <li data-kind={kind} data-off={off || undefined}>
      <i aria-hidden="true">
        <Icon />
      </i>
      <div>
        <label htmlFor={htmlFor}>{label}</label>
        <small>{who}</small>
      </div>
      <div className="fb-when">{children}</div>
      <div className="fb-switch">{toggle}</div>
    </li>
  );
}

/** Super admin settings for hiring. The leave numbers are under Leave settings. */
export function SettingsView() {
  return (
    <>
      <PageHeader title="Settings" note="A change applies from now on. What is already booked stays as it is." />
      <SettingsTabs />
      <SettingsForm />
    </>
  );
}

function SettingsForm() {
  const { data, toast, reload } = useApp();
  const { config } = data;
  const saved = {
    reminderTime: config.reminderTime,
    reviewHours: config.reviewHours,
    feedback: config.feedbackHours,
  };
  type Draft = typeof saved;
  const [draft, setDraft] = useState(saved);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const wrongHours = !(draft.reviewHours >= 1);
  const wrongAfter = (hours: number | null) => hours !== null && !(hours >= 1 && hours <= 720);
  const invalid = [wrongHours, !draft.reminderTime, ...LEVELS.map(({ key }) => wrongAfter(draft.feedback[key]))].filter(Boolean).length;

  const onSave = async (next: Draft) => {
    try {
      // the feedback hours are an object, so they are compared by what is in it
      const changed = (keys: (keyof Draft)[]) => keys.some((key) => JSON.stringify(next[key]) !== JSON.stringify(saved[key]));
      if (changed(["reviewHours", "feedback"])) await saveReviewSettings(next.reviewHours, next.feedback);
      if (changed(["reminderTime"])) await saveInterviewSettings({ rounds: config.rounds, reminderTime: next.reminderTime });
      await reload();
    } catch (problem) {
      toast(errorText(problem), { kind: "error" });
      throw problem;
    }
  };
  const { state, save } = useDraft(saved, draft, onSave);

  return (
    <>
      <div className="pv-columns">
        <div>
          <Panel title="Resume Reviews">
            <PanelRow label="Review Time Limit" description="For each resume." htmlFor="reviewHours">
              <span className="flex items-center gap-2 text-[13px] text-foreground/55">
                <input
                  id="reviewHours"
                  type="number"
                  min={1}
                  value={Number.isNaN(draft.reviewHours) ? "" : draft.reviewHours}
                  className={cn(inputClass(wrongHours), "w-20 text-right")}
                  onChange={(event) => set("reviewHours", event.target.value === "" ? NaN : Math.floor(Number(event.target.value)))}
                />
                <span className="w-9">hours</span>
              </span>
            </PanelRow>
          </Panel>
          <Panel title="Who Can Review and Interview" footer="Open a person under IAM Permissions to change what they can do.">
            <PanelRow label="Review Resumes" description={data.reviewers.length ? personOptions(data.reviewers).map((p) => p.label).join(", ") : "None yet"}>
              <Link href="/people" className="pv-link">
                Change
              </Link>
            </PanelRow>
            <PanelRow
              label="Interview Candidates"
              description={data.interviewers.length ? personOptions(data.interviewers.map((p) => p.id)).map((p) => p.label).join(", ") : "None yet"}
            >
              <Link href="/people" className="pv-link">
                Change
              </Link>
            </PanelRow>
          </Panel>
        </div>
        <div>
          <Panel title="Missing Feedback Emails" footer="Sent on working days, from the interviewers' reminder time.">
            <ol className="fb">
              <Step
                icon={Users}
                kind="interviewer"
                label="Interviewers"
                who={config.rounds.length ? "Reminded every working day" : "Set up the interview rounds first"}
                htmlFor="remind"
              >
                at
                <input
                  id="remind"
                  type="time"
                  disabled={!config.rounds.length}
                  value={draft.reminderTime}
                  onChange={(event) => set("reminderTime", event.target.value)}
                  className={cn(inputClass(!draft.reminderTime), "w-[118px]")}
                />
              </Step>
              {LEVELS.map(({ key, label, who, icon, usual }) => {
                const hours = draft.feedback[key];
                // null is switched off, and NaN an emptied box that is still being filled in
                const put = (value: number | null) => set("feedback", { ...draft.feedback, [key]: value });
                return (
                  <Step
                    key={key}
                    icon={icon}
                    kind={key}
                    label={label}
                    who={who}
                    off={hours === null}
                    htmlFor={`after-${key}`}
                    toggle={<Switch label={`Email the ${label}`} checked={hours !== null} onChange={(on) => put(on ? (saved.feedback[key] ?? usual) : null)} />}
                  >
                    {hours === null ? (
                      "Off"
                    ) : (
                      <>
                        after
                        <span className="fb-hours">
                          <input
                            id={`after-${key}`}
                            type="number"
                            min={1}
                            max={720}
                            value={Number.isNaN(hours) ? "" : hours}
                            className={cn(inputClass(wrongAfter(hours)), "w-[108px]")}
                            onChange={(event) => put(event.target.value === "" ? NaN : Math.floor(Number(event.target.value)))}
                          />
                          <span aria-hidden="true">hours</span>
                        </span>
                      </>
                    )}
                  </Step>
                );
              })}
            </ol>
          </Panel>
        </div>
      </div>
      <SaveBar state={state} invalid={invalid} noun="setting" onSave={save} onDiscard={() => setDraft(saved)} />
    </>
  );
}
