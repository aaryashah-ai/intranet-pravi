"use client";

import { ArrowUp, Check, Mic, Square, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useAssistant, useDraft } from "./assistant-provider";
import { canDictate } from "./speech";
import { useDictation } from "./use-dictation";
import { Timer, VoiceWave } from "./voice-wave";

const LONGEST = 2000;

export function Composer() {
  const { ask, step, stop } = useAssistant();
  const [text, setText] = useDraft("question", "");
  const mic = useDictation();
  const speaking = mic.state !== "off";
  const field = useRef<HTMLTextAreaElement>(null);
  // what was typed before speaking, to go back to
  const typed = useRef("");
  // the newest words stay in sight
  useEffect(() => {
    if (speaking && field.current) field.current.scrollTop = field.current.scrollHeight;
  }, [speaking, text]);
  const toField = () => field.current?.focus({ preventScroll: true });

  const send = async () => {
    if (step !== null) return;
    const question = ((await mic.stop()) ?? text).trim();
    if (!question) return;
    ask(question);
    setText("");
  };
  const problem = mic.problem || (mic.state === "listening" && mic.silent ? noSound(mic.silent) : "");
  return (
    <>
      {problem ? <p role="alert" className="pv-ask-mic-note" data-problem>{problem}</p> : null}
      {speaking && mic.loading !== null ? (
        <p className="pv-ask-mic-note">
          <i aria-hidden style={{ "--share": mic.loading } as object} />
          Getting ready for the first time. {mic.state === "listening" ? "You can already speak." : "Your words come next."}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {mic.state === "listening" ? "Listening. Press Done when you have finished." : mic.state === "finishing" ? "Writing the last words." : ""}
      </p>
      <form
        className="pv-ask-write"
        data-speaking={speaking ? mic.state : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <textarea
          ref={field}
          rows={1}
          aria-label="Your question"
          placeholder={speaking ? "I’m listening…" : "Ask, or say what to do"}
          maxLength={LONGEST}
          value={text}
          onChange={(event) => {
            // typing takes over from speaking
            mic.cancel();
            setText(event.target.value);
          }}
          onKeyDown={(event) => {
            // while a word is composed, Enter belongs to the keyboard
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void send();
          }}
        />
        {speaking ? (
          <>
            <button
              type="button"
              className="discard"
              aria-label="Discard what I said"
              title="Discard"
              onClick={() => {
                mic.cancel();
                setText(typed.current);
                toField();
              }}
            >
              <X aria-hidden className="size-4" strokeWidth={2.2} />
            </button>
            <VoiceWave loudness={mic.loudness} />
            <Timer />
          </>
        ) : text ? (
          <button
            type="button"
            className="clear"
            aria-label="Clear the text"
            title="Clear"
            onClick={() => {
              setText("");
              toField();
            }}
          >
            <X aria-hidden className="size-4" strokeWidth={2.2} />
          </button>
        ) : null}
        {canDictate() ? (
          <button
            type="button"
            className={speaking ? "ready" : "mic"}
            aria-label={speaking ? "Done speaking" : "Speak your question"}
            title={speaking ? "Done" : "Speak your question in English. Your voice stays on this device."}
            disabled={mic.state === "finishing"}
            onClick={() => {
              if (speaking) return void mic.stop().then(toField);
              typed.current = text;
              mic.start(text, LONGEST, setText);
            }}
          >
            {speaking ? <Check aria-hidden className="size-[18px]" strokeWidth={2.4} /> : <Mic aria-hidden className="size-[18px]" strokeWidth={2} />}
          </button>
        ) : null}
        {step !== null ? (
          <button type="button" aria-label="Stop" title="Stop" onClick={stop}>
            <Square aria-hidden className="size-3.5 fill-current" />
          </button>
        ) : (
          <button type="submit" aria-label="Send" title="Send" disabled={!text.trim()}>
            <ArrowUp aria-hidden className="size-[18px]" strokeWidth={2.4} />
          </button>
        )}
      </form>
    </>
  );
}

const noSound = (microphone: string) =>
  `No sound from ${microphone}. Check that it is not muted, or choose another microphone in your browser.`;
