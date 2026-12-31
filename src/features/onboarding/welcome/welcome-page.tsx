"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/shared/api/client";
import { loadWelcome, showPassword, type Welcome } from "@/shared/api/welcome";
import { formatDate } from "@/shared/lib/format";
import { Logo } from "@/shared/ui/logo";
import { PracticeLabel } from "../practice";

const messageOf = (problem: unknown) => (problem instanceof ApiError ? problem.message : "Something went wrong. Please reload the page.");

type View = { name: "loading" } | { name: "account"; person: Welcome } | { name: "end"; title: string; text: string };

/** The page behind the link in the first email: the company account and how to sign in. */
export function WelcomePage() {
  const [view, setView] = useState<View>({ name: "loading" });
  const [link, setLink] = useState("");

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const key = window.location.hash.slice(1);
    void (async () => {
      if (!key) return setView({ name: "end", title: "This link is not complete", text: "Please open the button in your email from Pravi again." });
      setLink(key);
      try {
        setView({ name: "account", person: await loadWelcome(key) });
      } catch (problem) {
        setView({ name: "end", title: "This did not work", text: messageOf(problem) });
      }
    })();
  }, []);

  const person = view.name === "account" ? view.person : null;
  return (
    <div className="wl">
      <header>
        <Logo alt="Pravi" />
        <span>{person?.practice ? <PracticeLabel /> : null}</span>
      </header>
      <main data-narrow="">
        {view.name === "loading" ? <p role="status">Loading…</p> : null}
        {view.name === "end" ? (
          <Card title={view.title}>
            <p className="lead">{view.text}</p>
          </Card>
        ) : null}
        {person ? <Account person={person} link={link} /> : null}
      </main>
      <footer>© {new Date().getFullYear()} Pravi Research</footer>
    </div>
  );
}

function Card({ title, done = false, children }: { title: string; done?: boolean; children: ReactNode }) {
  return (
    <section className="wl-card">
      {done ? (
        <i className="wl-done" aria-hidden>
          <Check strokeWidth={2.4} />
        </i>
      ) : null}
      <h1>{title}</h1>
      {children}
    </section>
  );
}

/* ---------- the account ---------- */
function Account({ person, link }: { person: Welcome; link: string }) {
  /** undefined until they asked for it, null when it was shown before. */
  const [password, setPassword] = useState<string | null>();
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const show = async () => {
    try {
      setPassword((await showPassword(link)).password);
    } catch (problem) {
      setError(messageOf(problem));
    }
  };
  return (
    <Card done title={`Welcome, ${person.full_name.split(" ")[0]}`}>
      <p className="lead">This is your company account. Sign in with it to fill in your onboarding forms.</p>
      <dl className="wl-cred">
        <div>
          <dt>Company email</dt>
          <dd>{person.company_email}</dd>
        </div>
        <div>
          <dt>First password</dt>
          <dd>
            {person.by_hand ? (
              <span>Ask {person.hr_name} for it</span>
            ) : password ? (
              <>
                <code>{password}</code>
                <button type="button" className="wl-link" onClick={() => void navigator.clipboard.writeText(password).then(() => setCopied(true))}>
                  {copied ? "Copied" : "Copy"}
                </button>
              </>
            ) : password === null ? (
              <span>Already shown. Ask {person.hr_name} for a new one</span>
            ) : (
              <button type="button" className="wl-btn s" onClick={() => void show()}>
                Show once
              </button>
            )}
          </dd>
        </div>
      </dl>
      <p role="alert" className="wl-err">
        {error}
      </p>
      <ol className="wl-how">
        <li>
          <span>
            <b>Sign in to Google</b>
            {password ? "Copy the password now, it is shown only once. " : ""}Google asks you to choose your own.
          </span>
          <a className="wl-btn" href="https://accounts.google.com/" target="_blank" rel="noreferrer">
            Google
          </a>
        </li>
        <li>
          <span>
            <b>Open the intranet</b>
            Fill in your details and documents by {formatDate(person.due_on)}.
          </span>
          {/* a full load, because nobody is signed in on this page */}
          <a className="wl-btn go" href={person.practice ? "/accounts/staging/login/" : "/login"}>
            Open the intranet
          </a>
        </li>
      </ol>
      {person.practice ? (
        <p className="wl-practice">
          <PracticeLabel />
          <span>There is no Google account, so step 1 cannot be tried. In step 2, choose {person.full_name} from the list.</span>
        </p>
      ) : null}
    </Card>
  );
}
