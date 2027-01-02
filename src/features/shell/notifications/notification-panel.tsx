"use client";

import { ArrowRight, BellOff, Check, CheckCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { usesRecruitment } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { addDays, ago, dayOf, formatDay, formatMoment, today } from "@/shared/lib/format";
import { dismissNews } from "@/shared/lib/toasts";
import type { NotificationItem } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { PillGroup } from "@/shared/ui/pill-group";
import { EASE, FOCUS_RING } from "@/shared/ui/styles";
import { lookOf } from "./notification-look";

type Tab = "all" | "unread" | "ATS" | "HRMS";

const EMPTY: Record<Tab, [title: string, note: string]> = {
  all: ["Nothing here yet", "What needs you, and answers to what you asked, will show up here."],
  unread: ["You are all caught up", "There is nothing you have not read."],
  ATS: ["Nothing about hiring yet", "Reviews, approvals and interviews will show up here."],
  HRMS: ["Nothing about leave yet", "Requests and answers will show up here."],
};

const headingOf = ({ createdAt }: NotificationItem) => {
  const day = dayOf(createdAt);
  return day === today() ? "Today" : day === addDays(today(), -1) ? "Yesterday" : formatDay(day);
};

/** What the bell opens. */
export function NotificationPanel() {
  const { panelOpen } = useApp();
  return (
    <AnimatePresence>
      {panelOpen ? (
        <motion.div
          key="panel"
          className="pv-np-place"
          exit={{ opacity: 0, y: -6, transition: { duration: 0.14, ease: EASE } }}
        >
          <OpenPanel />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function OpenPanel() {
  const { me, notifications, inbox, unreadCount, markAllRead, checkNotifications, setPanelOpen } = useApp();
  const [tab, setTab] = useState<Tab>("all");
  const panel = useRef<HTMLDivElement>(null);
  const shown = notifications.filter((n) => tab === "all" || (tab === "unread" ? !n.read : n.tab === tab));

  useEffect(() => {
    dismissNews();
    void checkNotifications();
  }, [checkNotifications]);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.isConnected && !panel.current?.contains(target) && !target.closest("[data-bell], .pv-toasts")) setPanelOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPanelOpen(false);
      document.querySelector<HTMLElement>("[data-bell]")?.focus({ preventScroll: true });
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [setPanelOpen]);

  return (
    <div ref={panel} className="pv-np" role="dialog" aria-label="Notifications" tabIndex={-1}>
      <div className="pv-nh">
        <h2>Notifications</h2>
        <Button variant="ghost" className="h-8 px-2.5 text-[13px]" disabled={!unreadCount} onClick={markAllRead}>
          <CheckCheck aria-hidden className="size-4" />
          Mark All as Read
        </Button>
      </div>
      <div className="pv-nt">
        <PillGroup
          as="tabs"
          label="Show"
          value={tab}
          onChange={(value) => setTab(value as Tab)}
          options={[
            { value: "all", label: "All" },
            { value: "unread", label: "Unread", count: unreadCount || undefined },
            // without the ATS everything here is about leave, so there is nothing to choose
            ...(usesRecruitment(me) ? [{ value: "ATS", label: "ATS" }, { value: "HRMS", label: "HRMS" }] : []),
          ]}
        />
      </div>
      <div className="pv-nl" key={tab} aria-busy={inbox === "loading"}>
        {inbox === "loading" ? (
          <Skeleton />
        ) : inbox === "failed" ? (
          <div className="pv-ne" role="alert">
            <b>Your notifications could not be loaded</b>
            <p>Check your connection and try again.</p>
            <Button onClick={checkNotifications}>Try Again</Button>
          </div>
        ) : shown.length ? (
          shown.map((item, i) => (
            <Fragment key={item.id}>
              {i === 0 || headingOf(item) !== headingOf(shown[i - 1]) ? <h3>{headingOf(item)}</h3> : null}
              <Row item={item} delay={Math.min(i, 8) * 0.03} />
            </Fragment>
          ))
        ) : (
          <div className="pv-ne">
            <span aria-hidden>
              <BellOff />
            </span>
            <b>{EMPTY[tab][0]}</b>
            <p>{EMPTY[tab][1]}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading notifications</span>
      {[72, 88, 60, 80].map((width) => (
        <div key={width} className="pv-nr wait" aria-hidden>
          <span className="mark" />
          <span className="say">
            <i style={{ width: `${width}%` }} />
            <i style={{ width: "38%" }} />
          </span>
        </div>
      ))}
    </div>
  );
}

function Row({ item, delay }: { item: NotificationItem; delay: number }) {
  const { data, markRead, openNotification, setPanelOpen } = useApp();
  const pathname = usePathname();
  const [opening, startOpening] = useTransition();
  // messages never name the candidate, so say who it is about to the people who may see them
  const candidate = data.candidates.find((c) => item.href.endsWith(`/applications/${c.id}`));
  const { icon: Icon, tone, opens } = lookOf(item);
  const open = () => {
    if (item.href !== pathname) return startOpening(() => openNotification(item));
    markRead(item.id);
    setPanelOpen(false);
  };
  return (
    <div className={cn("pv-nr", !item.read && "new")} data-tone={tone} style={{ animationDelay: `${delay}s` }}>
      <span className="mark" aria-hidden>
        {opening ? <i className="pv-wheel" /> : <Icon />}
      </span>
      {/* the whole row is this button, see ::after in notifications.css */}
      <button type="button" className={cn("say", FOCUS_RING)} disabled={opening} aria-busy={opening || undefined} onClick={open}>
        {item.read ? null : <span className="sr-only">Unread: </span>}
        <b>{item.title}</b>
        {candidate ? (
          <span>
            {candidate.name}
            {item.title.includes(candidate.jobTitle) ? "" : `, ${candidate.jobTitle}`}
          </span>
        ) : null}
        <small>
          {opening ? "Opening…" : opens}
          {opening ? null : <ArrowRight aria-hidden />}
        </small>
      </button>
      <span className="when">
        <time dateTime={item.createdAt} title={formatMoment(item.createdAt)}>
          {ago(item.createdAt)}
        </time>
        {item.read ? null : (
          <button type="button" title="Mark as read" aria-label={`Mark as read: ${item.title}`} className={FOCUS_RING} onClick={() => markRead(item.id)}>
            <Check aria-hidden />
          </button>
        )}
      </span>
    </div>
  );
}
