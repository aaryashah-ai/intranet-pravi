import { isStaff } from "@/shared/lib/access";
import { showCandidate } from "@/shared/lib/candidate-panel";
import { nextReviewId } from "@/shared/lib/selectors";
import type { Candidate } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";

/** HR stays on the candidate for the next step. Other reviewers go on to their next resume, or the panel closes. */
export function useAfterReview() {
  const { data, me } = useApp();
  return (candidate: Candidate) => {
    if (!isStaff(me)) showCandidate(nextReviewId(data, candidate));
  };
}
