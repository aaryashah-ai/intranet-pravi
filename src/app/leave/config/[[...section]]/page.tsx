import { ConfigPage } from "@/features/hrms/config-page";

export default async function Page({ params }: PageProps<"/leave/config/[[...section]]">) {
  const [section, person] = (await params).section ?? [];
  return <ConfigPage section={section ?? "holidays"} person={person} />;
}
