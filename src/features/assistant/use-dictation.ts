import { useCallback, useEffect, useRef, useState } from "react";
import { dictate, type Dictation } from "./speech";

/** How loud the voice was, the newest first, and when that one came. */
export interface Loudness {
  bars: number[];
  at: number;
}
/** More than fit in the widest panel. */
const KEPT = 300;

/** Speech to text for one field. The microphone closes when the field goes away. */
export function useDictation() {
  const [state, setState] = useState<"off" | "listening" | "finishing">("off");
  const [loading, setLoading] = useState<number | null>(null);
  const [silent, setSilent] = useState("");
  const [problem, setProblem] = useState("");
  // not a state: it changes 12 times a second and only the picture of the voice reads it
  const loudness = useRef<Loudness>({ bars: [], at: 0 });
  const current = useRef<Dictation | null>(null);

  const start = useCallback((before: string, longest: number, onText: (text: string) => void) => {
    if (current.current) return;
    setProblem("");
    setSilent("");
    setState("listening");
    loudness.current = { bars: [], at: 0 };
    current.current = dictate(before, longest, {
      onText,
      onLoading: setLoading,
      onSilent: setSilent,
      onLevel: (level) => {
        loudness.current = { bars: [level, ...loudness.current.bars.slice(0, KEPT - 1)], at: performance.now() };
      },
      onFinishing: () => setState("finishing"),
      onEnd: (why) => {
        current.current = null;
        setState("off");
        setProblem(why);
      },
    });
  }, []);
  /** The whole text, or null when nothing was being said. */
  const stop = useCallback(() => current.current?.stop() ?? Promise.resolve(null), []);
  const cancel = useCallback(() => current.current?.cancel(), []);
  useEffect(() => cancel, [cancel]);

  return { state, loudness, loading, silent, problem, start, stop, cancel };
}
