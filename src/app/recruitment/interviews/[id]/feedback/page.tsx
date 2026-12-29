import { FeedbackPage } from "@/features/recruitment/feedback-page";

/** Opened by the Give feedback button and by the daily reminder email. */
export default async function Page({ params }: PageProps<"/recruitment/interviews/[id]/feedback">) {
  return <FeedbackPage interviewId={(await params).id} />;
}
