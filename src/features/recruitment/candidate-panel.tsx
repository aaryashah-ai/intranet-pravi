"use client";

import { Contact, FileText, GraduationCap } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { SummariseButton } from "@/features/assistant/summarise-button";
import { LoadState } from "@/shared/ui/load-state";
import { EASE } from "@/shared/ui/styles";
import { isStaff } from "@/shared/lib/access";
import { isWhole, loadFile } from "@/shared/api/recruitment";
import { showCandidate } from "@/shared/lib/candidate-panel";
import { dayOf, formatDate, initials, plural, toneOf } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import { currentRound, isMyRound, needsFeedback, nextReviewId, sharedWith } from "@/shared/lib/selectors";
import { placeOf, stageOf, type Place } from "@/shared/lib/stages";
import type { Candidate, Me, Round } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { ActionButtons } from "./action-buttons";
import { StepBadge } from "./badges";
import { Calls, Emails, History } from "./candidate-file";
import { factsFor, Holder } from "./candidate-facts";
import { CandidateRequests } from "./candidate-requests";
import { Facts, InfoSection, orNone } from "./facts";
import { FeedbackForm } from "./feedback-page";
import { Documents } from "./resume-viewer";
import { RoundsOverview } from "./rounds-overview";
import { SidePanel } from "./side-panel";
import { hasActions, useActions } from "./use-actions";

type Tab = "resume" | "interviews" | "details";
const close = () => showCandidate(null);

/** The feedback to read first: of the round whose tab is open, otherwise the latest one this person may read. */
const feedbackToRead = (rounds: Round[], at: Place) =>
  rounds.find((r) => r.number === at.round && r.feedback) ?? rounds.findLast((r) => r.feedback);

/** What opens first: the info in screening, the feedback in the interviews once there is some, otherwise the resume. */
function firstTab(candidate: Candidate, rounds: Round[], at: Place, me: Me): Tab {
  const stage = stageOf(at.step).id;
  if (stage === "screening") return "details";
  if (stage === "interviews") return feedbackToRead(rounds, at) ? "interviews" : "resume";
  // HR decides about people on hold by the feedback
  return at.step === "on_hold" && isStaff(me) && currentRound(candidate) ? "interviews" : "resume";
}

interface CandidatePanelProps {
  candidate: Candidate;
  /** The tab of the job they were opened from. It can list people who are further on by now. Left out where there are no tabs. */
  at?: Place;
}

/** One candidate, beside the list: what to do next, then their resume, interviews and details. */
export function CandidatePanel({ candidate, at = placeOf(candidate) }: CandidatePanelProps) {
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
            Next Resume to Review →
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
          <Loaded key={candidate.id} candidate={candidate} at={at} onGiveFeedback={setFeedbackFor} />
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

interface LoadedProps {
  candidate: Candidate;
  at: Place;
  onGiveFeedback: (roundId: string) => void;
}

function Loaded({ candidate, at, onGiveFeedback }: LoadedProps) {
  const { me } = useApp();
  const actionsFor = useActions({ onGiveFeedback });
  // read again whenever something about the candidate changes
  const version = [
    candidate.id,
    candidate.stepSince,
    candidate.reviewerId,
    candidate.approverId,
    candidate.offerCalledAt,
    candidate.offerEmail,
    ...candidate.rounds.map((r) =>
      [r.id, r.revision, r.complete, r.tookPlace, r.invite, r.feedback?.confidential, r.skip?.status, ...sharedWith(r)].join("."),
    ),
  ].join();
  const { value, error, reload } = useLoaded(version, () => loadFile(me, candidate));
  // keep showing the file while it is read again, so the resume does not blink after every step
  const [file, setFile] = useState(value);
  if (value && value !== file) setFile(value);
  // the list has only the outcome of each round, and no rounds of people who are past the interviews
  const rounds = isWhole(candidate.rounds) ? candidate.rounds : (file?.rounds ?? candidate.rounds);
  // settled once the rounds are known, so that a later change does not switch the tab while someone reads
  const [chosen, setTab] = useState<Tab | null>(null);
  const tab = chosen ?? firstTab(candidate, rounds, at, me);
  if (!chosen && file) setTab(tab);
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
            <ActionButtons key={candidate.id} actions={actions} />
          </div>
        ) : null}
      </header>
      {facts.length ? <Facts look="strip" rows={facts.map(({ label, value }) => [label, value(candidate, me)])} /> : null}
      <CandidateRequests candidate={candidate} />
      <div role="tablist" aria-label={candidate.name} className="pv-sub">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
        {tab === "details" ? null : (
          <SummariseButton
            applicationId={candidate.id}
            kind={tab === "resume" ? "candidate" : rounds.some((r) => isMyRound(r, me) && !r.feedback) ? "prepare" : "rounds"}
          />
        )}
      </div>
      <div role="tabpanel" className="body">
        {!file ? (
          <LoadState error={error} onRetry={reload} />
        ) : tab === "resume" ? (
          <Documents files={file.resumes} />
        ) : tab === "interviews" ? (
          <RoundsOverview
            candidate={{ ...candidate, rounds }}
            first={stageOf(at.step).id === "interviews" ? feedbackToRead(rounds, at) : undefined}
          />
        ) : (
          <div className="pv-info">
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

const APPROVAL = { pending: "Pending", approved: "Approved", declined: "Declined" };

/** What the candidate filled in when they applied, and who looks after the application. */
function Details({ candidate: c }: { candidate: Candidate }) {
  return (
    <>
      <InfoSection title="Contact" icon={Contact}>
        <Facts
          rows={[
            ["Email", <a key="email" href={`mailto:${c.email}`} className="pv-link">{c.email}</a>],
            ["Phone", orNone(c.phone && <a href={`tel:${c.phone}`} className="pv-link">{c.phone}</a>)],
            ["City", orNone(c.city)],
          ]}
        />
      </InfoSection>
      <InfoSection title="Application" icon={FileText}>
        <Facts
          rows={[
            ["Applied On", formatDate(dayOf(c.appliedAt))],
            ["Source", c.source],
            ["Referred By", c.referredBy && nameOf(c.referredBy)],
            ["Reviewer", c.reviewerId && nameOf(c.reviewerId)],
            ["Approver", c.approverId && c.approval && nameOf(c.approverId)],
            ["Approval", c.approval && APPROVAL[c.approval]],
          ]}
        />
      </InfoSection>
      <InfoSection title="Experience and Education" icon={GraduationCap}>
        <Facts
          rows={[
            ["Experience", orNone(c.experience === null ? null : plural(c.experience, "year"))],
            ["Notice Period", orNone(c.noticeDays === null ? null : plural(c.noticeDays, "day"))],
            ["Degree", orNone(c.degree)],
            ["Masters", orNone(c.masters)],
            ["Class 12", orNone(c.class12)],
            ["Class 10", orNone(c.class10)],
            ["Skills", c.skills.length > 0 && c.skills.join(", "), "wide"],
          ]}
        />
      </InfoSection>
    </>
  );
}
