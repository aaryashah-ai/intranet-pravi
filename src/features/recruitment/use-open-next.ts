import { useLayoutEffect, useRef } from "react";
import { can } from "@/shared/lib/access";
import { showCandidate, useOpenCandidate } from "@/shared/lib/candidate-panel";
import { currentRound, isMyRound } from "@/shared/lib/selectors";
import { placeOf, samePlace } from "@/shared/lib/stages";
import type { Candidate, Me } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";

/** The next person takes the place of the last one, so the second half of a double click must not decide about them. */
const IGNORE_CLICKS_MS = 600;

/** This step waits for the signed-in person by name, not for all of HR. */
function isMine(c: Candidate, me: Me) {
  if (c.step === "approval_pending") return c.approverId === me.id;
  if (c.step === "shortlist_pending") return !!c.myReviewId;
  return isMyInterview(c, me);
}
/** Saying that the interview took place and giving the feedback is one piece of work for the interviewer. */
function isMyInterview(c: Candidate, me: Me) {
  const round = c.step === "conducted" || c.step === "feedback_pending" ? currentRound(c) : undefined;
  return !!round && isMyRound(round, me);
}

function isSameTask(a: Candidate, b: Candidate, me: Me) {
  if (isMine(a, me) && !isMine(b, me)) return false;
  return samePlace(placeOf(a), placeOf(b)) || (a.round === b.round && isMyInterview(a, me) && isMyInterview(b, me));
}

function ignoreClicksInPanel() {
  const stop = (event: MouseEvent) => {
    if (!(event.target as Element).closest(".pv-side")) return;
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("click", stop, true);
  window.setTimeout(() => window.removeEventListener("click", stop, true), IGNORE_CLICKS_MS);
}

/**
 * Goes through a list one by one, in every stage: once the open candidate is done here, the next one
 * waiting for the same thing opens and the tab stays. The panel closes after the last one.
 * Only follows what this person did, not what others changed meanwhile.
 *
 * candidates: everyone in the list. sorted: the same people as they are shown, after search and sorting.
 */
export function useOpenNext(candidates: Candidate[], sorted: Candidate[]) {
  const { data, me, changed } = useApp();
  const openId = useOpenCandidate();
  const last = useRef({ candidates, sorted, changed });

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { candidates, sorted, changed };
    if (changed === before.changed || !openId || !changed.includes(openId)) return;
    const done = before.candidates.find((c) => c.id === openId);
    if (!done) return;
    const now = data.candidates.find((c) => c.id === openId);
    if (now && now.jobId === done.jobId && isSameTask(done, now, me)) return;
    // the accepted pop-up opens them again, because onboarding starts next
    if (now?.step === "accepted" && done.step === "offer_sent" && can(me, "onboarding.manage")) return;

    const at = before.sorted.findIndex((c) => c.id === openId);
    const order = [...before.sorted.slice(at + 1), ...before.sorted.slice(0, Math.max(at, 0))];
    const waiting = new Map(candidates.filter((c) => !changed.includes(c.id) && isSameTask(done, c, me)).map((c) => [c.id, c]));
    ignoreClicksInPanel();
    showCandidate(order.find((c) => waiting.has(c.id))?.id ?? null);
  });
}
