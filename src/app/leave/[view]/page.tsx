import { LeavePage } from "@/features/hrms/leave-page";

export default async function Page({ params }: PageProps<"/leave/[view]">) {
  return <LeavePage {...await params} />;
}
