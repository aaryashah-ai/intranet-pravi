import { LeaveDetailPage } from "@/features/hrms/leave-detail";

export default async function Page({ params }: PageProps<"/leave/requests/[id]">) {
  return <LeaveDetailPage id={(await params).id} />;
}
