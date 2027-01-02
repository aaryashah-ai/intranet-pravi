"use client";

import { Briefcase, CalendarDays, UserRoundCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { ago, dayOf, formatDay, today } from "@/shared/lib/format";
import { usesRecruitment } from "@/shared/lib/access";
import type { NotificationItem } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";

const TABS = ["All", "ATS", "HRMS"] as const;

export function NotificationPanel() {
  const { panelOpen } = useApp();
  return panelOpen ? <OpenPanel /> : null;
}

const headingOf = ({ createdAt }: NotificationItem) => (dayOf(createdAt) === today() ? "Today" : formatDay(dayOf(createdAt)));

function OpenPanel() {
  const { me, notifications, unreadCount, markRead, setPanelOpen, dismissIsland } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]>("All");
  const panel = useRef<HTMLDivElement>(null);
  const shown = notifications.filter((n) => tab === "All" || n.tab === tab);

  useEffect(() => dismissIsland(), [dismissIsland]);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.isConnected && !panel.current?.contains(target) && !target.closest("[data-bell]")) setPanelOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanelOpen(false);
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [setPanelOpen]);

  return (
    <div ref={panel} className="pv-np" role="dialog" aria-label="Notifications">
      <div className="pv-nh">
        <h2>Notifications</h2>
        {unreadCount ? (
          <button type="button" className="pv-link" onClick={() => markRead(notifications.filter((n) => !n.read).map((n) => n.id))}>
            Mark all as read
          </button>
        ) : null}
      </div>
      {/* without the ATS everything here is about leave, so there is nothing to choose */}
      {usesRecruitment(me) ? (
        <div className="pv-nt" role="tablist">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
      ) : null}
      <div className="pv-nl" key={tab}>
        {shown.map((item, i) => (
          <Fragment key={item.id}>
            {i === 0 || headingOf(item) !== headingOf(shown[i - 1]) ? <div className="pv-day">{headingOf(item)}</div> : null}
            <Row item={item} delay={Math.min(i, 8) * 0.05} />
          </Fragment>
        ))}
        {shown.length ? null : <p className="pv-empty">Nothing here yet.</p>}
      </div>
    </div>
  );
}

function Row({ item, delay }: { item: NotificationItem; delay: number }) {
  const { data, markRead, setPanelOpen, leavePage } = useApp();
  const router = useRouter();
  // messages never name the candidate, so say who it is about to the people who may see them
  const candidate = data.candidates.find((c) => item.href.endsWith(`/applications/${c.id}`));
  const Icon = item.href.startsWith("/people/joiners/") ? UserRoundCheck : item.tab === "ATS" ? Briefcase : CalendarDays;
  const open = () => {
    if (!item.read) markRead([item.id]);
    setPanelOpen(false);
    leavePage(() => router.push(item.href));
  };
  return (
    <div className="pv-row" style={{ animationDelay: `${delay}s` }}>
      <div className="pv-ava">
        <Icon className="size-4" />
      </div>
      <div>
        <p>
          <b>{item.title}</b>
        </p>
        {candidate ? (
          <p>
            {candidate.name}
            {item.title.includes(candidate.jobTitle) ? "" : `, ${candidate.jobTitle}`}
          </p>
        ) : null}
        <div className="pv-acts">
          <button type="button" className="pv-b p" onClick={open}>
            Open
          </button>
        </div>
      </div>
      <div className="pv-when">
        {ago(item.createdAt)}
        {item.read ? null : <i title="Unread" />}
      </div>
    </div>
  );
}
