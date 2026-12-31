import type { JoinerRow, JoinerStatus } from "@/shared/api/onboarding";
import { today } from "@/shared/lib/format";

type StatusTone = "wait" | "act" | "bad" | "good" | "off";
const STATUS: Record<JoinerStatus, [string, StatusTone]> = {
  creating: ["Creating account", "wait"],
  needs_help: ["Needs help", "bad"],
  sent: ["Forms sent", "wait"],
  to_verify: ["To verify", "act"],
  sent_back: ["Sent back", "wait"],
  done: ["Verified", "good"],
  stopped: ["Did not join", "off"],
};

export const joinerStep = (status: JoinerStatus) => STATUS[status][0];

export const isLate = ({ status, due_on }: Pick<JoinerRow, "status" | "due_on">) => (status === "sent" || status === "sent_back") && due_on < today();

export function JoinerBadge({ joiner }: { joiner: Pick<JoinerRow, "status" | "due_on"> }) {
  const [name, tone] = STATUS[joiner.status];
  const late = isLate(joiner);
  return (
    <span className="jn-badge" data-tone={late ? "bad" : tone}>
      {name}
      {late ? ", late" : ""}
    </span>
  );
}

/** Why the account could not be made, and what HR can do. The codes come from the backend. */
export function problemText(problem: string | null) {
  if (!problem) return "";
  if (problem.startsWith("intranet: ")) return problem.slice(10);
  const texts: Record<string, string> = {
    google_no_licence: "There is no free Google licence. Buy one, then try again.",
    google_address_taken: "This Google address already belongs to somebody else. Choose another one.",
    google_not_allowed: "Google did not allow this. The rights of the technical account have to be checked.",
    google_auth_failed: "The connection to Google does not work. The key has to be checked.",
    daily_limit: "Today's limit for new accounts is reached. It goes on by itself tomorrow.",
  };
  return texts[problem] ?? "Google did not answer as expected. Try again, or make the account in Google by hand.";
}
