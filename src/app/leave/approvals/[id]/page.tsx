import { LeaveDetailPage } from "@/features/hrms/leave-detail";

export default async function Page({ params, searchParams }: PageProps<"/leave/approvals/[id]">) {
  const { answer, key } = await searchParams;
  const how = answer === "accept" || answer === "reject" ? answer : null;
  return <LeaveDetailPage id={(await params).id} deciding answer={how ? { how, key: typeof key === "string" ? key : undefined } : undefined} />;
}
