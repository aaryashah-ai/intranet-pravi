/**
 * The short messages at the top of the screen. They live outside React, so showing one does not draw the whole
 * app again. Pages use toast() and run() from useApp().
 */

/** "working" stays until it is changed, "news" is something that arrived for this person. */
export type ToastKind = "done" | "error" | "working" | "news" | "info";

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  detail?: string;
  action?: { label: string; onClick: () => void };
  /** 0 stays until it is dismissed or changed. */
  durationMs: number;
  /** The same message again counts up instead of piling on. */
  count: number;
  /** Goes up with every change, so the time on the screen starts again. */
  version: number;
}

export type ToastOptions = Partial<Pick<Toast, "kind" | "detail" | "action" | "durationMs">>;

const DURATIONS: Record<ToastKind, number> = { done: 4000, info: 4000, news: 7000, error: 8000, working: 0 };
const MOST = 3;

let toasts: Toast[] = [];
let lastId = 0;
const listeners = new Set<() => void>();

const set = (next: Toast[]) => {
  toasts = next;
  listeners.forEach((listener) => listener());
};
export const subscribeToasts = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const currentToasts = () => toasts;

/** Newest first. What is still being worked on is never pushed out. */
const trimmed = (all: Toast[]) => {
  let room = MOST - all.filter((t) => t.kind === "working").length;
  return all.filter((t) => t.kind === "working" || room-- > 0);
};

/** Shows a message and returns its id. */
export function showToast(title: string, { kind = "done", durationMs = DURATIONS[kind], detail, action }: ToastOptions = {}) {
  const same = kind === "working" ? undefined : toasts.find((t) => t.kind === kind && t.title === title && t.detail === detail);
  const id = same?.id ?? ++lastId;
  const toast: Toast = { id, kind, title, detail, action, durationMs, count: (same?.count ?? 0) + 1, version: (same?.version ?? 0) + 1 };
  set(same ? toasts.map((t) => (t.id === id ? toast : t)) : trimmed([toast, ...toasts]));
  return id;
}

/** Turns a "working" message into how it ended, in the same place. */
export function settleToast(id: number, kind: "done" | "error", title: string) {
  const old = toasts.find((t) => t.id === id);
  if (!old) return void showToast(title, { kind });
  const same = toasts.find((t) => t.id !== id && t.kind === kind && t.title === title);
  const settled: Toast = { id, kind, title, durationMs: DURATIONS[kind], count: (same?.count ?? 0) + 1, version: old.version + 1 };
  set(toasts.filter((t) => t !== same).map((t) => (t.id === id ? settled : t)));
}

export const dismissToast = (id: number) => set(toasts.filter((t) => t.id !== id));
export const dismissNews = () => set(toasts.filter((t) => t.kind !== "news"));
export const clearToasts = () => set([]);
