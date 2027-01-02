import type { JobStatus, QuestionType } from "@/shared/lib/types";

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
/** How an emergency contact can be related to the person. */
export const RELATIONS = ["Father", "Mother", "Wife", "Husband", "Brother", "Sister", "Son", "Daughter", "Friend", "Other"];

export const CALL_RESULTS = [
  { value: "connected", label: "Connected" },
  { value: "no_answer", label: "No Answer" },
  { value: "call_back", label: "Callback Requested" },
  { value: "not_interested", label: "Not Interested" },
] as const;
export const NEXT_STEPS = [
  { value: "proceed", label: "Proceed" },
  { value: "reject", label: "Reject" },
] as const;
export const WORK_MODES = ["Office", "Hybrid", "Remote"];
export const DECLINE_REASONS = [
  "Not Specified",
  "Compensation",
  "Location",
  "Accepted Another Offer",
  "Staying in Current Role",
  "Role Not Suitable",
];

export const QUESTION_TYPES: { value: QuestionType; label: string }[] = [
  { value: "agreement", label: "Agree or Disagree" },
  { value: "rating", label: "Rating (1 to 5)" },
  { value: "yes_no", label: "Yes or No" },
  { value: "written", label: "Written Answer" },
];

/** Forms made at the start. A round without its own form uses the last one. */
export const ROUND_NAMES = ["Round 1", "Round 2", "Round 3"];
/** Questions a new round starts with. They can be changed under Standard Feedback Form. */
export const STARTER_QUESTIONS: { label: string; type: QuestionType }[] = [
  { label: "The candidate was able to communicate his/her thoughts clearly", type: "agreement" },
  { label: "The candidate was able to structure his/her thoughts", type: "agreement" },
  { label: "The candidate demonstrated the ability to break down complex problems into manageable components", type: "agreement" },
  { label: "The candidate demonstrated good awareness of current affairs", type: "agreement" },
  { label: "The candidate carries himself/herself in a professional manner", type: "agreement" },
  { label: "The candidate demonstrated confidence and composure during the interaction", type: "agreement" },
  { label: "The candidate maintained clarity and brevity in communication", type: "agreement" },
  { label: "The candidate is a cultural fit in terms of the organisation’s work environment and expectations", type: "agreement" },
  { label: "The candidate can potentially build a long-term career at Pravi", type: "agreement" },
  { label: "Background", type: "written" },
  { label: "Observations", type: "written" },
];

/** Answers to an agreement question. The backend accepts exactly these. */
export const AGREEMENT = ["Strongly Agree", "Agree", "Disagree", "Strongly Disagree", "Skipped"];

export const JOB_STATUSES: { value: JobStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "on_hold", label: "On Hold" },
  { value: "closed", label: "Closed" },
  { value: "draft", label: "Draft" },
];

export const DURATIONS = [
  { value: "30", label: "30 Minutes" },
  { value: "45", label: "45 Minutes" },
  { value: "60", label: "1 Hour" },
  { value: "90", label: "1 Hour 30 Minutes" },
];

/** Offer email to start from while no template is saved. HR reads and changes it before it goes out. */
export const STARTER_OFFER = {
  subject: "Your offer from Pravi Research: {{job_title}}",
  body: `Dear {{candidate_name}},

Thank you for the time you spent with us. As we said on the phone, we would like to offer you the role of {{job_title}} at Pravi Research.

Please reply to this email to let us know your decision, and the date you could join.

Regards,
Pravi Research`,
};
