"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";

interface TurnstileApi {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** Cloudflare's check that a person is applying. Give it a new key to run it again: a token works once. */
export function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => setReady(true), []);

  useEffect(() => {
    if (!ready || !box.current || !window.turnstile) return;
    const { turnstile } = window;
    const id = turnstile.render(box.current, {
      sitekey: siteKey,
      // the backend accepts tokens made for this action only
      action: "recruitment_apply",
      // the form sends the token itself, and the backend refuses fields it does not know
      "response-field": false,
      callback: onToken,
      "expired-callback": () => onToken(""),
      "error-callback": () => setFailed(true),
    });
    return () => turnstile.remove(id);
  }, [ready, siteKey, onToken]);

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={load}
        onError={() => setFailed(true)}
      />
      <div ref={box} />
      {failed ? <p role="alert">The security check could not load. Turn off content blockers for this page and reload it.</p> : null}
    </>
  );
}
