"use client";

import { ChevronDown, Ellipsis } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { MenuButton } from "@/shared/ui/menu-button";
import { JOB_STATUSES } from "@/shared/config/options";
import { can, canAny } from "@/shared/lib/access";
import { useOpenCandidate } from "@/shared/lib/candidate-panel";
import { nameOf } from "@/shared/lib/people";
import { candidatesForJob } from "@/shared/lib/selectors";
import {
  APPLICANTS,
  applicantsOf,
  candidatesAt,
  candidatesIn,
  candidatesInRound,
  firstPlace,
  isLookBack,
  jobDates,
  jobHref,
  NOT_SELECTED,
  placeFrom,
  placesIn,
  roundsOf,
  samePlace,
  STAGES,
  stageOf,
  tabLabel,
  todoAt,
  versionsOf,
  type Place,
} from "@/shared/lib/stages";
import type { Candidate, Job } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { CandidateList } from "./candidate-list";
import { CandidatePanel } from "./candidate-panel";
import { JobDialog } from "./dialogs/job-dialog";
import { ResumeZipDialog } from "./dialogs/resume-zip-dialog";
import { Facts } from "./facts";
import { PostingChips } from "./posting-chips";

const [APPLICATION] = STAGES;
/** Everyone who applied is one tab, whatever step they are at now. */
const APPLIED: Place = { step: "applied", round: null };
const byWaiting = (a: Candidate, b: Candidate) => a.stepSince.localeCompare(b.stepSince);

/** One version of a job: six stages on top, the steps of the open stage under them, then the people. */
export function JobPage({ jobId, place: placeId }: { jobId: string; place?: string }) {
  const { data } = useApp();
  const router = useRouter();
  const openId = useOpenCandidate();
  const job = data.jobs.find((j) => j.id === jobId);
  const people = candidatesForJob(data, jobId);
  const everyone = placeId === APPLICANTS;
  // chosen when the page opens, so that finishing the last person on a tab does not lead to another one
  const address = jobHref(jobId) + (placeId ?? "");
  const choose = () => {
    const asked = placeId && !everyone ? placeFrom(placeId) : null;
    return {
      address,
      place: everyone ? null : (asked ?? firstPlace(data, jobId)),
      // an old link, or a round nobody has reached
      isUnknown: !!placeId && !everyone && (!asked || (asked.round ?? 1) > roundsOf(people).length),
    };
  };
  const [tab, setTab] = useState(choose);
  if (tab.address !== address) setTab(choose());
  const { place, isUnknown } = tab;

  useEffect(() => {
    if (!job) router.replace("/recruitment/jobs");
    else if (isUnknown) router.replace(jobHref(jobId));
  }, [job, jobId, isUnknown, router]);
  if (!job || isUnknown) return null;

  const shown = place ? candidatesAt(people, place).sort(byWaiting) : applicantsOf(people);
  // they are still in screening, but whoever schedules round 1 wants to know who is on the way
  const onTheWay =
    place?.step === "schedule_pending" && place.round === 1 ? candidatesAt(people, { step: "approval_pending", round: null }) : [];
  const open = people.find((c) => c.id === openId);
  return (
    <>
      <JobHeader job={job} people={people} />
      <StageTiles jobId={jobId} people={people} place={place} />
      <StepTabs jobId={jobId} people={people} place={place} />
      <CandidateList
        key={place ? jobHref(jobId, place) : APPLICANTS}
        candidates={shown}
        at={place?.step}
        sameStep={!!place && !isLookBack(place)}
        // shortlisted people are looked up there and worked on in the tabs after it
        withActions={!!place && place.step !== "shortlisted"}
        empty={place ? "Nobody is here right now." : "Nobody has applied yet."}
      />
      {place?.step === "schedule_pending" && place.round === 1 ? (
        // only hidden when empty, because the list closes the panel after its last person
        <section className="mt-7" hidden={!onTheWay.length}>
          <h2 className="pv-listhead">
            Waiting for Approval <em>{onTheWay.length}</em>
          </h2>
          <CandidateList candidates={onTheWay.sort(byWaiting)} at="approval_pending" sameStep empty="" />
        </section>
      ) : null}
      <AnimatePresence>{open ? <CandidatePanel candidate={open} at={place ?? APPLIED} /> : null}</AnimatePresence>
    </>
  );
}

function JobHeader({ job, people }: { job: Job; people: Candidate[] }) {
  const { data, me, openDialog } = useApp();
  const router = useRouter();
  const versions = versionsOf(data.jobs, job).sort((a, b) => b.versionNo - a.versionNo);
  const lost = candidatesIn(people, NOT_SELECTED).length;
  const statusOf = ({ status }: Job) => JOB_STATUSES.find((s) => s.value === status)!.label;
  return (
    <div className="pv-jobtop">
      <Link href="/recruitment/jobs" className="pv-back">
        ← All Jobs
      </Link>
      <div>
        <div>
          <h1>{job.title}</h1>
          <Facts
            look="strip"
            rows={[
              ["Department", job.department],
              ["Location", job.location],
              ["Manager", job.managerId && nameOf(job.managerId)],
              ["HR", job.hrOwnerId && nameOf(job.hrOwnerId)],
              ["Status", statusOf(job)],
              ["Dates", jobDates(job)],
            ]}
          />
          {lost ? (
            <p className="lists">
              <Link href={jobHref(job.id, firstPlace(data, job.id, [NOT_SELECTED]))}>Not Selected ({lost})</Link>
            </p>
          ) : null}
        </div>
        <div className="acts">
          {versions.length > 1 ? (
            <MenuButton
              label={`Version ${job.versionNo}. Open another version`}
              items={versions.map((v) => ({
                label: `Version ${v.versionNo}, ${statusOf(v).toLowerCase()}, ${jobDates(v).replace("From", "from")}`,
                onClick: () => router.push(jobHref(v.id)),
              }))}
            >
              Version {job.versionNo}
              <ChevronDown className="size-4" />
            </MenuButton>
          ) : null}
          {canAny(me, "jobs.create", "jobs.update", "candidates.create") ? (
            <>
              {can(me, "jobs.update") ? <PostingChips job={job} /> : null}
              {canAny(me, "jobs.update", "jobs.delete") ? <Button onClick={() => openDialog(<JobDialog job={job} />)}>Edit Job</Button> : null}
              <MenuButton
                label="More for this job"
                items={[
                  ...(can(me, "candidates.create")
                    ? [
                        { label: "Add Referred Candidates", onClick: () => openDialog(<ResumeZipDialog job={job} referred />) },
                        { label: "Import Candidates", onClick: () => openDialog(<ResumeZipDialog job={job} />) },
                      ]
                    : []),
                  ...(can(me, "jobs.create") ? [{ label: "Open a New Version", onClick: () => openDialog(<JobDialog again={versions[0]} />) }] : []),
                ]}
              >
                <Ellipsis className="size-4" />
              </MenuButton>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

interface StepsProps {
  jobId: string;
  people: Candidate[];
  /** null on the tab with everyone who applied. */
  place: Place | null;
}

/** The six stages. An orange dot marks the ones with work for the signed-in person. */
function StageTiles({ jobId, people, place }: StepsProps) {
  const { data } = useApp();
  return (
    <nav aria-label="Stages" className="pv-tiles">
      {STAGES.map((stage) => {
        const todo = roundsOf(people)
          .flatMap((round) => (round === 1 || stage.id === "interviews" ? placesIn(stage, round) : []))
          .reduce((sum, p) => sum + todoAt(data.todo, jobId, p), 0);
        const first = firstPlace(data, jobId, [stage]);
        const isOpen = place ? stageOf(place.step) === stage : stage === APPLICATION;
        return (
          <Link
            key={stage.id}
            href={jobHref(jobId, stage === APPLICATION && !candidatesAt(people, first).length ? APPLICANTS : first)}
            scroll={false}
            aria-current={isOpen ? "page" : undefined}
          >
            <span>{stage.label}</span>
            {todo ? (
              <i title={`${todo} Waiting for You`}>
                <span className="sr-only">{todo} waiting for you</span>
              </i>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** The steps of the open stage. An orange number means it waits for the signed-in person. */
function StepTabs({ jobId, people, place }: StepsProps) {
  const { data } = useApp();
  const stage = place ? stageOf(place.step) : APPLICATION;
  const rounds = roundsOf(people);
  return (
    <div className="pv-places">
      {place?.round && rounds.length > 1 ? (
        <nav aria-label="Rounds" className="rounds">
          {rounds.map((round) => {
            const steps = placesIn(stage, round);
            const here = steps.filter((p) => candidatesAt(people, p).length);
            // the same step in the other round, unless nobody is there
            const same = { step: place.step, round };
            const target = here.some((p) => samePlace(p, same)) ? same : (here[0] ?? same);
            return (
              <Link key={round} href={jobHref(jobId, target)} scroll={false} aria-current={round === place.round ? "page" : undefined}>
                Round {round}
                <em>{candidatesInRound(people, round).length}</em>
              </Link>
            );
          })}
        </nav>
      ) : null}
      <nav aria-label="Steps" className="pv-sub">
        {stage === APPLICATION ? (
          <Link href={jobHref(jobId, APPLICANTS)} scroll={false} aria-current={place ? undefined : "page"}>
            Applied<em>{applicantsOf(people).length}</em>
          </Link>
        ) : null}
        {placesIn(stage, place?.round ?? 1).map((p) => (
          <Link key={p.step} href={jobHref(jobId, p)} scroll={false} aria-current={place && samePlace(p, place) ? "page" : undefined}>
            {tabLabel(p)}
            <em data-todo={todoAt(data.todo, jobId, p) ? "" : undefined}>{candidatesAt(people, p).length}</em>
          </Link>
        ))}
      </nav>
    </div>
  );
}
