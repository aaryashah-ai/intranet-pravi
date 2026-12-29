"use client";

import { useState, type ReactNode } from "react";
import { LoadState } from "@/shared/ui/load-state";
import { Panel } from "@/shared/ui/panel";
import { MUTED } from "@/shared/ui/styles";
import { isStaff } from "@/shared/lib/access";
import { loadFile } from "@/shared/api/recruitment";
import { showCandidate } from "@/shared/lib/candidate-panel";
import { dayOf, formatDay, initials, plural, toneOf } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import { nextReviewId } from "@/shared/lib/selectors";
import type { Candidate } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { StageBadge } from "./badges";
import { CandidateActions } from "./candidate-actions";
import { Calls, Documents, Emails, History } from "./candidate-file";
import { noteOf } from "./candidate-note";
import { CandidateRequests } from "./candidate-requests";
import { RoundsOverview } from "./rounds-overview";
import { SidePanel } from "./side-panel";

type Tab = "resume" | "interviews" | "details";
const close = () => showCandidate(null);

/** One candidate, beside the list: what to do next, then their resume, interviews and details. */
export function CandidatePanel({ candidate }: { candidate: Candidate }) {
  const { data } = useApp();
  const next = candidate.myReviewId ? null : nextReviewId(data, candidate);
  return (
    <SidePanel
      label={candidate.name}
      onClose={close}
      top={
        next ? (
          <button type="button" className="pv-link text-[13.5px]" onClick={() => showCandidate(next)}>
            Next resume to review →
          </button>
        ) : null
      }
    >
      <Loaded key={candidate.id} candidate={candidate} />
    </SidePanel>
  );
}

function Loaded({ candidate }: { candidate: Candidate }) {
  const { data, me } = useApp();
  const [tab, setTab] = useState<Tab>("resume");
  // read again whenever something about the candidate changes
  const version = [candidate.id, candidate.stage, candidate.reviewerId, ...candidate.rounds.map((r) => `${r.id}.${r.revision}.${r.complete}`)].join();
  const { value, error, reload } = useLoaded(version, () => loadFile(me, candidate));
  // keep showing the file while it is read again, so the resume does not blink after every step
  const [file, setFile] = useState(value);
  if (value && value !== file) setFile(value);
  // the list leaves out the rounds of people who are hired or rejected
  const rounds = candidate.rounds.length ? candidate.rounds : (file?.rounds ?? []);
  const tabs: [id: Tab, label: string][] = [
    ["resume", "Resume"],
    ...(rounds.length ? ([["interviews", "Interviews"]] as [Tab, string][]) : []),
    ["details", "Info"],
  ];

  return (
    <>
      <header className="pv-person">
        <i className="pv-av" data-tone={toneOf(candidate.name)} aria-hidden>
          {initials(candidate.name)}
        </i>
        <div className="min-w-0">
          <h2>{candidate.name}</h2>
          <p>
            <StageBadge candidate={candidate} />
            {noteOf(data, me, candidate)}
          </p>
        </div>
        <CandidateActions candidate={candidate} file={file} onChanged={reload} />
      </header>
      <CandidateRequests candidate={candidate} />
      <div role="tablist" aria-label={candidate.name} className="pv-sub">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="body">
        {!file ? (
          <LoadState error={error} onRetry={reload} />
        ) : tab === "resume" ? (
          <Documents files={file.resumes} />
        ) : tab === "interviews" ? (
          <RoundsOverview candidate={{ ...candidate, rounds }} />
        ) : (
          <div className="info">
            <Details candidate={candidate} />
            <Calls calls={file.calls} />
            <Emails emails={file.emails} />
            {isStaff(me) ? <History items={file.history} /> : null}
          </div>
        )}
      </div>
    </>
  );
}

/** What the candidate filled in when they applied. */
function Details({ candidate: c }: { candidate: Candidate }) {
  const rows: [label: string, value: ReactNode][] = [
    ["Reviewer", c.reviewerId ? nameOf(c.reviewerId) : null],
    ["Email", c.email],
    ["Phone", c.phone],
    ["City", c.city],
    ["Experience", c.experience === null ? null : plural(c.experience, "year")],
    ["Notice", c.noticeDays === null ? null : plural(c.noticeDays, "day")],
    ["Degree", c.degree],
    ["Masters", c.masters],
    ["Class 12", c.class12],
    ["Class 10", c.class10],
    ["Applied", `${formatDay(dayOf(c.appliedAt))}, ${c.source}`],
  ];
  return (
    <Panel title="Contact and background">
      <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-2 px-4 py-4 text-[13.5px]">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="contents">
              <dt className={MUTED}>{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
      </dl>
    </Panel>
  );
}
