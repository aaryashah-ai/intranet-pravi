import type { Metadata } from "next";
import Link from "next/link";
import { loadPublicJobs } from "@/shared/api/careers";

export const metadata: Metadata = { title: "Careers · Pravi Research", description: "Open roles at Pravi Research." };

export default async function Page() {
  const jobs = await loadPublicJobs();
  return (
    <>
      <h1>Work with Us</h1>
      <p className="lead">{jobs.length ? "Choose a role to read more and apply." : "No roles are open right now. Please look again soon."}</p>
      <ul className="jobs">
        {jobs.map((job) => (
          <li key={job.slug}>
            <Link href={`/careers/${job.slug}`}>
              <b>{job.title}</b>
              <span>
                {job.department_name} · {job.location}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
