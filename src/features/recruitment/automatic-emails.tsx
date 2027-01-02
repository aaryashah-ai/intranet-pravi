"use client";

import Link from "next/link";
import { can } from "@/shared/lib/access";
import { Button } from "@/shared/ui/button";
import { LoadState } from "@/shared/ui/load-state";
import { Panel } from "@/shared/ui/panel";
import { Tag } from "@/shared/ui/tag";
import { loadAutomaticEmails, saveAutomaticEmail, type AutomaticEmail } from "@/shared/api/recruitment";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";

export const READERS: Record<AutomaticEmail["reader"], string> = { candidate: "Candidate", interviewer: "Interviewer", manager: "Hiring Manager", hr: "HR", admin: "Super Admin and Admins", joiner: "New Joiner" };

/** The emails that go out by themselves, one row each. */
export function AutomaticEmails() {
  const { me, run } = useApp();
  const { value: emails, error, reload } = useLoaded("automatic-emails", loadAutomaticEmails);
  if (!emails) return <LoadState error={error} onRetry={reload} />;
  const toggle = ({ key, subject, html, is_active }: AutomaticEmail) =>
    run(
      async () => {
        await saveAutomaticEmail(key, { subject, html, is_active: !is_active });
        await reload();
      },
      is_active ? "This email is no longer sent" : "This email is sent again",
    );
  return (
    <Panel
      title="Automatic Emails"
      description="Sent by themselves, about interviews, pending feedback and onboarding."
    >
      {emails.map((email) => (
        <div key={email.key} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="min-w-0 flex-1 basis-[280px]">
            <p className="flex flex-wrap items-center gap-2 text-[14px] font-medium">
              {email.name}
              <Tag>{READERS[email.reader]}</Tag>
              {email.is_custom ? <Tag>Custom Design</Tag> : null}
              {email.is_active ? null : <Tag className="text-(--st-danger)">Switched Off</Tag>}
            </p>
            <p className="mt-0.5 text-[13px] text-foreground/55">{email.subject}</p>
          </div>
          <div className="flex items-center gap-4">
            <Link href={`/recruitment/templates/${email.key}`} className="pv-link" aria-label={`${can(me, "email_templates.update") ? "Edit" : "View"} ${email.name}, ${READERS[email.reader]}`}>
              {can(me, "email_templates.update") ? "Edit" : "View"}
            </Link>
            {/* new joiners cannot sign in without this one */}
            {email.key === "onboarding_form" || !can(me, "email_templates.update") ? null : <Button onClick={() => toggle(email)}>{email.is_active ? "Switch Off" : "Switch On"}</Button>}
          </div>
        </div>
      ))}
    </Panel>
  );
}
