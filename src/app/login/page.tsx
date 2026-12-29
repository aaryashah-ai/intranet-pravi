import type { Metadata } from "next";
import { LoginPage } from "@/features/login/login-page";

export const metadata: Metadata = { title: "Sign in · Pravi Intranet" };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({ searchParams }: PageProps<"/login">) {
  const { error, notice } = await searchParams;
  return <LoginPage error={first(error)} notice={first(notice)} />;
}
