"use client";

import { Check, Clock, Ellipsis, Eye, FileText, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { chosen, NOBODY, orNobody, personOptions, TWO_COLUMNS } from "@/features/recruitment/dialogs/shared";
import {
  changeJoiner,
  checkAnswers,
  joinerFileUrl,
  loadJoiner,
  loadOnboardingSetup,
  practiceLink,
  sendBack,
  sendSignInAgain,
  stopJoiner,
  tryAccountAgain,
  verifyJoiner,
  type Joiner,
  type JoinerAnswer,
  type JoinerFile,
  type JoinerResult,
  type TeamChoice,
} from "@/shared/api/onboarding";
import { ROLE_NAMES, can } from "@/shared/lib/access";
import { isDay } from "@/shared/lib/days";
import { formatDate, today } from "@/shared/lib/format";
import { useInOrder } from "@/shared/lib/use-in-order";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { errorText, useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { DateField } from "@/shared/ui/date-field";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField, Req, textareaClass } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { MenuButton } from "@/shared/ui/menu-button";
import { SelectField } from "@/shared/ui/select";
import { cn } from "@/shared/lib/cn";
import { FOCUS_RING } from "@/shared/ui/styles";
import { RoleField } from "./plan-fields";
import { PracticeLabel, WouldDialog } from "./practice";
import { AddressField, useAddressCheck } from "./start-dialog";
import { JoinerBadge, problemText } from "./status";

const given = (row: JoinerAnswer) => !!(row.value || row.files.length || row.later_on);
/** What HR has to look at. Empty optional questions need no answer from HR either. */
const matters = (row: JoinerAnswer) => row.is_required || given(row);
/** A required document that is not there. HR can start somebody without it. */
const isOwed = (row: JoinerAnswer) => row.kind === "file" && row.is_required && !row.files.length;

/** One new joiner: HR checks the forms here and then opens the intranet for them. */
export function JoinerPage({ id }: { id: string }) {
  const { me, openDialog, toast } = useApp();
  const mayChange = can(me, "onboarding.update");
  const { value: loaded, error, reload } = useLoaded(`joiner-${id}`, () => loadJoiner(id));
  const setup = useLoaded("onboarding-new", () => loadOnboardingSetup()).value;
  const [changed, setChanged] = useState<Joiner>();
  const [file, setFile] = useState<JoinerFile>();
  const [busy, setBusy] = useState("");
  /** Ticks that are on their way to the server. They show at once, so that HR can go down the list without waiting. */
  const [marks, setMarks] = useState<Record<string, "ok" | "open">>({});
  const inOrder = useInOrder();
  const saved = changed ?? loaded;
  const joiner = saved && { ...saved, answers: saved.answers.map((row) => (marks[row.id] ? { ...row, state: marks[row.id] } : row)) };

  // the account is made in the background, usually within a minute
  const creating = joiner?.status === "creating";
  useEffect(() => {
    if (!creating) return;
    const timer = setInterval(() => void loadJoiner(id).then(setChanged, () => undefined), 5000);
    return () => clearInterval(timer);
  }, [creating, id]);

  if (!joiner) return <LoadState error={error} onRetry={reload} />;

  const show = ({ joiner: next, would }: JoinerResult, title: string, done?: string) => {
    setChanged(next);
    if (would.length) openDialog(<WouldDialog title={title} would={would} />);
    else if (done) toast(done);
  };
  const act = async (name: string, work: () => Promise<JoinerResult>, title = "", done?: string) => {
    if (busy) return;
    setBusy(name);
    try {
      show(await inOrder(work), title, done);
    } catch (problem) {
      toast(errorText(problem), { durationMs: 7000 });
    }
    setBusy("");
  };
  /** One after the other, because every answer is saved together with the whole form. */
  const check = async (ids: string[], state: "ok" | "open") => {
    setMarks((now) => ({ ...now, ...Object.fromEntries(ids.map((row) => [row, state])) }));
    try {
      setChanged((await inOrder(() => checkAnswers(id, ids, state))).joiner);
    } catch (problem) {
      toast(errorText(problem), { durationMs: 7000 });
    }
    // unless it was pressed again in the meantime
    setMarks((now) => Object.fromEntries(Object.entries(now).filter(([row, mark]) => !(ids.includes(row) && mark === state))));
  };
  /** The page that the first email links to. */
  const openAsJoiner = async () => {
    const tab = window.open("about:blank", "_blank");
    try {
      const path = await practiceLink(id);
      if (tab) tab.location.href = path;
      else window.location.href = path;
    } catch (problem) {
      tab?.close();
      toast(errorText(problem));
    }
  };

  const { status } = joiner;
  const isOpen = status === "sent" || status === "sent_back";
  const canCheck = status === "to_verify" && mayChange;
  const toVerify = status === "to_verify";
  const hasLogin = isOpen || toVerify || status === "done";
  const rows = joiner.answers.filter(matters);
  const again = rows.filter((row) => row.state === "again");
  const owed = rows.filter(isOwed);
  // there is nothing to check in a document that is not there
  const toCheck = rows.filter((row) => !isOwed(row));
  const left = toCheck.filter((row) => row.state === "open");
  const progress = <Progress done={toCheck.length - left.length} all={toCheck.length} />;
  const askAgain = (row: JoinerAnswer) => openDialog(<AgainDialog joinerId={id} name={joiner.full_name} row={row} onSaved={setChanged} />);
  const menu = [
    ...(mayChange && (isOpen || toVerify) ? [{ label: "Change Details", onClick: () => openDialog(<DetailsDialog joiner={joiner} teams={setup?.teams ?? []} onSaved={setChanged} />) }] : []),
    ...(hasLogin && mayChange
      ? [{ label: "Send the Sign-In Email Again", onClick: () => void act("send", () => sendSignInAgain(id), "The sign-in email was sent again", "The email is on its way") }]
      : []),
    ...(!can(me, "onboarding.delete") || joiner.application_id || status === "stopped" || status === "creating"
      ? []
      : [
          {
            label: "Mark as No-Show",
            onClick: () =>
              openDialog(
                <ConfirmDialog
                  title={`${joiner.full_name} Does Not Join?`}
                  note="Their account closes and the documents are deleted after 30 days."
                  confirmLabel="Mark as No-Show"
                  onConfirm={() => void act("stop", () => stopJoiner(id), "", "Closed")}
                />,
              ),
          },
        ]),
  ];

  return (
    <>
      <Link className="jn-back" href="/people/joiners">
        ← New Joiners
      </Link>
      <header className="jn-head">
        <div>
          <h1>{joiner.full_name}</h1>
          <p>
            <JoinerBadge joiner={joiner} />
            {joiner.is_practice ? <PracticeLabel /> : null}
            <span>{joiner.job_title}</span>
            <span>{joiner.joining_on ? `Joins on ${formatDate(joiner.joining_on)}` : "No joining date yet"}</span>
            {joiner.application_id ? <Link href={`/recruitment/applications/${joiner.application_id}`}>Open in ATS</Link> : null}
          </p>
        </div>
        {joiner.is_practice && hasLogin && mayChange ? <Button onClick={() => void openAsJoiner()}>See It as the New Joiner</Button> : null}
        {menu.length ? (
          <MenuButton label="More actions" items={menu}>
            <Ellipsis className="size-4" />
          </MenuButton>
        ) : null}
      </header>

      <div className="jn-cols">
        <section className="jn-answers pv-panel" aria-label="Answers" data-marks={toVerify || rows.some((row) => row.state !== "open") || undefined}>
          {[...new Set(joiner.answers.map((row) => row.form))].map((form) => {
            const mine = joiner.answers.filter((row) => row.form === form);
            const asked = mine.filter((row) => matters(row) && !isOwed(row));
            const open = asked.filter((row) => row.state === "open");
            return (
              <div key={form}>
                <div className="jn-sec">
                  <h2>{form}</h2>
                  {toVerify && asked.length ? (
                    <span>
                      {asked.length - open.length} of {asked.length} checked
                    </span>
                  ) : null}
                  {canCheck && open.length ? <Button onClick={() => void check(open.map((row) => row.id), "ok")}>Mark All OK</Button> : null}
                </div>
                {mine.map((row) => (
                  <AnswerRow
                    key={row.id}
                    row={row}
                    canCheck={(canCheck && matters(row)) || (mayChange && status === "done" && row.files.length > 0 && row.state !== "ok")}
                    shown={file?.id}
                    onOpen={setFile}
                    onCheck={(state) => void check([row.id], state)}
                    onAgain={() => askAgain(row)}
                  />
                ))}
              </div>
            );
          })}
        </section>

        <aside>
          {file ? <Viewer file={file} onClose={() => setFile(undefined)} /> : null}
          {canCheck && again.length ? (
            <section className="jn-side pv-panel">
              <h2>To Correct ({again.length})</h2>
              {progress}
              <ul>
                {again.map((row) => (
                  <li key={row.id}>
                    <b>{row.label}</b>
                    {row.reason}
                  </li>
                ))}
              </ul>
              <Button variant="primary" busy={busy === "back"} onClick={() => void act("back", () => sendBack(id), "", `${joiner.full_name} can correct it now`)}>
                Send Back
              </Button>
            </section>
          ) : toVerify ? (
            <Verify
              key={joiner.id}
              joiner={joiner}
              left={left.length}
              owed={owed}
              progress={progress}
              busy={busy === "verify"}
              onVerify={(day) => void act("verify", () => verifyJoiner(id, day), `${joiner.full_name} is verified`, "Verified. The intranet is open for them")}
            />
          ) : status === "needs_help" ? (
            <NeedsHelp
              joiner={joiner}
              busy={busy}
              onTry={(name, values) => void act(name, () => tryAccountAgain(id, values), "", "Trying again")}
            />
          ) : (
            <section className="jn-side pv-panel">
              {isOpen ? (
                <>
                  <h2>{status === "sent" ? "Waiting for the Forms" : "Waiting for Corrections"}</h2>
                  <Facts
                    facts={[
                      ["Company email", joiner.company_email],
                      ["Private email", joiner.contact_email],
                      ["Needed by", formatDate(joiner.due_on)],
                      ["Filled in", `${rows.filter((row) => row.is_required && given(row)).length} of ${rows.filter((row) => row.is_required).length}`],
                    ]}
                  />
                </>
              ) : (
                <>
                  <h2>{status === "creating" ? "Creating the Account…" : status === "done" ? "Verified" : "No-Show"}</h2>
                  {status === "creating" && joiner.problem ? <p>{problemText(joiner.problem)}</p> : null}
                  {status === "stopped" && joiner.google_by_hand ? <p>If you made a Google account, close it in the Google Admin console.</p> : null}
                  {status === "done" && owed.length ? <Owed rows={owed} note="They are reminded every day." /> : null}
                  <Facts
                    facts={[
                      ["Company email", joiner.company_email],
                      ["Role", ROLE_NAMES[joiner.role]],
                      ["Team", joiner.team_name],
                      ["Reports to", joiner.manager_name],
                    ]}
                  />
                </>
              )}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

interface VerifyProps {
  joiner: Joiner;
  left: number;
  /** Documents that are not there. */
  owed: JoinerAnswer[];
  progress: ReactNode;
  busy: boolean;
  onVerify: (joiningOn: string | null) => void;
}

/** The documents somebody has not uploaded, and what happens about them. */
function Owed({ rows, note }: { rows: JoinerAnswer[]; note: string }) {
  return (
    <div className="jn-owed">
      <b>
        <Clock aria-hidden />
        {rows.length === 1 ? "1 Document Pending" : `${rows.length} Documents Pending`}
      </b>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>{row.label}</li>
        ))}
      </ul>
      <p>{note}</p>
    </div>
  );
}

/** How much of the forms HR has looked at. */
function Progress({ done, all }: { done: number; all: number }) {
  return (
    <div className="jn-progress" data-done={done === all || undefined}>
      <p>
        <b>{done}</b> of {all} checked
      </p>
      <progress value={done} max={all} aria-label="Answers checked" />
    </div>
  );
}

function Facts({ facts }: { facts: [string, string | null][] }) {
  return (
    <dl>
      {facts.map(([name, value]) =>
        value ? (
          <div key={name} data-wide={value.includes("@") || undefined}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

interface AnswerRowProps {
  row: JoinerAnswer;
  canCheck: boolean;
  /** The file that is open beside the answers. */
  shown?: string;
  onOpen: (file: JoinerFile) => void;
  onCheck: (state: "ok" | "open") => void;
  onAgain: () => void;
}

function AnswerRow({ row, canCheck, shown, onOpen, onCheck, onAgain }: AnswerRowProps) {
  const isOk = row.state === "ok" && given(row);
  return (
    <div className="jn-answer" data-state={matters(row) ? row.state : undefined}>
      {isOwed(row) && row.state !== "again" ? (
        // nothing to tick, because there is no file yet
        <span className="mark owed" role="img" aria-label="Pending">
          <Clock aria-hidden />
        </span>
      ) : canCheck ? (
        <button type="button" className="mark" aria-pressed={isOk} aria-label={`${row.label}: OK`} title={isOk ? "Checked" : "Mark as OK"} onClick={() => onCheck(isOk ? "open" : "ok")}>
          {row.state === "again" ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
        </button>
      ) : isOk ? (
        <span className="mark" role="img" aria-label="Checked">
          <Check aria-hidden />
        </span>
      ) : row.state === "again" ? (
        <span className="mark" role="img" aria-label="Asked again">
          <RotateCcw aria-hidden />
        </span>
      ) : null}
      <span className="q">{row.label}</span>
      <div className="a">
        {row.files.map((file) => (
          <button key={file.id} type="button" aria-pressed={shown === file.id} onClick={() => onOpen(file)}>
            <FileText aria-hidden />
            {file.file_name}
          </button>
        ))}
        {row.later_on ? <span>Comes on {formatDate(row.later_on)}</span> : null}
        {row.value ? <span>{row.kind === "date" ? formatDate(row.value) : row.value}</span> : null}
        {given(row) ? null : <span className="none">{isOwed(row) ? "Not uploaded yet" : row.is_required ? "Not filled in yet" : "–"}</span>}
        {row.state === "again" ? <small>{row.reason}</small> : null}
      </div>
      {canCheck ? (
        <button type="button" className="again" aria-label={`${row.label}: ask again`} onClick={onAgain}>
          {row.state === "again" ? "Edit Reason" : "Ask Again"}
        </button>
      ) : null}
    </div>
  );
}

function Viewer({ file, onClose }: { file: JoinerFile; onClose: () => void }) {
  const url = joinerFileUrl(file.id);
  return (
    <section className="jn-view pv-panel" aria-label={file.file_name}>
      <div>
        <b>{file.file_name}</b>
        <a href={url} target="_blank" rel="noreferrer">
          Open in a New Tab
        </a>
        <a href={`${url}?download=true`}>Download</a>
        <button type="button" aria-label="Close the document" onClick={onClose}>
          <X className="size-4" />
        </button>
      </div>
      {file.mime_type.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element -- private file from the backend
        <img key={file.id} src={url} alt={file.file_name} />
      ) : (
        <iframe key={file.id} src={`${url}#navpanes=0&view=FitH`} title={file.file_name} />
      )}
    </section>
  );
}

/** What HR most often has to say, by what is being sent back. The button is short, and what it writes is a whole sentence. */
const REASONS = {
  file: [
    ["Not readable", "It cannot be read. Please upload a clearer copy."],
    ["Wrong document", "This is not the right document. Please upload the right one."],
    ["Cut off", "Part of it is cut off. Please upload the whole page."],
    ["Expired", "It has expired. Please upload one that is still valid."],
  ],
  owed: [["Needed now", "We need this document now. Please upload it."]],
  text: [
    ["Not correct", "This is not correct. Please check it."],
    ["Incomplete", "Part of it is missing. Please fill in all of it."],
    ["Spelling", "Please check the spelling."],
  ],
};

interface AgainProps {
  joinerId: string;
  /** Who reads the reason. */
  name: string;
  row: JoinerAnswer;
  onSaved: (joiner: Joiner) => void;
}

function AgainDialog({ joinerId, name, row, onSaved }: AgainProps) {
  const { busy, error, setError, submit } = useSubmit();
  const [reason, setReason] = useState(row.reason ?? "");
  const id = useId();
  const reasons = REASONS[row.kind !== "file" ? "text" : row.files.length ? "file" : "owed"];
  return (
    <Dialog title="Ask Again" note={`${row.label} · ${name}`} icon={<RotateCcw />}>
      <DialogForm
        submitLabel="Ask Again"
        error={error}
        busy={busy}
        onSubmit={() => {
          if (!reason.trim()) return setError("Say what has to be corrected.");
          void submit(async () => onSaved((await checkAnswers(joinerId, [row.id], "again", reason.trim())).joiner));
        }}
      >
        <div>
          <label htmlFor={id} className="text-[13px] leading-5 font-medium">
            What has to be corrected?
            <Req />
          </label>
          <div className="jn-why" role="group" aria-label="Common reasons">
            {reasons.map(([label, sentence]) => (
              <button
                key={label}
                type="button"
                aria-pressed={reason === sentence}
                className={FOCUS_RING}
                onClick={() => {
                  setReason(sentence);
                  setError("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <textarea
            id={id}
            rows={3}
            maxLength={500}
            aria-required
            value={reason}
            placeholder="Or write it in your own words"
            className={cn(textareaClass, "min-h-[92px]")}
            onChange={(event) => setReason(event.target.value)}
          />
          <p className="jn-reads">
            <span>
              <Eye aria-hidden />
              {name.split(" ")[0]} reads this
            </span>
            <span>{reason.length} / 500</span>
          </p>
        </div>
      </DialogForm>
    </Dialog>
  );
}

function DetailsDialog({ joiner, teams, onSaved }: { joiner: Joiner; teams: TeamChoice[]; onSaved: (joiner: Joiner) => void }) {
  const { busy, error, setError, submit } = useSubmit();
  const [email, setEmail] = useState(joiner.contact_email);
  const [due, setDue] = useState(joiner.due_on);
  const [place, setPlace] = useState(placeOf(joiner));
  const [role, setRole] = useState(joiner.role);
  return (
    <Dialog title="Change Details" note={joiner.full_name}>
      <DialogForm
        submitLabel="Save"
        error={error}
        busy={busy}
        onSubmit={() => {
          if (!isDay(due) || (place.joiningOn && !isDay(place.joiningOn))) return setError("Enter dates as dd/mm/yyyy.");
          void submit(
            async () =>
              onSaved(
                (
                  await changeJoiner(joiner.id, {
                    contact_email: email.trim(),
                    due_on: due,
                    joining_on: place.joiningOn || null,
                    team_id: chosen(place.teamId),
                    manager_id: chosen(place.managerId),
                    role,
                  })
                ).joiner,
              ),
            "Saved",
          );
        }}
      >
        <TextField label="Private email" required type="email" value={email} onChange={setEmail} maxLength={254} />
        {email.trim().toLowerCase() === joiner.contact_email ? null : <p className="text-[13px] text-(--soft)">The old link stops working. Send the sign-in email again afterwards.</p>}
        <div className={TWO_COLUMNS}>
          <DateField label="Forms needed by" required value={due} onChange={setDue} />
          <PlaceFields place={place} onChange={setPlace} teams={teams} />
          <RoleField required role={role} onChange={setRole} />
        </div>
      </DialogForm>
    </Dialog>
  );
}

interface Place {
  joiningOn: string;
  teamId: string;
  managerId: string;
}
const placeOf = (joiner: Joiner): Place => ({ joiningOn: joiner.joining_on ?? "", teamId: joiner.team_id ?? NOBODY, managerId: joiner.manager_id ?? NOBODY });

function PlaceFields({ place, onChange, teams }: { place: Place; onChange: (place: Place) => void; teams: TeamChoice[] }) {
  const { data } = useApp();
  const people = [...data.people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => p.id);
  return (
    <>
      <DateField label="Joining date" required value={place.joiningOn} onChange={(joiningOn) => onChange({ ...place, joiningOn })} min={today()} />
      <SelectField
        label="Team"
        value={place.teamId}
        onChange={(teamId) => onChange({ ...place, teamId })}
        options={[orNobody("No team"), ...teams.map((team) => ({ value: team.id, label: team.name }))]}
      />
      <SelectField
        label="Reports to"
        value={place.managerId}
        onChange={(managerId) => onChange({ ...place, managerId })}
        search="Find a person"
        options={[orNobody(place.teamId === NOBODY ? "Nobody" : "The team's manager"), ...personOptions(people)]}
      />
    </>
  );
}

/** The last step: everything is checked, and the intranet opens for them. */
function Verify({ joiner, left, owed, progress, busy, onVerify }: VerifyProps) {
  const [day, setDay] = useState("");
  const [error, setError] = useState("");
  const { me } = useApp();
  const verify = () => {
    if (!joiner.joining_on && !isDay(day)) return setError("Choose the joining date.");
    setError("");
    onVerify(day || null);
  };
  return (
    <section className="jn-side pv-panel">
      <h2>Verify</h2>
      {progress}
      <Facts
        facts={[
          ["Company email", joiner.company_email],
          ["Role", ROLE_NAMES[joiner.role]],
          ["Team", joiner.team_name],
          ["Reports to", joiner.manager_name],
          ["Joins on", joiner.joining_on && formatDate(joiner.joining_on)],
        ]}
      />
      {joiner.joining_on ? null : <DateField label="Joining date" required value={day} onChange={setDay} min={today()} />}
      {owed.length ? <Owed rows={owed} note="You can still verify. They get the intranet and a reminder every day until these are in." /> : null}
      <p role="alert" className="text-[13px] text-(--st-danger) empty:hidden">
        {error}
      </p>
      {joiner.can_create && can(me, "joiner_verification.update") ? (
        <Button variant="primary" busy={busy} disabled={left > 0} onClick={verify}>
          {owed.length ? "Verify Without Them" : "Verify and Open the Intranet"}
        </Button>
      ) : (
        <p>Somebody with the access to verify joiners does this.</p>
      )}
    </section>
  );
}

interface NeedsHelpProps {
  joiner: Joiner;
  busy: string;
  onTry: (name: string, values: { google_by_hand: boolean; company_name: string | null }) => void;
}

function NeedsHelp({ joiner, busy, onTry }: NeedsHelpProps) {
  const { me } = useApp();
  const own = joiner.company_email.split("@")[0];
  const [address, setAddress] = useState(own);
  const taken = useAddressCheck(address, joiner.application_id, own);
  const typed = address.trim().toLowerCase();
  const again = (name: string, byHand: boolean) => {
    if (typed && !taken) onTry(name, { google_by_hand: byHand, company_name: typed === own ? null : typed });
  };
  return (
    <section className="jn-side pv-panel">
      <h2>Needs Help</h2>
      <p>{problemText(joiner.problem)}</p>
      {joiner.google_id ? <Facts facts={[["Company email", joiner.company_email]]} /> : <AddressField value={address} onChange={setAddress} domain={joiner.company_domain} error={taken} />}
      {joiner.can_create && can(me, "onboarding.update") ? (
        <div className="acts">
          <Button variant="primary" busy={busy === "try"} onClick={() => again("try", false)}>
            Try Again
          </Button>
          {joiner.google_by_hand || joiner.google_id || joiner.problem?.startsWith("intranet: ") ? null : (
            <Button busy={busy === "hand"} onClick={() => again("hand", true)}>
              I Made It in Google
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}
