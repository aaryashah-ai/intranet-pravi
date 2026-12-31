import { JobFormsPage } from "@/features/recruitment/job-forms-page";

export default async function Page({ params }: PageProps<"/recruitment/jobs/[jobId]/settings">) {
  return <JobFormsPage {...await params} />;
}
