import { JobPage } from "@/features/recruitment/job-page";

export default async function Page({ params }: PageProps<"/recruitment/jobs/[jobId]/[place]">) {
  return <JobPage {...await params} />;
}
