import { redirect } from "next/navigation";
import { MyProfilePage } from "@/features/settings/my-profile-page";

export default async function Page({ params }: PageProps<"/settings/[section]">) {
  const { section } = await params;
  if (section !== "profile") redirect("/settings/profile");
  return <MyProfilePage />;
}
