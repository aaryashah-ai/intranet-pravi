import { OpenCandidate } from "@/features/recruitment/open-candidate";

export default async function Page({ params }: PageProps<"/recruitment/applications/[id]">) {
  return <OpenCandidate applicationId={(await params).id} />;
}
