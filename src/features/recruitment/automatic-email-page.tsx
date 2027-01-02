"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { can } from "@/shared/lib/access";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { Field, textareaClass, TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import {
  loadAutomaticEmails, previewAutomaticEmail, saveAutomaticEmail, testAutomaticEmail, type AutomaticEmail, type EmailDraft,
} from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { useLoaded } from "@/shared/lib/use-loaded";
import { errorText, useApp } from "@/shared/store/app-store";
import { READERS } from "./automatic-emails";

/** Editor of one automatic email, with a preview beside it. */
export function AutomaticEmailPage({ emailKey }: { emailKey: string }) {
  const { value: emails, error, reload } = useLoaded("automatic-emails", loadAutomaticEmails);
  const email = emails?.find((e) => e.key === emailKey);
  if (!emails) return <LoadState error={error} onRetry={reload} />;
  if (!email) return <EmptyState title="There Is No Such Email" note="Go back to the email templates and choose one." />;
  return <Editor key={`${email.key}:${email.updated_at}`} email={email} onSaved={reload} />;
}

function Editor({ email, onSaved }: { email: AutomaticEmail; onSaved: () => Promise<void> }) {
  const { me, run } = useApp();
  const mayChange = can(me, "email_templates.update");
  const [subject, setSubject] = useState(email.subject);
  const [html, setHtml] = useState(email.html);
  const area = useRef<HTMLTextAreaElement>(null);
  const draft = { subject: subject.trim(), html: html.trim() };
  const changed = draft.subject !== email.subject.trim() || draft.html !== email.html.trim();
  const isDefault = draft.subject === email.default_subject.trim() && draft.html === email.default_html.trim();

  // closing the tab would lose a long piece of HTML
  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  const insert = (name: string) => {
    const at = area.current;
    const text = `{{${name}}}`;
    const [from, to] = at ? [at.selectionStart, at.selectionEnd] : [html.length, html.length];
    setHtml(html.slice(0, from) + text + html.slice(to));
    requestAnimationFrame(() => {
      at?.focus();
      at?.setSelectionRange(from + text.length, from + text.length);
    });
  };
  const save = () =>
    run(async () => {
      await saveAutomaticEmail(email.key, { ...draft, is_active: email.is_active });
      await onSaved();
    }, "Email saved");
  const test = () => run(() => testAutomaticEmail(email.key, draft), "A test is on its way to you", "Sending a test…");

  return (
    <>
      <Link href="/recruitment/templates" className="pv-link mb-3 inline-block text-[13px]">
        Email Templates
      </Link>
      <PageHeader
        title={`${email.name}: ${READERS[email.reader]}`}
        note={email.is_active ? "Changes apply to the next email. What was already sent stays as it is." : "This email is switched off, so nobody gets it."}
      >
        {mayChange ? (
          <>
        <Button
          disabled={isDefault}
          onClick={() => {
            setSubject(email.default_subject);
            setHtml(email.default_html);
          }}
        >
          Restore Default
        </Button>
        <Button onClick={test}>Send Test to Me</Button>
        <Button variant="primary" disabled={!changed || !draft.subject || !draft.html} onClick={save}>
          Save
        </Button>
          </>
        ) : null}
      </PageHeader>
      <fieldset className="contents" disabled={!mayChange}>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <TextField label="Subject" required value={subject} onChange={setSubject} maxLength={200} />
          <div>
            <p className="text-[13px] leading-5 font-medium">Placeholders</p>
            <p className="mb-2 text-[12.5px] text-foreground/50">Click one to put it into the HTML. It is filled in for each email.</p>
            <div className="flex flex-wrap gap-1.5">
              {email.placeholders.map(({ name, label, in_subject }) => (
                <button
                  key={name}
                  type="button"
                  title={in_subject ? `{{${name}}}` : `{{${name}}}, only in the HTML`}
                  onClick={() => insert(name)}
                  className="cursor-pointer rounded-[7px] border border-foreground/[0.12] bg-white px-2 py-1 text-[12.5px] hover:border-foreground/30"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Field label="HTML" required hint="Paste a complete design or change this one. Pictures need a public https address.">
            {(id) => (
              <textarea
                id={id}
                ref={area}
                rows={26}
                spellCheck={false}
                value={html}
                onChange={(event) => setHtml(event.target.value)}
                className={cn(textareaClass, "font-mono text-[12.5px]")}
              />
            )}
          </Field>
        </div>
        <Preview emailKey={email.key} subject={draft.subject} html={draft.html} />
      </div>
      </fieldset>
    </>
  );
}

const WIDTHS = { Computer: "100%", Phone: "375px" };

/** What the reader sees, with invented details. The frame may not run anything. */
function Preview({ emailKey, subject, html }: { emailKey: string } & EmailDraft) {
  const [page, setPage] = useState<EmailDraft>();
  const [problem, setProblem] = useState("");
  const [width, setWidth] = useState<keyof typeof WIDTHS>("Computer");
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      if (!subject || !html) return setProblem("Write a subject and the HTML.");
      try {
        const next = await previewAutomaticEmail(emailKey, { subject, html });
        if (!current) return;
        setPage(next);
        setProblem("");
      } catch (error) {
        if (current) setProblem(errorText(error));
      }
    }, 500);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [emailKey, subject, html]);

  return (
    <section aria-label="Preview" className="min-w-0 xl:sticky xl:top-20 xl:self-start">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-[13px] leading-5 font-medium">Preview with invented details</p>
        <div className="flex gap-1">
          {(Object.keys(WIDTHS) as (keyof typeof WIDTHS)[]).map((name) => (
            <Button key={name} variant={width === name ? "secondary" : "ghost"} aria-pressed={width === name} onClick={() => setWidth(name)}>
              {name}
            </Button>
          ))}
        </div>
      </div>
      <p role="alert" className="mb-2 text-[13px] text-(--st-danger) empty:hidden">
        {problem}
      </p>
      <div className="overflow-hidden rounded-[12px] border bg-white">
        <p className="border-b px-4 py-2.5 text-[13.5px] font-semibold">{page?.subject ?? "…"}</p>
        <iframe
          title="Email Preview"
          sandbox=""
          srcDoc={page?.html}
          style={{ width: WIDTHS[width] }}
          className={cn("mx-auto block h-[640px] max-w-full transition-opacity", problem && "opacity-50")}
        />
      </div>
    </section>
  );
}
