"use client";

import { ArrowUp, Square } from "lucide-react";
import { useState } from "react";
import { useAssistant } from "./assistant-provider";

const LONGEST = 2000;

export function Composer() {
  const { ask, step, stop } = useAssistant();
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim() || step !== null) return;
    ask(text.trim());
    setText("");
  };
  return (
    <form
      className="pv-ask-write"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <textarea
        rows={1}
        aria-label="Your question"
        placeholder="Ask, or say what you want to do"
        maxLength={LONGEST}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // while a word is composed, Enter belongs to the keyboard
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          send();
        }}
      />
      {step !== null ? (
        <button type="button" aria-label="Stop" onClick={stop}>
          <Square aria-hidden className="size-3.5 fill-current" />
        </button>
      ) : (
        <button type="submit" aria-label="Send" disabled={!text.trim()}>
          <ArrowUp aria-hidden className="size-4" strokeWidth={2.4} />
        </button>
      )}
    </form>
  );
}
