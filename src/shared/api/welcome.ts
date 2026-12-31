/**
 * The page behind the first email, for somebody who cannot sign in yet. They come in with a private link,
 * so nothing here goes through the intranet's API client or its sign-in.
 */
import { ApiError } from "./client";

const BASE = "/api/v1/welcome";

export interface Welcome {
  practice: boolean;
  full_name: string;
  job_title: string;
  joining_on: string | null;
  due_on: string;
  hr_name: string;
  company_email: string;
  /** HR made the Google account in Google itself. */
  by_hand: boolean;
}

async function request<T>(path: string, link: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/${path}`, {
      method: "POST",
      credentials: "omit",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ key: link }),
    });
  } catch {
    throw new ApiError("We could not reach the server. Check your connection and try again.", 0);
  }
  if (response.ok) return (await response.json()) as T;
  const detail = await response.json().then((data: { detail?: unknown }) => data.detail, () => undefined);
  const text =
    typeof detail === "string" && response.status !== 500
      ? detail.replace(/\.?$/, ".")
      : "Something went wrong on our side. Please try again in a minute.";
  throw new ApiError(text, response.status);
}

export const loadWelcome = (link: string) => request<Welcome>("", link);
export const showPassword = (link: string) => request<{ password: string | null }>("password/", link);
