import { folder } from "./speech-files.json";
import type { FromWorker, ToWorker, Word } from "./speech-worker";

/** Microphones are only there on https and localhost. */
export const canDictate = () =>
  typeof window !== "undefined" &&
  !!navigator.mediaDevices &&
  "AudioWorkletNode" in window &&
  "DecompressionStream" in window &&
  "caches" in window;

export interface Dictation {
  /** Closes the microphone and answers with the whole text, once the last words are in it. */
  stop: () => Promise<string>;
  /** Closes the microphone and leaves the text as it is now. */
  cancel: () => void;
}

interface Listener {
  onText: (text: string) => void;
  /** How much of the speech model is here, from 0 to 1. Null when it can be used. */
  onLoading: (share: number | null) => void;
  /** The name of a microphone that gives no sound, or nothing once it does. */
  onSilent: (microphone: string) => void;
  /** How loud the voice is now, from 0 to 1. */
  onLevel: (level: number) => void;
  /** The microphone is closed and the last words are on their way. */
  onFinishing: () => void;
  onEnd: (problem: string) => void;
}

// The model takes a moment to load and about 120 MB, so there is one, and it stays until the page is closed
let worker: Worker | null = null;
let loading: number | null = 0;
let lastId = 0;

function startWorker() {
  if (worker) return worker;
  const started = new Worker(new URL("./speech-worker.ts", import.meta.url), { type: "module" });
  worker = started;
  loading = 0;
  started.addEventListener("message", ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === "progress") loading = data.share;
    else if (data.type === "ready") loading = null;
    else if (data.type === "failed") forget(started);
  });
  started.addEventListener("error", () => forget(started));
  started.postMessage({ type: "load", folder: `/speech/${folder}/` } satisfies ToWorker);
  return started;
}

/** After a problem the next try starts from the beginning. */
function forget(broken: Worker) {
  broken.terminate();
  if (worker === broken) worker = null;
}

/** Writes what is said behind the text that is already there, and corrects its last words while it hears more. */
export function dictate(before: string, longest: number, { onText, onLoading, onSilent, onLevel, onFinishing, onEnd }: Listener): Dictation {
  const id = ++lastId;
  const speech = startWorker();
  const tell = (message: ToWorker, transfer: Transferable[] = []) => speech.postMessage(message, transfer);
  const start = before && !/\s$/.test(before) ? `${before} ` : before;
  let text = before;
  let words: Word[] = [];
  let mic: Pick<Microphone, "close"> | null = null;
  let state: "listening" | "finishing" | "over" = "listening";
  let answer: (text: string) => void = () => {};
  const whole = new Promise<string>((resolve) => (answer = resolve));

  const end = (problem = "") => {
    if (state === "over") return;
    state = "over";
    mic?.close();
    speech.removeEventListener("message", onMessage);
    speech.removeEventListener("error", onBroken);
    answer(text);
    onEnd(problem);
  };
  const stop = () => {
    if (state === "listening") {
      state = "finishing";
      mic?.close();
      tell({ type: "finish", id });
      onFinishing();
    }
    return whole;
  };
  const onBroken = () => end("Speech to text stopped. Try again.");
  const onMessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === "progress") onLoading(data.share);
    else if (data.type === "ready") onLoading(null);
    else if (data.type === "failed") {
      console.error("Speech to text:", data.reason);
      onBroken();
    } else if (data.id !== id) return;
    else if (data.type === "finished") end();
    else {
      let guess: Word[] = [];
      for (const heard of data.heard) {
        if (heard.type === "commit") words = [...words, ...heard.words];
        else if (heard.type === "replace") words = heard.words;
        if (heard.type !== "eou") guess = heard.type === "partial" ? [...heard.open, ...heard.tail] : [];
      }
      if (!data.heard.some((heard) => heard.type !== "eou")) return;
      const said = written([...words, ...guess]);
      if (!said && text === before) return;
      const next = said ? start + said : before;
      text = next.slice(0, longest);
      onText(text);
      if (next.length >= longest) void stop();
    }
  };
  speech.addEventListener("message", onMessage);
  speech.addEventListener("error", onBroken);
  onLoading(loading);
  tell({ type: "start", id });
  const loudness = meter(onLevel);
  listen(
    (samples) => {
      if (state !== "listening") return;
      loudness(samples);
      tell({ type: "audio", id, samples }, [samples.buffer]);
    },
    onSilent,
    () => void stop(),
  ).then(
    (opened) => {
      if (state === "listening") mic = opened;
      else opened.close();
    },
    (problem: unknown) => {
      tell({ type: "cancel", id });
      end(whyNot(problem));
    },
  );
  return {
    stop,
    cancel: () => {
      if (state === "over") return;
      tell({ type: "cancel", id });
      end();
    },
  };
}

/**
 * How loud every two pieces of sound are, so each 80 milliseconds. Measured against the loudest so far, so that a quiet
 * microphone moves the bars as much as a loud one.
 */
function meter(onLevel: (level: number) => void) {
  let loudest = 0.02;
  let before: number | null = null;
  return (samples: Float32Array) => {
    const now = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
    if (before === null) {
      before = now;
      return;
    }
    const both = Math.max(before, now);
    before = null;
    loudest = Math.max(both, loudest * 0.996, 0.02);
    onLevel(Math.max(0, (both / loudest) ** 0.8 - 0.1) / 0.9);
  };
}

const written = (words: Word[]) =>
  words.reduce((text, { text: word, join }) => text + (text && !join && !/\s$/.test(text) && !/^\s/.test(word) ? " " : "") + word, "");

function whyNot(problem: unknown) {
  const name = problem instanceof DOMException ? problem.name : "";
  if (name === "NotAllowedError") return "The microphone is blocked. Allow it for this site in your browser, then try again.";
  if (name === "NotFoundError") return "No microphone was found. Connect one, then try again.";
  if (name === "NotReadableError") return "Another program is using the microphone. Close it there, then try again.";
  console.error("Microphone:", problem);
  return "The microphone did not start. Try again.";
}

interface Microphone {
  name: string;
  close: () => void;
}

/** Below this there is no sound at all: even a quiet room is louder. */
const SILENCE = 0.001;
/** Remembers that the microphone of this computer needs the browser's clean-up. */
const NEEDS_CLEANUP = "pravi.mic-cleanup";

function needsCleanup() {
  try {
    return localStorage.getItem(NEEDS_CLEANUP) === "1";
  } catch {
    return false;
  }
}

/**
 * The model learned from sound as it is, so that is tried first. Some microphones then give only silence. They are opened
 * again with the browser's clean-up, as in a call.
 */
async function listen(
  onSamples: (samples: Float32Array<ArrayBuffer>) => void,
  onSilent: (microphone: string) => void,
  onUnplugged: () => void,
): Promise<Pick<Microphone, "close">> {
  let cleanup = needsCleanup();
  let closed = false;
  let switching = false;
  let heard = false;
  let silent = 0;
  let mic: Microphone | null = null;

  const hear = (samples: Float32Array<ArrayBuffer>) => {
    if (closed || switching) return;
    if (!heard) {
      if (samples.some((sample) => Math.abs(sample) >= SILENCE)) {
        heard = true;
        onSilent("");
        if (cleanup) {
          try {
            localStorage.setItem(NEEDS_CLEANUP, "1");
          } catch {}
        }
      } else {
        silent += samples.length / 16000;
        if (!cleanup && silent >= 1) void change();
        else if (cleanup && silent >= 4) onSilent(mic?.name || "your microphone");
      }
    }
    onSamples(samples);
  };
  const change = async () => {
    switching = true;
    cleanup = true;
    silent = 0;
    mic?.close();
    try {
      const next = await openMicrophone(true, hear, onUnplugged);
      if (closed) next.close();
      else mic = next;
    } catch (problem) {
      console.error("Microphone:", problem);
      if (!closed) onSilent(mic?.name || "your microphone");
    }
    switching = false;
  };
  mic = await openMicrophone(cleanup, hear, onUnplugged);
  return {
    close: () => {
      closed = true;
      mic?.close();
    },
  };
}

async function openMicrophone(
  cleanup: boolean,
  onSamples: (samples: Float32Array<ArrayBuffer>) => void,
  onUnplugged: () => void,
): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: cleanup, noiseSuppression: cleanup, autoGainControl: cleanup },
  });
  const context = new AudioContext();
  const close = () => {
    for (const track of stream.getTracks()) track.stop();
    if (context.state !== "closed") void context.close();
  };
  try {
    await context.audioWorklet.addModule(new URL("./speech-mic.js", import.meta.url));
    const node = new AudioWorkletNode(context, "mic");
    node.port.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => onSamples(data);
    context.createMediaStreamSource(stream).connect(node);
    for (const track of stream.getTracks()) track.onended = onUnplugged;
    await context.resume();
    return { name: stream.getAudioTracks()[0]?.label ?? "", close };
  } catch (problem) {
    close();
    throw problem;
  }
}
