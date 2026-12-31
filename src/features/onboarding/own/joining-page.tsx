"use client";

import { Check, Hourglass } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { loadOwnForms, type OwnForms } from "@/shared/api/my-onboarding";
import { formatMoment } from "@/shared/lib/format";
import { errorText, useApp } from "@/shared/store/app-store";
import { Logo } from "@/shared/ui/logo";
import { PracticeLabel } from "../practice";
import { OwnFormsWizard } from "./own-forms";

const LOOK_AGAIN_MS = 15_000;

/** All that a new joiner sees of the intranet: the two forms, and then that HR is checking them. */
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
      <main data-narrow={isOpen ? undefined : ""}>
        {forms && isOpen ? <OwnFormsWizard key={forms.status} form={forms} onSent={() => void load()} /> : null}
        {waits ? <Pending forms={forms} /> : null}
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

function Pending({ forms }: { forms: OwnForms }) {
  return (
    <section className="wl-card">
      <i className="wl-done" data-wait="" aria-hidden>
        <Hourglass strokeWidth={2} />
      </i>
      <h1>Verification pending</h1>
      <p className="lead">HR is checking your forms. The intranet opens here as soon as they are verified.</p>
      <ul className="wl-track">
        <li data-done="">
          <Check aria-hidden strokeWidth={2.6} />
          <span>
            Forms sent
            {forms.submitted_at ? <small>{formatMoment(forms.submitted_at)}</small> : null}
          </span>
        </li>
        <li aria-current="step">
          <i aria-hidden />
          <span>Verification by HR</span>
        </li>
        <li>
          <i aria-hidden />
          <span>Your intranet opens</span>
        </li>
      </ul>
    </section>
  );
}
