import type { Candidate } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";

/** Reads people again after a change: one on their own, several with everything else. */
export function useRefresh() {
  const { reload, reloadCandidate } = useApp();
  return (people: Candidate[]) => (people.length === 1 ? reloadCandidate(people[0].id) : reload(people.map((c) => c.id)));
}
