"use client";

import { Check } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { loadOwnForms, type OwnForms } from "@/shared/api/my-onboarding";
import { formatDate, formatMoment } from "@/shared/lib/format";
import { errorText, useApp } from "@/shared/store/app-store";
import { Logo } from "@/shared/ui/logo";
import { PracticeLabel } from "../practice";
import { OwnFormsWizard } from "./own-forms";

/** So that the page changes soon after HR has verified the forms or asked for a correction. */
const LOOK_AGAIN_MS = 5_000;

/** All that a new joiner sees of the intranet: the forms, and then that HR is checking them. */
export function JoiningPage() {
  const { me, logOut } = useApp();
  const [forms, setForms] = useState<OwnForms>();
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setForms(await loadOwnForms());
      setError("");
    } catch (problem) {
      // verified, or this browser is now signed in as somebody else: open the intranet from the start
      if (problem instanceof ApiError && problem.status === 403) window.location.reload();
      else setError(errorText(problem));
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set only after the backend has answered
    void load();
  }, [load]);

  const isOpen = forms?.status === "sent" || forms?.status === "sent_back";
  const waits = !!forms && !isOpen;
  useEffect(() => {
    if (!waits) return;
    const look = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(look, LOOK_AGAIN_MS);
    window.addEventListener("focus", look);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", look);
    };
  }, [waits, load]);

  return (
    <div className="wl">
      <header>
        <Logo alt="Pravi" />
        <span>
          {forms?.practice ? (
            <>
              <PracticeLabel />
              <a className="wl-link" href="/accounts/staging/login/">
                Switch person
              </a>
            </>
          ) : null}
          <small>{me.email}</small>
          <button type="button" className="wl-link" onClick={logOut}>
            Log out
          </button>
        </span>
      </header>
      <main data-narrow={forms ? undefined : ""}>
        {forms && isOpen ? <OwnFormsWizard key={forms.status} form={forms} onSent={() => void load()} /> : null}
        {waits ? <Pending forms={forms} email={me.email} /> : null}
        {forms ? null : (
          <p role={error ? "alert" : "status"}>
            {error || "Loading…"}{" "}
            {error ? (
              <button type="button" className="wl-link" onClick={() => void load()}>
                Try again
              </button>
            ) : null}
          </p>
        )}
      </main>
      <footer>© {new Date().getFullYear()} Pravi Research</footer>
    </div>
  );
}

function Pending({ forms, email }: { forms: OwnForms; email: string }) {
  const facts = [
    ["Role", forms.job_title],
    ["Joining date", forms.joining_on ? formatDate(forms.joining_on) : "Not fixed yet"],
    ["Company email", email],
    ["Your HR contact", forms.hr_name],
  ];
  return (
    <section className="wl-wait">
      <header>
        <h1>Verification pending</h1>
        <p>Thank you, {forms.full_name.split(" ")[0]}. HR is checking your details. This page opens the intranet as soon as they are verified.</p>
        <ol>
          <li data-done="">
            <i aria-hidden>
              <Check strokeWidth={3} />
            </i>
            <b>Details sent</b>
            {forms.submitted_at ? <small>{formatMoment(forms.submitted_at)}</small> : null}
          </li>
          <li aria-current="step">
            <i aria-hidden />
            <b>HR verifies them</b>
            <small>In progress</small>
          </li>
          <li>
            <i aria-hidden />
            <b>Intranet opens</b>
          </li>
        </ol>
      </header>
      <dl>
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
