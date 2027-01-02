/**
 * Speech to text in its own thread, so the page stays smooth. Sound comes in, words go out, and nothing leaves the computer.
 * The recognition is TinyASR in WebAssembly. The calls follow its own web page (web/index.html), Apache 2.0.
 */
export interface Word {
  text: string;
  /** Belongs to the word before it, without a space. */
  join?: boolean;
}
export type Heard =
  | { type: "commit" | "replace"; words: Word[] }
  | { type: "partial"; open: Word[]; tail: Word[] }
  | { type: "eou" };
export type ToWorker =
  | { type: "load"; folder: string }
  | { type: "start" | "finish" | "cancel"; id: number }
  | { type: "audio"; id: number; samples: Float32Array<ArrayBuffer> };
export type FromWorker =
  | { type: "progress"; share: number }
  | { type: "ready" }
  | { type: "heard"; id: number; heard: Heard[] }
  | { type: "finished"; id: number }
  | { type: "failed"; reason: string };

interface Engine {
  memory: WebAssembly.Memory;
  tinyasr_alloc(size: number): number;
  tinyasr_dealloc(at: number, size: number): void;
  tinyasr_load(model: number, modelSize: number, voice: number, voiceSize: number, error: number, errorSize: number): number;
  tinyasr_clock(): number;
  tinyasr_session_new(
    model: number, language: number, clock: number, beam: number, options: number, error: number, errorSize: number,
  ): number;
  tinyasr_session_push(session: number, samples: number, count: number): number;
  tinyasr_session_finish(session: number): number;
  tinyasr_session_free(session: number): void;
}

const MODEL = "en-ru-uk.tzf.gz";
const MODEL_SIZE = 33_400_935;
const ERROR_SIZE = 512;
/** The quickest way to search for words, as on TinyASR's own page. */
const BEAM = 1;

let engine: Engine;
let model = 0;
let session = { id: 0, at: 0 };

const send = (message: FromWorker) => postMessage(message);

/** Kept by the browser after the first time. Its ordinary cache can refuse a file this big. */
async function get(folder: string, name: string, onShare?: (share: number) => void) {
  const url = new URL(folder + name, self.location.origin).href;
  const cache = await caches.open(`speech-${folder}`).catch(() => null);
  const kept = await cache?.match(url);
  if (kept) return kept.arrayBuffer();
  const answer = await fetch(url);
  if (!answer.ok || !answer.body) throw new Error(`${name}: HTTP ${answer.status}`);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = answer.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    onShare?.(Math.min(1, size / MODEL_SIZE));
  }
  const file = new Blob(parts);
  await cache?.put(url, new Response(file)).catch(() => {});
  return file.arrayBuffer();
}

async function unzip(file: ArrayBuffer) {
  const [first, second] = new Uint8Array(file, 0, 2);
  // a server may have unpacked it already
  if (first !== 0x1f || second !== 0x8b) return file;
  return new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

function read(at: number) {
  const memory = new Uint8Array(engine.memory.buffer);
  return new TextDecoder().decode(memory.slice(at, memory.indexOf(0, at)));
}

/** Lends the engine a copy of these bytes for one call. */
function lend<T>(bytes: Uint8Array, call: (at: number, size: number) => T) {
  const at = engine.tinyasr_alloc(bytes.length);
  new Uint8Array(engine.memory.buffer).set(bytes, at);
  try {
    return call(at, bytes.length);
  } finally {
    engine.tinyasr_dealloc(at, bytes.length);
  }
}

/** For calls that answer 0 and write down why when they fail. */
function must(make: (error: number) => number) {
  return lend(new Uint8Array(ERROR_SIZE), (error) => {
    const made = make(error);
    if (!made) throw new Error(read(error) || "speech to text did not start");
    return made;
  });
}

async function load(folder: string) {
  for (const name of await caches.keys().catch(() => [])) {
    if (name.startsWith("speech-") && name !== `speech-${folder}`) await caches.delete(name);
  }
  // the faster version, where the browser can run it
  let code = await get(folder, "tinyasr-relaxed.wasm");
  if (!WebAssembly.validate(code)) code = await get(folder, "tinyasr.wasm");
  const voice = new Uint8Array(await unzip(await get(folder, "silero_vad.onnx.gz")));
  const english = new Uint8Array(await unzip(await get(folder, MODEL, (share) => send({ type: "progress", share }))));
  const { instance } = await WebAssembly.instantiate(code, { env: { now: () => performance.now() / 1000 } });
  engine = instance.exports as unknown as Engine;
  model = lend(english, (at, size) =>
    lend(voice, (voiceAt, voiceSize) => must((error) => engine.tinyasr_load(at, size, voiceAt, voiceSize, error, ERROR_SIZE))),
  );
  send({ type: "ready" });
}

function drop() {
  if (session.at) engine.tinyasr_session_free(session.at);
  session = { id: 0, at: 0 };
}

async function handle(message: ToWorker) {
  if (message.type === "load") return load(message.folder);
  if (message.type === "start") {
    drop();
    const at = lend(new TextEncoder().encode("en\0"), (language) =>
      must((error) => engine.tinyasr_session_new(model, language, engine.tinyasr_clock(), BEAM, 0, error, ERROR_SIZE)),
    );
    session = { id: message.id, at };
    return;
  }
  if (message.id !== session.id) return;
  if (message.type === "cancel") return drop();
  const answer =
    message.type === "audio"
      ? lend(new Uint8Array(message.samples.buffer), (at) => engine.tinyasr_session_push(session.at, at, message.samples.length))
      : engine.tinyasr_session_finish(session.at);
  send({ type: "heard", id: message.id, heard: JSON.parse(read(answer)) as Heard[] });
  if (message.type === "finish") {
    drop();
    send({ type: "finished", id: message.id });
  }
}

// one after the other, so what is said while the model still loads is heard as soon as it is there
let work = Promise.resolve();
onmessage = (event: MessageEvent<ToWorker>) => {
  work = work
    .then(() => handle(event.data))
    .catch((problem: unknown) => send({ type: "failed", reason: String(problem) }));
};
