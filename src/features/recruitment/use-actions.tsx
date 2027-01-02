"use client";

import { useRouter } from "next/navigation";
import { can, canLogCalls, isStaff, isSuperAdmin } from "@/shared/lib/access";
import { newRequestId } from "@/shared/api/client";
import { answerApproval, confirmInterview, decideReview, moveCandidates, type CandidateFile, type EmailKind, type Move } from "@/shared/api/recruitment";
import { plural } from "@/shared/lib/format";
import { currentRound, isMyRound, isSkipPending, needsConfirmation, needsFeedback } from "@/shared/lib/selectors";
import { newEmployeeHref } from "@/shared/lib/stages";
import type { Candidate } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import type { MenuItem } from "@/shared/ui/menu-button";
import { StartDialog } from "@/features/onboarding/start-dialog";
import { ApprovalDialog, NotApprovedDialog } from "./dialogs/approval-dialogs";
import { AssignDialog, SplitDialog } from "./dialogs/assign-dialog";
import { CallDialog } from "./dialogs/call-dialog";
import { CandidateEmailDialog } from "./dialogs/candidate-email-dialog";
import { MoveDialog, type ExplainedMove } from "./dialogs/move-dialog";
import {
  AcceptedDialog,
  DidNotJoinDialog,
  JoinedDialog,
  JoiningDateDialog,
  OfferCallDialog,
  OfferDeclinedDialog,
  OfferEmailDialog,
  OfferRejectedDialog,
} from "./dialogs/offer-dialogs";
import { OtherRoleDialog } from "./dialogs/other-role-dialog";
import { CancelInterviewDialog, NotHeldDialog, SkipDialog, WaiveDialog } from "./dialogs/reason-dialogs";
import { ScheduleDialog } from "./dialogs/schedule-dialog";
import { useRefresh } from "./use-refresh";

const MAX_ROUNDS = 6;

/**
 * What one person can do next. In every step the buttons keep the same places:
 * the way forward first, another way second, no last. Milder ways to say no are behind its arrow,
 * and what is rarely needed is under the dots.
 */
export interface Actions {
  main?: MenuItem;
  other?: MenuItem;
  no?: MenuItem;
  /** Behind the arrow of "no". */
  away?: MenuItem[];
  /** Under the dots. */
  more?: MenuItem[];
}

interface Options {
  /** Opens the feedback form of one interview. */
  onGiveFeedback: (interviewId: string) => void;
}

/** Works out the buttons for one candidate, or for several people at the same step. */
export function useActions({ onGiveFeedback }: Options) {
  const { me, run, reload, openDialog } = useApp();
  const router = useRouter();
  const refresh = useRefresh();
  const staff = isStaff(me);
  const mayAssign = can(me, "review_assignments.create");
  const maySchedule = can(me, "interviews.create");
  const mayMove = can(me, "interviews.update") || staff;
  const mayConfirm = can(me, "interviews.update");
  const mayCancel = can(me, "interviews.delete");
  // offers: calls and the offer email are added, the answer and the joining date are changed
  const mayOffer = can(me, "offers.create");
  const mayAnswer = can(me, "offers.update");

  /** A move that needs no explanation. */
  const move = async (people: Candidate[], to: Move, done: string) => {
    const moved = await run(async () => {
      try {
        await moveCandidates(newRequestId(), people, to);
      } catch (problem) {
        // someone else may have moved them, so show where they are now
        void reload();
        throw problem;
      }
      await refresh(people);
    }, done);
    return moved && people.length === 1;
  };
  const explain = (people: Candidate[], to: ExplainedMove) => openDialog(<MoveDialog people={people} move={to} />);

  const decide = (candidate: Candidate, shortlist: boolean) =>
    run(
      async () => {
        await decideReview(candidate.myReviewId!, shortlist ? "shortlist" : "not_shortlist");
        await refresh([candidate]);
      },
      shortlist ? `${candidate.name} shortlisted, now in screening` : `${candidate.name} not shortlisted`,
    );

  /** many: buttons for a selection, even when only one person is ticked. */
  return function actionsFor(people: Candidate[], many = false, file?: CandidateFile, onFileChanged?: () => void): Actions {
    const [candidate] = people;
    const single = many ? null : candidate;
    const { name, round } = candidate;
    const who = people.length === 1 ? name : plural(people.length, "person", "people");
    const booked = single && currentRound(single);
    const mine = !!booked && isMyRound(booked, me);

    const reject = { label: "Reject", onClick: () => explain(people, "rejected") };
    const hold = { label: "Put on Hold", onClick: () => explain(people, "on_hold") };
    const withdrew = { label: "Mark as Withdrawn", onClick: () => explain(people, "withdrawn") };
    /** HR phones the moment someone is picked for an offer. */
    const makeOffer = {
      label: "Proceed to Offer",
      onClick: async () => {
        if ((await move(people, "call_pending", `${who} moved to offer`)) && mayOffer) openDialog(<OfferCallDialog candidate={candidate} />);
      },
    };
    const interviewAgain = (label: string) => ({
      label,
      onClick: () => move(people, "schedule_pending", `${who} moved back to scheduling`),
    });
    const sendTo = (label: string) => ({ label, onClick: () => openDialog(<AssignDialog candidates={people} />) });
    const askTo = (label: string) => ({ label, onClick: () => openDialog(<ApprovalDialog people={people} />) });
    const split = { label: "Distribute to Reviewers", onClick: () => openDialog(<SplitDialog candidates={people} />) };
    /** One email each time someone comes to a step. After that the button is gone. */
    const writeTo = (kind: EmailKind, label: string) =>
      single && file && !file.emails.some((email) => email.kind === kind && Date.parse(email.created_at) >= Date.parse(single.stepSince))
        ? { label, onClick: () => openDialog(<CandidateEmailDialog candidate={single} kind={kind} onSent={() => onFileChanged?.()} />) }
        : undefined;
    const forStaff = (actions: Actions): Actions => (staff ? actions : {});

    switch (candidate.step) {
      case "applied":
        return {
          main: mayAssign ? sendTo("Assign Reviewer") : undefined,
          other: mayAssign && people.length > 1 ? split : undefined,
          no: staff ? reject : undefined,
          away: staff ? [withdrew] : [],
        };

      case "shortlist_pending": {
        const away = staff ? [withdrew] : [];
        if (!single?.myReviewId) return { other: mayAssign ? sendTo("Change Reviewer") : undefined, more: away };
        return {
          main: { label: "Shortlist", onClick: () => decide(single, true) },
          no: {
            label: "Do Not Shortlist",
            onClick: () =>
              openDialog(
                <ConfirmDialog
                  title={`Do Not Shortlist ${name}?`}
                  note="They leave this job and move to Not Selected."
                  confirmLabel="Do Not Shortlist"
                  onConfirm={() => decide(single, false)}
                />,
              ),
          },
          away,
          more: [
            { label: "Shortlist for Another Role", onClick: () => openDialog(<OtherRoleDialog candidate={single} />) },
            ...(mayAssign ? [sendTo("Change Reviewer")] : []),
          ],
        };
      }

      case "screening_pending":
        return forStaff({
          main: single && canLogCalls(me) ? { label: "Log Call", onClick: () => openDialog(<CallDialog candidate={single} />) } : undefined,
          no: reject,
          away: [withdrew],
        });

      case "screened":
        return forStaff({ main: askTo("Send for Approval"), no: reject, away: [withdrew] });

      case "approval_pending":
        if (single && single.approverId === me.id) {
          return {
            main: {
              label: "Approve",
              onClick: () =>
                run(async () => {
                  await answerApproval(newRequestId(), single.id, "approved");
                  await refresh([single]);
                }, `${name} approved for round 1`),
            },
            no: { label: "Decline Approval", onClick: () => openDialog(<NotApprovedDialog candidate={single} />) },
            more: staff ? [askTo("Change Approver"), reject, withdrew] : [],
          };
        }
        return forStaff({ other: askTo("Change Approver"), no: reject, away: [withdrew] });

      case "schedule_pending":
        return {
          main:
            single && maySchedule
              ? { label: `Schedule Round ${round}`, onClick: () => openDialog(<ScheduleDialog candidate={single} />) }
              : undefined,
          more: staff ? [withdrew] : [],
        };

      case "scheduled":
        if (!booked || !(mayMove || mayCancel)) return {};
        return {
          other: mayMove ? { label: "Edit Interview", onClick: () => openDialog(<ScheduleDialog candidate={candidate} moving={booked} />) } : undefined,
          more: mayCancel
            ? [{ label: "Cancel Interview", onClick: () => openDialog(<CancelInterviewDialog candidate={candidate} round={booked} />) }]
            : [],
        };

      case "conducted":
        if (!booked || !needsConfirmation(booked) || !(mine || mayConfirm)) return {};
        return {
          main: {
            label: "Confirm Interview",
            onClick: async () => {
              const confirmed = await run(async () => {
                await confirmInterview(newRequestId(), booked, true);
                await refresh([candidate]);
              }, "Interview confirmed");
              if (confirmed && mine && !booked.complete) onGiveFeedback(booked.id);
            },
          },
          no: { label: "Mark as Not Held", onClick: () => openDialog(<NotHeldDialog candidate={candidate} round={booked} />) },
        };

      case "feedback_pending":
        if (!booked || !needsFeedback(booked)) return {};
        if (mine) {
          return {
            main: { label: "Give Feedback", onClick: () => onGiveFeedback(booked.id) },
            more: isSkipPending(booked)
              ? []
              : [{ label: "Request to Skip Feedback", onClick: () => openDialog(<SkipDialog candidate={candidate} round={booked} />) }],
          };
        }
        return {
          more: isSuperAdmin(me)
            ? [{ label: "Waive Feedback", onClick: () => openDialog(<WaiveDialog candidate={candidate} round={booked} />) }]
            : [],
        };

      case "feedback_submitted":
        return forStaff({
          main: makeOffer,
          other: (round ?? 0) < MAX_ROUNDS ? interviewAgain("Schedule Next Round") : undefined,
          no: reject,
          away: [hold, withdrew],
        });

      case "call_pending":
        return forStaff({
          main: single && mayOffer ? { label: "Log Offer Call", onClick: () => openDialog(<OfferCallDialog candidate={single} />) } : undefined,
          more: [hold],
        });

      case "called":
        if (!single || !mayOffer) return {};
        return forStaff({
          main: { label: "Send Offer Email", onClick: () => openDialog(<OfferEmailDialog candidate={single} />) },
          more: [{ label: "Mark as Declined", onClick: () => openDialog(<OfferDeclinedDialog candidate={single} />) }],
        });

      case "offer_sent": {
        if (!single) return {};
        const accepted = { label: "Mark as Accepted", onClick: () => openDialog(<AcceptedDialog candidate={single} />) };
        const again = { label: "Resend Offer Email", onClick: () => openDialog(<OfferEmailDialog candidate={single} />) };
        const failed = single.offerEmail === "failed";
        const resend = failed && mayOffer;
        return forStaff({
          main: resend ? again : mayAnswer ? accepted : undefined,
          other: resend && mayAnswer ? accepted : undefined,
          no: mayAnswer ? { label: "Mark as Declined", onClick: () => openDialog(<OfferRejectedDialog candidate={single} />) } : undefined,
        });
      }

      case "on_hold": {
        const onHoldEmail = writeTo("on_hold", "Send On-Hold Email");
        return forStaff({
          main: makeOffer,
          other: (round ?? 0) < MAX_ROUNDS ? interviewAgain("Return to Interviews") : undefined,
          no: reject,
          more: onHoldEmail ? [onHoldEmail] : [],
          away: [withdrew],
        });
      }

      case "accepted": {
        if (!single) return {};
        const { onboarding } = single;
        const showOnboarding =
          onboarding && can(me, "onboarding.read")
            ? { label: "View Onboarding", onClick: () => router.push(`/people/joiners/${onboarding.id}`) }
            : undefined;
        if (single.joinedAt) {
          if (onboarding || single.hasEmployee || !can(me, "people.create")) return forStaff({ main: showOnboarding });
          return forStaff({ main: { label: "Create Employee Account", onClick: () => router.push(newEmployeeHref(single.id)) } });
        }
        const joined = { label: "Mark as Joined", onClick: () => openDialog(<JoinedDialog candidate={single} />) };
        const date = {
          label: single.joiningOn ? "Change Joining Date" : "Set Joining Date",
          onClick: () => openDialog(<JoiningDateDialog candidate={single} />),
        };
        const no = { label: "Mark as No-Show", onClick: () => openDialog(<DidNotJoinDialog candidate={single} />) };
        // the backend leaves this access out where onboarding is switched off
        const mayStart = !onboarding && can(me, "onboarding.create") && can(me, "people.create");
        if (!mayAnswer) return forStaff({ main: showOnboarding });
        if (mayStart) {
          const start = () => openDialog(<StartDialog applicationId={single.id} name={name} onStarted={() => refresh([single])} />);
          return forStaff({ main: { label: "Start Onboarding", onClick: start }, no, more: [date] });
        }
        if (showOnboarding) return forStaff({ main: showOnboarding, no, more: [date] });
        // Joining is recorded by itself once HR has verified the forms. Only without onboarding does somebody say so.
        return forStaff({ main: !onboarding && !can(me, "onboarding.read") ? joined : undefined, no, more: [date] });
      }

      case "rejected":
        return forStaff({
          main: writeTo("rejection", "Send Rejection Email"),
          other: { label: "Reinstate", onClick: () => explain(people, "back") },
        });

      case "withdrawn":
        return forStaff({ other: { label: "Reinstate", onClick: () => explain(people, "back") } });

      default:
        return {};
    }
  };
}

/** Whether there is a button, not only something under the dots. */
export const hasButtons = ({ main, other, no }: Actions) => !!(main || other || no);

export const hasActions = (actions: Actions) => hasButtons(actions) || !!actions.more?.length;
