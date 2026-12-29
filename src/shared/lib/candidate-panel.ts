import { useSearchParams } from "next/navigation";

const PARAM = "candidate";

/** Address of a candidate that works in a new tab. It opens the job with the candidate's panel. */
export const inPanel = (jobAddress: string, id: string) => `${jobAddress}?${PARAM}=${id}`;

/** Who is open in the panel. It is part of the address, so Back closes the panel and a reload keeps it. */
export const useOpenCandidate = () => useSearchParams().get(PARAM);

/** Opens someone in the panel of the job on the screen. null closes it. */
export function showCandidate(id: string | null) {
  const url = new URL(window.location.href);
  const wasOpen = url.searchParams.has(PARAM);
  if (id) url.searchParams.set(PARAM, id);
  else url.searchParams.delete(PARAM);
  if (id && !wasOpen) window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}
