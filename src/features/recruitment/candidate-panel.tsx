"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { LoadState } from "@/shared/ui/load-state";
import { Panel } from "@/shared/ui/panel";
import { EASE } from "@/shared/ui/styles";
import { isStaff } from "@/shared/lib/access";
import { loadFile } from "@/shared/api/recruitment";
import { showCandidate } from "@/shared/lib/candidate-panel";
import { dayOf, formatDay, initials, plural, toneOf } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import { currentRound, isMyRound, needsFeedback, nextReviewId } from "@/shared/lib/selectors";
import type { Candidate } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { ActionButtons } from "./action-buttons";
import { StepBadge } from "./badges";
import { Calls, Documents, Emails, History } from "./candidate-file";
import { factsFor, Holder } from "./candidate-facts";
import { CandidateRequests } from "./candidate-requests";
import { Facts } from "./facts";
import { FeedbackForm } from "./feedback-page";
import { RoundsOverview } from "./rounds-overview";
import { SidePanel } from "./side-panel";
import { hasActions, useActions } from "./use-actions";

type Tab = "resume" | "interviews" | "details";
const close = () => showCandidate(null);

/** One candidate, beside the list: what to do next, then their resume, interviews and details. */
export function CandidatePanel({ candidate }: { candidate: Candidate }) {
  const { data, me } = useApp();
  const next = candidate.myReviewId ? null : nextReviewId(data, candidate);
  // the interview whose form has slid in over the resume
  const [feedbackFor, setFeedbackFor] = useState<string | null>(null);
  const round = candidate.rounds.find((r) => r.id === feedbackFor && isMyRound(r, me) && needsFeedback(r));
  // sent, or someone else is open now
  if (feedbackFor && !round) setFeedbackFor(null);
  return (
    <SidePanel
      label={candidate.name}
      onClose={close}
      top={
        round ? (
          <button type="button" className="pv-link text-[13.5px]" onClick={() => setFeedbackFor(null)}>
            ← Back
          </button>
        ) : next ? (
          <button type="button" className="pv-link text-[13.5px]" onClick={() => showCandidate(next)}>
            Next resume to review →
          </button>
        ) : null
      }
    >
      <div className="pv-stack">
        {/* stays in place while hidden, so the resume is not loaded again on the way back */}
        <motion.div
          className="pv-view"
          inert={!!round}
          initial={false}
          animate={{ x: round ? "-100%" : "0%" }}
          transition={{ duration: 0.32, ease: EASE }}
        >
          <Loaded key={candidate.id} candidate={candidate} onGiveFeedback={setFeedbackFor} />
        </motion.div>
        <AnimatePresence>
          {round ? (
            <motion.div
              key={round.id}
              className="pv-view form"
              initial={{ x: "100%" }}
              animate={{ x: "0%" }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.32, ease: EASE }}
            >
              <FeedbackForm candidate={candidate} round={round} embedded />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </SidePanel>
  );
}

function Loaded({ candidate, onGiveFeedback }: { candidate: Candidate; onGiveFeedback: (roundId: string) => void }) {
  const { me } = useApp();
  const actionsFor = useActions({ onGiveFeedback });
  // HR decides by the feedback, everyone else starts at the resume
  const decides = isStaff(me) && (candidate.step === "feedback_submitted" || candidate.step === "on_hold") && !!currentRound(candidate);
  const [tab, setTab] = useState<Tab>(decides ? "interviews" : "resume");
  // read again whenever something about the candidate changes
  const version = [
    candidate.id,
    candidate.stepSince,
    candidate.reviewerId,
    candidate.approverId,
    candidate.offerCalledAt,
    candidate.offerEmail,
    ...candidate.rounds.map((r) => `${r.id}.${r.revision}.${r.complete}`),
  ].join();
  const { value, error, reload } = useLoaded(version, () => loadFile(me, candidate));
  // keep showing the file while it is read again, so the resume does not blink after every step
  const [file, setFile] = useState(value);
  if (value && value !== file) setFile(value);
  // the list leaves out the rounds of people who are past the interviews
  const rounds = candidate.rounds.length ? candidate.rounds : (file?.rounds ?? []);
  const facts = factsFor(candidate.step, [candidate], me);
  const actions = actionsFor([candidate], false, file, reload);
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
            <StepBadge candidate={candidate} />
            <Holder candidate={candidate} />
          </p>
        </div>
        {hasActions(actions) ? (
          <div className="acts">
            <ActionButtons actions={actions} />
          </div>
        ) : null}
      </header>
      {facts.length ? <Facts className="strip" rows={facts.map(({ label, value }) => [label, value(candidate, me)])} /> : null}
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

const APPROVAL = { pending: "Waiting", approved: "Approved", declined: "Not approved" };

/** What the candidate filled in when they applied. */
function Details({ candidate: c }: { candidate: Candidate }) {
  return (
    <Panel title="Contact and background">
      <Facts
        rows={[
          ["Reviewer", c.reviewerId && nameOf(c.reviewerId)],
          ["Approver", c.approverId && c.approval && nameOf(c.approverId)],
          ["Approval", c.approval && APPROVAL[c.approval]],
          ["Email", c.email],
          ["Phone", c.phone],
          ["City", c.city],
          ["Experience", c.experience === null ? null : plural(c.experience, "year")],
          ["Notice", c.noticeDays === null ? null : plural(c.noticeDays, "day")],
          ["Degree", c.degree],
          ["Masters", c.masters],
          ["Class 12", c.class12],
          ["Class 10", c.class10],
          ["Applied on", formatDay(dayOf(c.appliedAt))],
          ["Applied through", c.source],
          ["Referred by", c.referredBy && nameOf(c.referredBy)],
        ]}
      />
    </Panel>
  );
}
