"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/shared/ui/logo";
import { GOOGLE_LOGIN_URL, MICROSOFT_LOGIN_URL } from "@/shared/lib/session";
import { GoogleMark } from "./google-mark";
import { MicrosoftMark } from "./microsoft-mark";

const PROVIDERS = [
  { name: "Google", url: GOOGLE_LOGIN_URL, Mark: GoogleMark },
  { name: "Microsoft", url: MICROSOFT_LOGIN_URL, Mark: MicrosoftMark },
];

/** Text for ?error=... The keys are the error codes of the backend's login. */
const ERRORS: Record<string, string> = {
  google_login_cancelled: "Sign-in was cancelled. Try again when you are ready.",
  microsoft_login_cancelled: "Sign-in was cancelled. Try again when you are ready.",
  company_account_required: "That is not a company account. Choose your Pravi account.",
  account_not_authorized: "Your account does not have access yet. Ask HR to add you.",
  invalid_login_state: "That sign-in link has expired. Please start again.",
  session_expired: "Your session has ended. Sign in again to continue.",
  google_unavailable: "Google is not responding right now. Try again in a few minutes.",
  microsoft_unavailable: "Microsoft is not responding right now. Try again in a few minutes.",
  google_login_not_configured: "Sign-in is not set up yet. Please contact your admin.",
  microsoft_login_not_configured: "Microsoft sign-in is not set up yet. Sign in with Google for now.",
};
const OTHER_ERROR = "We could not sign you in. Please try again.";

/** Text for ?notice=... */
const NOTICES: Record<string, string> = { logged_out: "You are logged out." };

/** Sign-in page. The only way in is a company Google or Microsoft account, and the account decides what someone can do. */
export function LoginPage({ error, notice }: { error?: string; notice?: string }) {
  const [opening, setOpening] = useState<string | null>(null); // the provider that is opening

  // coming back with the browser's Back button must not leave the buttons stuck
  useEffect(() => {
    const reset = () => setOpening(null);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const errorText = error ? (Object.hasOwn(ERRORS, error) ? ERRORS[error] : OTHER_ERROR) : null;
  const noticeText = !errorText && notice && Object.hasOwn(NOTICES, notice) ? NOTICES[notice] : null;

  return (
    <div className="pv-login">
      <div className="pv-login-side">
        <Chevrons />
        <p>Pravi Intranet</p>
      </div>
      <main>
        <div className="pv-login-card">
          <Logo />
          <h1>Welcome Back</h1>
          <p>Sign in with your Pravi Google or Microsoft account to open the intranet.</p>
          {errorText ? (
            <div role="alert" className="pv-login-note error">
              {errorText}
            </div>
          ) : null}
          {noticeText ? (
            <div role="status" className="pv-login-note">
              {noticeText}
            </div>
          ) : null}
          {PROVIDERS.map(({ name, url, Mark }) => (
            <button
              key={name}
              type="button"
              className="pv-signin"
              disabled={opening !== null}
              aria-busy={opening === name}
              onClick={() => {
                setOpening(name);
                window.location.assign(url);
              }}
            >
              {opening === name ? <i aria-hidden /> : <Mark />}
              {opening === name ? `Opening ${name}…` : `Sign in with ${name}`}
            </button>
          ))}
          <small>Only company accounts work here. Personal Gmail and Outlook accounts cannot sign in.</small>
          <hr />
          <small>
            <b>No access yet?</b> Ask HR to add you to the intranet.
          </small>
        </div>
      </main>
    </div>
  );
}

/** The arrow from the Pravi logo, three at a time, always moving forward. The fourth one comes in as the last one leaves. */
function Chevrons() {
  return (
    <svg viewBox="20 0 420 420" fill="none" strokeWidth="46" aria-hidden>
      <path d="M40 40 L200 210 L40 380" />
      <path d="M40 40 L200 210 L40 380" />
      <path d="M40 40 L200 210 L40 380" />
      <path d="M40 40 L200 210 L40 380" />
    </svg>
  );
}
