import { redirect } from "next/navigation";
import { MyDocumentsPage } from "@/features/onboarding/staff-documents";
import { MyProfilePage } from "@/features/settings/my-profile-page";

export default async function Page({ params }: PageProps<"/settings/[section]">) {
  const { section } = await params;
  if (section === "documents") return <MyDocumentsPage />;
  if (section !== "profile") redirect("/settings/profile");
  return <MyProfilePage />;
}
