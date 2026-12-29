import { LeaveDetailPage } from "@/features/hrms/leave-detail";

export default async function Page({ params }: PageProps<"/leave/approvals/[id]">) {
  return <LeaveDetailPage id={(await params).id} deciding />;
}
