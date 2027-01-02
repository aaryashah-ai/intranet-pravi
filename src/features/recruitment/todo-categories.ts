import { can } from "@/shared/lib/access";
import { nameOf } from "@/shared/lib/people";
import { accessRequests } from "@/shared/lib/selectors";
import { candidateHref } from "@/shared/lib/stages";
import type { AppData, Me, TodoKind } from "@/shared/lib/types";
import { todoHref, todoTime, todoTitle } from "./todo-text";

/**
 * In the order of hiring. A category keeps its colour when others are empty. Neighbours were checked to stay apart
 * for colour-blind people, so check again after changing a colour or the order.
 */
export const CATEGORIES = [
  { id: "resumes", label: "Resumes", color: "#1a4fbd", kinds: ["applied", "shortlist"] },
  { id: "screening", label: "Screening Calls", color: "#e0701f", kinds: ["screening", "callback"] },
  { id: "approvals", label: "Approvals", color: "#0f8f78", kinds: ["screened", "approval"] },
  { id: "interviews", label: "Interviews", color: "#9250c9", kinds: ["schedule", "interview", "confirm"] },
  { id: "feedback", label: "Feedback and Decisions", color: "#c79200", kinds: ["feedback", "skip_request", "decide", "on_hold"] },
  { id: "offers", label: "Offers and Joining", color: "#cf4379", kinds: ["offer_call", "offer_email", "offer_email_failed", "offer_answer", "joining", "onboarding_start", "onboarding_help", "onboarding_verify", "onboarding_late", "onboarding_document", "onboarding_missing"] },
  { id: "posting", label: "Job Posts", color: "#3a93d6", kinds: ["posting"] },
] as const satisfies { id: string; label: string; color: string; kinds: TodoKind[] }[];

type CategoryId = (typeof CATEGORIES)[number]["id"];

/** A new kind of work without a category does not compile. */
type Missing = Exclude<TodoKind, (typeof CATEGORIES)[number]["kinds"][number]>;
const categoryOf = (kind: [Missing] extends [never] ? TodoKind : never): CategoryId =>
  CATEGORIES.find((c) => (c.kinds as readonly TodoKind[]).includes(kind))!.id;

export interface Task {
  key: string;
  href: string;
  title: string;
  job: string;
  time?: string;
  /** How many people or sites it is about. */
  count: number;
  /** Left out for an interview that is still to come. */
  waitingSince?: string;
}

export interface Category {
  id: CategoryId;
  label: string;
  color: string;
  tasks: Task[];
  count: number;
}

/** This person's work by category. A category without work is left out. */
export function todoCategories(data: AppData, me: Me): Category[] {
  const tasks: (Task & { category: CategoryId })[] = data.todo.map((todo) => ({
    category: categoryOf(todo.kind),
    key: [todo.kind, todo.jobId, todo.step, todo.round, todo.interviewId].join(),
    href: todoHref(todo),
    title: todoTitle(todo),
    job: !todo.jobId && todo.count > 1 ? "New Joiners" : todo.versions > 1 ? `${todo.jobTitle}, Version ${todo.versionNo}` : todo.jobTitle,
    time: todoTime(todo),
    count: todo.count,
    waitingSince: todo.kind === "interview" ? undefined : todo.since,
  }));
  if (can(me, "confidential_feedback.update")) {
    for (const { candidate, round, who } of data.jobs.flatMap((job) => accessRequests(data, job.id))) {
      tasks.push({
        category: "feedback",
        key: `access-${round.id}-${who}`,
        href: candidateHref(candidate),
        title: `Feedback Access Request: ${nameOf(who)} for ${candidate.name}`,
        job: candidate.jobTitle,
        count: 1,
      });
    }
  }
  return CATEGORIES.map(({ id, label, color }) => {
    const own = tasks.filter((task) => task.category === id);
    return { id, label, color, tasks: own, count: own.reduce((sum, task) => sum + task.count, 0) };
  }).filter((category) => category.count > 0);
}
