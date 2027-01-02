"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { api, ApiError, onSignedOut, onUserChanged, showingUser } from "@/shared/api/client";
import { loadNotifications, markNotificationRead, markNotificationsRead } from "@/shared/api/notifications";
import { askColleagues, loadChoices, loadPeople, loadSignedIn, loadUserId, toneOfMe } from "@/shared/api/people";
import { DEFAULT_CONFIG, loadCandidate, loadConfig, loadHiring, loadTodo } from "@/shared/api/recruitment";
import { rememberPeople } from "@/shared/lib/people";
import { isPublicPath, LOGIN_PATH, LOGOUT_URL, rememberPage, takeRememberedPage } from "@/shared/lib/session";
import { clearToasts, dismissToast, settleToast, showToast, type ToastOptions } from "@/shared/lib/toasts";
import type { AppData, Me, NotificationItem } from "@/shared/lib/types";

/**
 * "checking" until the backend says who is signed in, "out" when nobody is,
 * "failed" when the backend cannot be reached. "joining" is a new joiner, who only gets the onboarding forms.
 */
type Session = "checking" | "in" | "joining" | "out" | "failed";
type Inbox = "loading" | "ready" | "failed";

interface AppStore {
  session: Session;
  /** Tries again after the backend could not be reached. */
  start: () => Promise<void>;
  me: Me;
  data: AppData;

  /** Reads everything again, e.g. after a change that touches many candidates. Pass their ids. */
  reload: (changedIds?: string[]) => Promise<void>;
  /** Reads one candidate, and the to-do list, again after a change to them. */
  reloadCandidate: (id: string) => Promise<void>;
  /** The candidates this person changed last. A new list after every change. */
  changed: string[];
  /**
   * Runs a change from a button. One message says at once that it is being done (doing), and turns into done or into
   * what went wrong. Return its promise from onClick, so the button cannot be pressed again meanwhile.
   */
  run: (work: () => Promise<unknown>, done?: string, doing?: string) => Promise<boolean>;
  logOut: () => void;

  dialog: ReactElement | null;
  /** Shows a pop-up, e.g. openDialog(<LeaveDialog />). null closes it. */
  openDialog: (dialog: ReactElement | null) => void;

  /** Short message at the top of the screen. */
  toast: (title: string, more?: ToastOptions) => void;

  notifications: NotificationItem[];
  /** "loading" until the first answer. After that, a check that fails keeps what is there. */
  inbox: Inbox;
  unreadCount: number;
  markRead: (id: string) => void;
  markAllRead: () => Promise<void>;
  /** Marks it as read and goes to its page. */
  openNotification: (item: NotificationItem) => void;
  /** Looks for new notifications now, after something that sends one. */
  checkNotifications: () => Promise<void>;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;

  /** Forms call this with true while they hold unsaved changes. */
  setUnsaved: (unsaved: boolean) => void;
  /** Runs an action that leaves the page. Asks first when there are unsaved changes. */
  leavePage: (action: () => void) => void;
}

const NOBODY: Me = { userId: "", id: "", name: "", email: "", role: "employee", permissions: [], company_domain: "" };
const NO_DATA: AppData = {
  people: [],
  departments: [],
  reviewers: [],
  interviewers: [],
  config: DEFAULT_CONFIG,
  jobs: [],
  candidates: [],
  todo: [],
};
const NOTIFICATIONS_EVERY_MS = 20_000;
/** Coming back to the tab after this long reads everything again. */
const STALE_AFTER_MS = 2 * 60_000;

const StoreContext = createContext<AppStore | null>(null);

export function useApp() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useApp must be used inside <AppProvider>");
  return store;
}

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Reload the page and try again.";

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublic = isPublicPath(pathname);

  const [session, setSession] = useState<Session>("checking");
  const [me, setMe] = useState(NOBODY);
  const [data, setData] = useState(NO_DATA);
  const [changed, setChanged] = useState<string[]>([]);
  const [dialog, setDialog] = useState<ReactElement | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [inbox, setInbox] = useState<Inbox>("loading");
  const [panelOpen, setPanelOpen] = useState(false);
  /** Why nobody is signed in, for the login page. */
  const leftWith = useRef("");
  const unsaved = useRef(false);
  const loadedAt = useRef(0);

  const toast = useCallback<AppStore["toast"]>((title, more) => void showToast(title, more), []);

  /* ---------- notifications ---------- */
  /** Counts the checks, so a slow answer never replaces a newer one. */
  const checks = useRef(0);
  /** Read here, while the backend may not know it yet. */
  const readHere = useRef(new Set<string>());
  const checkNotifications = useCallback(async () => {
    const check = ++checks.current;
    try {
      const items = await loadNotifications();
      if (check !== checks.current) return;
      setNotifications(items.map((n) => (readHere.current.has(n.id) ? { ...n, read: true } : n)));
      setInbox("ready");
    } catch {
      // the regular check tries again
      if (check === checks.current) setInbox((now) => (now === "ready" ? now : "failed"));
    }
  }, []);
  const forgetNotifications = useCallback(() => {
    checks.current++;
    readHere.current.clear();
    setNotifications([]);
    setInbox("loading");
  }, []);
  /** Shows them as read at once, and takes that back when it could not be saved. */
  const readNow = useCallback(async (ids: string[], save: () => Promise<unknown>) => {
    const these = new Set(ids);
    const show = (read: boolean) => setNotifications((all) => all.map((n) => (these.has(n.id) ? { ...n, read } : n)));
    ids.forEach((id) => readHere.current.add(id));
    show(true);
    try {
      await save();
    } catch (problem) {
      ids.forEach((id) => readHere.current.delete(id));
      show(false);
      throw problem;
    }
  }, []);
  const markRead = useCallback((id: string) => void readNow([id], () => markNotificationRead(id)).catch(() => {}), [readNow]);
  const markAllRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.read).map((n) => n.id);
    if (!unread.length) return;
    try {
      await readNow(unread, () => markNotificationsRead(notifications[0].id));
    } catch (problem) {
      showToast(errorText(problem), { kind: "error" });
    }
  }, [notifications, readNow]);

  /* ---------- loading ---------- */
  /** false for a new joiner, for whom nothing else can be read. */
  const load = useCallback(async (changedIds?: string[]) => {
    // both at once, because everything else waits for them
    const colleagues = askColleagues();
    // a new joiner may not read them, and then nobody waits for the answer
    colleagues.catch(() => {});
    const account = await loadSignedIn();
    if (account.is_joining) {
      setMe({ ...account, userId: account.id, id: "" });
      setSession("joining");
      return false;
    }
    const { me: person, people } = await loadPeople(account, colleagues);
    rememberPeople(people, { userId: person.userId, name: person.name, tone: toneOfMe(person, people) });
    const [choices, config, hiring] = await Promise.all([loadChoices(person), loadConfig(person), loadHiring(person)]);
    loadedAt.current = Date.now();
    setMe(person);
    setData({ people, config, ...choices, ...hiring });
    if (changedIds) setChanged(changedIds);
    return true;
  }, []);
  const reload = useCallback<AppStore["reload"]>(async (changedIds) => void (await load(changedIds)), [load]);

  const reloadCandidate = useCallback(
    async (id: string) => {
      const [candidate, todo] = await Promise.all([loadCandidate(me, id), loadTodo()]);
      setData((current) => ({
        ...current,
        todo,
        candidates: candidate
          ? current.candidates.map((c) => (c.id === id ? candidate : c))
          : current.candidates.filter((c) => c.id !== id),
      }));
      setChanged([id]);
    },
    [me],
  );

  const run = useCallback<AppStore["run"]>(
    async (work, done, doing = "Saving…") => {
      const id = showToast(doing, { kind: "working" });
      try {
        await work();
        if (done) settleToast(id, "done", done);
        else dismissToast(id);
        return true;
      } catch (error) {
        settleToast(id, "error", errorText(error));
        return false;
      }
    },
    [],
  );

  /* ---------- session ---------- */
  const open = useCallback(async () => {
    void checkNotifications();
    try {
      if (!(await load())) return;
      setSession("in");
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) setSession((s) => (s === "in" ? s : "failed"));
    }
  }, [load, checkNotifications]);
  const start = useCallback(async () => {
    setSession("checking");
    await open();
  }, [open]);

  useEffect(() => {
    onSignedOut(() =>
      setSession((current) => {
        // only someone who was working needs to hear that their session ended
        if (current === "in" || current === "joining") leftWith.current = "?error=session_expired";
        return "out";
      }),
    );
  }, []);
  useEffect(() => {
    // once, when the app opens. Moving between pages keeps what was loaded
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set only after the backend has answered
    if (!isPublic) void open();
  }, [isPublic, open]);

  // nobody sees a page without signing in, and nobody signed in sees the login page
  useEffect(() => {
    if (isPublic) return;
    if (session === "out" && pathname !== LOGIN_PATH) {
      if (leftWith.current !== "?notice=logged_out") rememberPage(pathname + window.location.search);
      router.replace(LOGIN_PATH + leftWith.current);
      leftWith.current = "";
    }
    if (session === "joining" && pathname !== "/") router.replace("/");
    // Google always brings people back to the home page, so continue to the page they wanted
    if (session === "in") {
      const wanted = takeRememberedPage();
      if (wanted && wanted !== pathname) router.replace(wanted);
      else if (pathname === LOGIN_PATH) router.replace("/");
    }
  }, [session, pathname, router, isPublic]);

  /* ---------- keeping up to date ---------- */
  useEffect(() => {
    if (session !== "in" || isPublic) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      void checkNotifications();
      try {
        // a form that is being filled in keeps the data it was opened with
        if (Date.now() - loadedAt.current > STALE_AFTER_MS && !unsaved.current && !document.querySelector("[role=dialog]")) {
          await reload();
        }
      } catch {
        // the next check tries again
      }
    };
    const timer = window.setInterval(check, NOTIFICATIONS_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [session, isPublic, reload, checkNotifications]);

  // The API client refuses to save when another tab has signed in as someone else. Leave time to read why.
  useEffect(() => {
    onUserChanged(() => {
      unsaved.current = false;
      window.setTimeout(() => window.location.reload(), 3000);
    });
  }, []);
  useEffect(() => showingUser(session === "in" || session === "joining" ? me.userId : ""), [session, me.userId]);

  // Coming back to this tab: do not wait for a click, open again as the person who is signed in now.
  useEffect(() => {
    if (session !== "in" || isPublic) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        if ((await loadUserId()) === me.userId) return;
        unsaved.current = false;
        window.location.reload();
      } catch {
        // signed out is handled by onSignedOut, anything else by the next check
      }
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [session, isPublic, me.userId]);

  /* ---------- unsaved changes ---------- */
  const setUnsaved = useCallback((value: boolean) => {
    unsaved.current = value;
  }, []);
  const leavePage = useCallback((action: () => void) => {
    if (!unsaved.current) return action();
    setPanelOpen(false);
    setDialog(
      <ConfirmDialog
        title="Leave Without Saving?"
        note="Your changes on this page will be lost."
        confirmLabel="Leave Page"
        cancelLabel="Stay on this page"
        onConfirm={() => {
          unsaved.current = false;
          action();
        }}
      />,
    );
  }, []);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!unsaved.current || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (!link || link.origin !== window.location.origin || link.pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      leavePage(() => router.push(link.pathname));
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [leavePage, router]);

  /* ---------- news ---------- */
  const openNotification = useCallback(
    (item: NotificationItem) => {
      if (!item.read) markRead(item.id);
      leavePage(() => router.push(item.href));
    },
    [markRead, leavePage, router],
  );
  // announces what arrived since the last check
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (session !== "in" || inbox !== "ready") {
      seen.current = null;
      return;
    }
    const before = seen.current;
    seen.current = new Set(notifications.map((n) => n.id));
    // what was already there when the app opened is behind the bell
    const news = before ? notifications.filter((n) => !n.read && !before.has(n.id)) : [];
    if (!news.length) return;
    const [first] = news;
    if (news.length === 1) showToast(first.title, { kind: "news", action: { label: "Open", onClick: () => openNotification(first) } });
    else {
      showToast(`${news.length} new notifications`, {
        kind: "news",
        detail: first.title,
        action: { label: "See All", onClick: () => setPanelOpen(true) },
      });
    }
  }, [notifications, inbox, session, openNotification]);

  const logOut = useCallback(
    () =>
      leavePage(() => {
        void run(async () => {
          await api.post(LOGOUT_URL);
          leftWith.current = "?notice=logged_out";
          setPanelOpen(false);
          setSession("out");
          setMe(NOBODY);
          setData(NO_DATA);
          forgetNotifications();
          clearToasts();
        }, undefined, "Logging out…");
      }),
    [leavePage, run, forgetNotifications],
  );

  // a new page starts with nothing open on top of it
  const [shownOn, setShownOn] = useState(pathname);
  if (pathname !== shownOn) {
    setShownOn(pathname);
    setDialog(null);
    setPanelOpen(false);
  }

  const store = useMemo<AppStore>(
    () => ({
      session,
      start,
      me,
      data,
      reload,
      reloadCandidate,
      changed,
      run,
      logOut,
      dialog,
      openDialog: setDialog,
      toast,
      notifications,
      inbox,
      unreadCount: notifications.filter((n) => !n.read).length,
      markRead,
      markAllRead,
      openNotification,
      checkNotifications,
      panelOpen,
      setPanelOpen,
      setUnsaved,
      leavePage,
    }),
    [
      session, start, me, data, reload, reloadCandidate, changed, run, logOut, dialog, toast, notifications, inbox,
      markRead, markAllRead, openNotification, checkNotifications, panelOpen, setUnsaved, leavePage,
    ],
  );
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
