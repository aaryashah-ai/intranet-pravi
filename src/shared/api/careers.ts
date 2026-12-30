/** Public pages. They are built on the server, which talks to the backend directly. */
import "server-only";

const BACKEND = (process.env.BACKEND_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

export interface PublicJob {
  slug: string;
  title: string;
  location: string;
  /** Without formatting, for places that cannot show it. */
  description: string;
  /** With formatting. The backend builds it from our own text, and escapes everything else. */
  description_html: string;
  department_name: string;
}
export interface Consent {
  version: string;
  text: string;
}

/** null when there is no such page, or the backend says it is not available. */
async function read<T>(path: string): Promise<T | null> {
  const response = await fetch(`${BACKEND}/api/v1/careers${path}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return (await response.json()) as T;
  if (response.status === 404 || response.status === 503) return null;
  throw new Error(`Careers request failed (${response.status})`);
}

export async function loadPublicJobs(): Promise<PublicJob[]> {
  const jobs: PublicJob[] = [];
  for (;;) {
    const page = await read<{ items: PublicJob[]; total: number }>(`/jobs/?limit=100&offset=${jobs.length}`);
    if (!page?.items.length) return jobs;
    jobs.push(...page.items);
    if (jobs.length >= page.total) return jobs;
  }
}
export const loadPublicJob = (slug: string, trackingCode?: string) =>
  read<PublicJob>(`/jobs/${encodeURIComponent(slug)}/${trackingCode ? `?tracking_code=${encodeURIComponent(trackingCode)}` : ""}`);
/** null until the company has set up public applications. */
export const loadConsent = () => read<Consent>("/consent/");
