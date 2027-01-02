"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Req } from "@/shared/ui/field";
import { PhoneInput } from "@/shared/ui/phone-field";
import { isMobile, WRONG_MOBILE } from "@/shared/lib/phone";
import { ApiError } from "@/shared/api/client";
import type { Consent } from "@/shared/api/careers";
import { Turnstile } from "./turnstile";

const MAX_BYTES = 5 * 1024 * 1024;

interface ApplyFormProps {
  slug: string;
  jobTitle: string;
  consent: Consent;
  siteKey: string;
  trackingCode?: string;
}

/** Sends one application. It works without an account, so it does not go through the intranet's API client. */
async function send(slug: string, form: FormData) {
  let response: Response;
  try {
    response = await fetch(`/api/v1/careers/jobs/${encodeURIComponent(slug)}/apply/`, { method: "POST", body: form });
  } catch {
    throw new ApiError("Could not send your application. Check your connection and try again.", 0);
  }
  if (response.ok) return;
  const detail = await response.json().then((body: { detail?: unknown }) => body.detail, () => undefined);
  const says = (words: string) => typeof detail === "string" && detail.startsWith(words);
  const message =
    response.status === 413
      ? "Your resume is too large. Use a file under 5 MB."
      : says("Bot verification failed")
        ? "The security check did not pass. Wait for it to finish, then send again."
        : says("Resume content")
          ? "We could not read your resume. Use a PDF or Word file without a password."
          : typeof detail === "string" && response.status < 500
            ? `${detail.replace(/\.$/, "")}.`
            : Array.isArray(detail)
              ? "Please check your answers and try again."
              : "Something went wrong on our side. Please try again in a few minutes.";
  throw new ApiError(message, response.status);
}

export function ApplyForm({ slug, jobTitle, consent, siteKey, trackingCode }: ApplyFormProps) {
  const [token, setToken] = useState("");
  /** Goes up after each try, because the security check works once. */
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [phone, setPhone] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const resume = form.get("resume") as File;
    if (resume.size > MAX_BYTES) return setError("Your resume is too large. Use a file under 5 MB.");
    if (!isMobile(phone)) return setError(WRONG_MOBILE);
    if (!token) return setError("Wait for the security check to finish, then send again.");
    // an optional answer that was left empty is not sent at all
    if (!String(form.get("masters")).trim()) form.delete("masters");
    form.set("phone", phone);
    form.set("consent", "true");
    form.set("consent_version", consent.version);
    form.set("bot_token", token);
    if (trackingCode) form.set("tracking_code", trackingCode);
    setBusy(true);
    setError("");
    try {
      await send(slug, form);
      setSent(true);
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Something went wrong. Please try again.");
      setToken("");
      setAttempt((n) => n + 1);
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <section className="form" role="status">
        <h2>Thank You</h2>
        <p>We have your application for {jobTitle}. Our team will write to you by email.</p>
      </section>
    );
  }
  return (
    <form className="form" onSubmit={(event) => void submit(event)}>
      <h2>Apply for This Role</h2>
      <div className="fields">
        <Field label="Full name" required>
          <input name="full_name" required maxLength={200} autoComplete="name" />
        </Field>
        <Field label="Email" required>
          <input name="email" type="email" required maxLength={254} autoComplete="email" />
        </Field>
        <Field label="Phone" required>
          <PhoneInput name="phone" required autoComplete="tel-national" value={phone} onChange={setPhone} />
        </Field>
        <Field label="Current city" required>
          <input name="city" required maxLength={100} autoComplete="address-level2" />
        </Field>
        <Field label="Years of experience" required>
          <input name="experience_years" type="number" required min={0} max={60} step={0.5} />
        </Field>
        <Field label="Notice period (days)" required>
          <input name="notice_period_days" type="number" required min={0} max={365} />
        </Field>
        <Field label="Class 10 result" required>
          <input name="class_10" required maxLength={100} placeholder="88%" />
        </Field>
        <Field label="Class 12 result" required>
          <input name="class_12" required maxLength={100} placeholder="85%" />
        </Field>
        <Field label="Degree" required>
          <input name="degree" required maxLength={200} placeholder="B.Com, Mumbai University" />
        </Field>
        <Field label="Masters">
          <input name="masters" maxLength={200} />
        </Field>
        <Field label="Resume (PDF or Word, up to 5 MB)" required wide>
          <input name="resume" type="file" required accept=".pdf,.doc,.docx" />
        </Field>
      </div>
      <label className="consent">
        <input type="checkbox" required />
        <span>{consent.text}</span>
      </label>
      <Turnstile key={attempt} siteKey={siteKey} onToken={setToken} />
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
      <button type="submit" className="apply" disabled={busy}>
        {busy ? "Sending…" : "Send Application"}
      </button>
    </form>
  );
}

function Field({ label, wide = false, required, children }: { label: string; wide?: boolean; required?: boolean; children: ReactNode }) {
  return (
    <label data-wide={wide ? "" : undefined}>
      <span>
        {label}
        {required ? <Req /> : null}
      </span>
      {children}
    </label>
  );
}
