import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ApplyForm } from "@/features/careers/apply-form";
import { loadConsent, loadPublicJob } from "@/shared/api/careers";

type Props = PageProps<"/careers/[slug]">;

/** Read once for both the page and its title. */
const load = cache(async (slug: string, code?: string) => loadPublicJob(slug, code));

/** The code in a tracking link says where the applicant came from. */
async function jobOf({ params, searchParams }: Props) {
  const [{ slug }, { tracking_code: code }] = await Promise.all([params, searchParams]);
  const trackingCode = typeof code === "string" ? code : undefined;
  return { trackingCode, job: await load(slug, trackingCode) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { job } = await jobOf(props);
  return job ? { title: `${job.title} · Pravi careers`, description: `${job.department_name}, ${job.location}` } : {};
}

export default async function Page(props: Props) {
  const { job, trackingCode } = await jobOf(props);
  if (!job) notFound();
  const consent = await loadConsent();
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  return (
    <>
      <Link href="/careers" className="pv-back">
        ← All roles
      </Link>
      <h1>{job.title}</h1>
      <p className="lead">
        {job.department_name} · {job.location}
      </p>
      <div className="about pv-md" dangerouslySetInnerHTML={{ __html: job.description_html }} />
      {consent && siteKey ? (
        <ApplyForm slug={job.slug} jobTitle={job.title} consent={consent} siteKey={siteKey} trackingCode={trackingCode} />
      ) : (
        <p className="note">Online applications are not open yet. Please look again soon.</p>
      )}
    </>
  );
}
