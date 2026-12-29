"use client";

import { useState } from "react";
import { timeOf } from "@/shared/lib/format";

const LETTER_DELAY = 0.045;

function partOfDay() {
  const hour = Number(timeOf(new Date().toISOString()).slice(0, 2));
  return hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
}

/** Greeting that writes itself in letter by letter. Click to play it again. */
export function Greeting({ name }: { name: string }) {
  const [plays, setPlays] = useState(0);
  const [part] = useState(partOfDay);
  const words = ["Good", `${part},`, name];
  let index = 0;

  return (
    <>
      <h1 className="sr-only">Good {part}, {name}</h1>
      <div key={`${name}-${plays}`} className="pv-hello" aria-hidden onClick={() => setPlays(plays + 1)}>
        {words.map((word, w) => {
          const isName = w === words.length - 1;
          return (
            <span key={w} className={isName ? "w name" : "w"}>
              {[...word].map((letter, i) => {
                const delay = index++ * LETTER_DELAY;
                return (
                  <span
                    key={i}
                    className="c"
                    style={{ animationDelay: isName ? `${delay}s,${delay + 0.9}s` : `${delay}s` }}
                  >
                    {letter}
                  </span>
                );
              })}
            </span>
          );
        })}
        <svg viewBox="0 0 24 24" className="pv-sun">
          <g stroke="var(--orange)" strokeWidth="2" strokeLinecap="round">
            <path d="M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
          </g>
          <circle cx="12" cy="12" r="5" fill="var(--orange)" />
        </svg>
      </div>
    </>
  );
}
