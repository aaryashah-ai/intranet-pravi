/**
 * Every call to the backend goes through here. next.config.ts forwards /api and /accounts to it,
 * so paths are relative and the session cookie is sent on its own.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the server could not be reached. */
    readonly status: number,
  ) {
    super(message);
  }
}

const isNotFound = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 403);

/** Gives a fallback when a record does not exist or is not for this person to see. */
export async function orElse<T, F>(work: Promise<T>, fallback: F): Promise<T | F> {
  try {
    return await work;
  } catch (error) {
    if (isNotFound(error)) return fallback;
    throw error;
  }
}

let signedOut = () => {};
/** Runs when the backend says nobody is signed in any more. */
export const onSignedOut = (listener: () => void) => {
  signedOut = listener;
};

/* ---------- who is on the screen ---------- */
let shownUser = "";
let userChanged = () => {};
/** Whose data the page shows. "" when nobody is signed in. */
export const showingUser = (userId: string) => {
  shownUser = userId;
};
/** Runs when another tab signed in as someone else, so this page shows the wrong person's buttons. */
export const onUserChanged = (listener: () => void) => {
  userChanged = listener;
};

/** All tabs share one sign-in. Without this, a change could be saved in the name of whoever signed in last. */
async function checkUser() {
  if (!shownUser) return;
  const now = await request<{ id: string; name: string }>("GET", "/api/v1/me/");
  if (now.id === shownUser) return;
  userChanged();
  throw new ApiError(`Nothing was saved. This browser is now signed in as ${now.name}, so the page will reload.`, 409);
}

/* ---------- CSRF ---------- */
const readToken = () => document.cookie.match(/(?:^|; )csrftoken=([^;]+)/)?.[1];

async function csrfToken(fresh: boolean) {
  const saved = fresh ? undefined : readToken();
  if (saved) return decodeURIComponent(saved);
  const response = await fetch("/accounts/csrf/", { headers: { Accept: "application/json" } });
  return ((await response.json()) as { csrfToken: string }).csrfToken;
}

/* ---------- errors ---------- */
interface FieldProblem {
  loc: (string | number)[];
  msg: string;
}

/** Turns the backend's answer into one sentence for the screen. */
function messageOf(status: number, detail: unknown) {
  // access can be taken away while a page is open, and its buttons are still there
  if (status === 403 && detail === "Permission denied") return "You no longer have access to this. Refresh the page.";
  if (typeof detail === "string" && detail && status < 500) return /[.!?]$/.test(detail) ? detail : `${detail}.`;
  if (Array.isArray(detail) && detail.length) {
    const { loc, msg } = detail[0] as FieldProblem;
    return `Check ${String(loc.at(-1)).replace(/_/g, " ")}: ${msg.replace(/^Value error, /, "")}.`;
  }
  if (status === 403) return "You do not have permission to do this.";
  if (status === 413) return "That file is too large.";
  if (status === 429) return "Too many tries. Wait a minute and try again.";
  return "Something went wrong on the server. Try again in a minute.";
}

async function detailOf(response: Response) {
  try {
    return ((await response.json()) as { detail?: unknown }).detail;
  } catch {
    return undefined;
  }
}

/* ---------- requests ---------- */
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

async function send(method: Method, path: string, body: unknown, freshToken: boolean, signal?: AbortSignal) {
  const headers: Record<string, string> = { Accept: "application/json" };
  const isForm = body instanceof FormData;
  try {
    if (method !== "GET") headers["X-CSRFToken"] = await csrfToken(freshToken);
    if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
    return await fetch(path, {
      method,
      headers,
      credentials: "same-origin",
      signal,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Could not reach the server. Check your connection and try again.", 0);
  }
}

/** The backend's answer, or an ApiError with a sentence for the screen. */
async function answered(method: Method, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  if (method !== "GET") await checkUser();
  let response = await send(method, path, body, false, signal);
  let detail = response.ok ? undefined : await detailOf(response);
  // signing in or out in another tab replaces the token
  if (response.status === 403 && /csrf/i.test(String(detail))) {
    response = await send(method, path, body, true, signal);
    detail = response.ok ? undefined : await detailOf(response);
  }
  if (response.ok) return response;
  if (response.status === 401) {
    signedOut();
    throw new ApiError("Your session has ended. Sign in again.", 401);
  }
  throw new ApiError(messageOf(response.status, detail), response.status);
}

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const response = await answered(method, path, body);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** Sends something and reads the answer while it is still being written, as server-sent events. */
export async function streamPost(path: string, body: unknown, onEvent: (kind: string, data: unknown) => void, signal: AbortSignal) {
  const response = await answered("POST", path, body, signal);
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let waiting = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const blocks = (waiting + value).split("\n\n");
    waiting = blocks.pop()!;
    for (const block of blocks) {
      const [, kind, data] = /^event: (\w+)\ndata: (.*)$/.exec(block) ?? [];
      if (kind) onEvent(kind, JSON.parse(data));
    }
  }
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: <T = void>(path: string) => request<T>("DELETE", path),
};

/** query({ job_id: "1", stage: undefined }) -> "?job_id=1" */
export function query(values: Record<string, string | number | boolean | null | undefined>) {
  const entries = Object.entries(values).filter(([, value]) => value !== undefined && value !== null && value !== "");
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}` : "";
}

const PAGE_SIZE = 100;

/** Reads every page of a list that answers with { items, total }. Few lists allow more than 100 on a page. */
export async function everyPage<T>(path: string, values: Parameters<typeof query>[0] = {}, pageSize = PAGE_SIZE): Promise<T[]> {
  const read = (offset: number) =>
    api.get<{ items: T[]; total: number }>(path + query({ ...values, limit: pageSize, offset }));
  const first = await read(0);
  const offsets: number[] = [];
  for (let offset = pageSize; offset < first.total; offset += pageSize) offsets.push(offset);
  const rest = await eachOf(offsets, read);
  return [first, ...rest].flatMap((page) => page.items);
}

/** Runs work on every item, a few at a time, and keeps the order. */
export async function eachOf<T, R>(items: T[], work: (item: T) => Promise<R>, atOnce = 6): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const at = next++;
      results[at] = await work(items[at]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
  return results;
}

/** The backend ignores a repeated id, so a retry after a lost answer never does the work twice. */
export const newRequestId = () => crypto.randomUUID();
