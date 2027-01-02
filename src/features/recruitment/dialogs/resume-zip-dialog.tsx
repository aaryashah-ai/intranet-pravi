"use client";

import { useState } from "react";
import { addFromZip, readResumeZip, type ZipResume } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { plural } from "@/shared/lib/format";
import { isMobile, WRONG_MOBILE } from "@/shared/lib/phone";
import { PhoneInput } from "@/shared/ui/phone-field";
import type { Job } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { errorText, useApp } from "@/shared/store/app-store";
import { Checkbox } from "@/shared/ui/controls";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { inputClass, TextField } from "@/shared/ui/field";
import { FileDrop } from "@/shared/ui/file-drop";
import { Select } from "@/shared/ui/select";
import { PersonField } from "./person-field";
import { chosen, NOBODY, orNobody } from "./shared";

const MAX_MB = 25;

/** What a resume may also say, in the order it is shown. */
const DETAILS = [
  { key: "city", label: "City", said: (v: string) => v },
  { key: "experience_years", label: "Experience (Years)", said: (v: string) => plural(Number(v), "year") },
  { key: "notice_period_days", label: "Notice (Days)", said: (v: string) => `Notice ${v} days` },
  { key: "class_10", label: "Class 10", said: (v: string) => `Class 10: ${v}` },
  { key: "class_12", label: "Class 12", said: (v: string) => `Class 12: ${v}` },
  { key: "degree", label: "Degree", said: (v: string) => v },
  { key: "masters", label: "Masters", said: (v: string) => v },
  { key: "skills", label: "Skills (Separated by Commas)", said: (v: string) => plural(skillsIn(v).length, "skill") },
] as const;
type Detail = (typeof DETAILS)[number]["key"];
type Details = Record<Detail, string>;

const MAX_SKILLS = 50;
/** A comma inside brackets belongs to the skill, as in "Power BI (DAX, M)". */
const skillsIn = (text: string) => [...new Set(text.split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean))];

const detailsOf = (resume: ZipResume) =>
  ({
    ...Object.fromEntries(DETAILS.map(({ key }) => [key, String(resume[key] ?? "")])),
    skills: resume.skills.join(", "),
  }) as Details;
const isAmount = (text: string, most: number, pattern: RegExp) => !text.trim() || (pattern.test(text.trim()) && Number(text) <= most);
/** The backend takes the same limits. */
const detailProblem = (key: Detail, details: Details) => {
  if (key === "experience_years" && !isAmount(details[key], 100, /^\d+(\.\d{1,2})?$/)) return "Use a number, like 2.5.";
  if (key === "notice_period_days" && !isAmount(details[key], 1095, /^\d+$/)) return "Use a whole number of days.";
  if (key === "skills" && skillsIn(details[key]).length > MAX_SKILLS) return `Use at most ${MAX_SKILLS} skills.`;
  return "";
};

interface Row extends Omit<ZipResume, Detail> {
  details: Details;
  /** The other details are open for changes. */
  editing: boolean;
  adding: boolean;
  /** null while it is the same as for everyone. */
  referrer: string | null;
}

const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
const fileName = (path: string) => path.split("/").at(-1)!;

/** Adds the people whose resumes are in a ZIP. HR checks who they are first, and nothing is saved until then. */
export function ResumeZipDialog({ job, referred = false }: { job: Job; /** They were referred, so HR can say by whom. */ referred?: boolean }) {
  const { data, reload, toast } = useApp();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [reading, setReading] = useState(false);
  const [everyone, setEveryone] = useState(NOBODY);
  const [tried, setTried] = useState(false);
  const usable = rows.filter((r) => !r.problem);
  const refused = rows.filter((r) => r.problem);
  const adding = usable.filter((r) => r.adding);
  const people = data.people.map((p) => ({ value: p.id, label: p.name, isPerson: true }));

  const choose = async (next: File) => {
    setFile(next);
    setRows([]);
    setTried(false);
    setError("");
    if (next.size > MAX_MB * 1024 * 1024) return setError(`The ZIP file must be smaller than ${MAX_MB} MB.`);
    setReading(true);
    try {
      const found = await readResumeZip(job.id, next);
      setRows(found.map((r) => ({ ...r, details: detailsOf(r), editing: false, adding: !r.already_applied, referrer: null })));
    } catch (problem) {
      setError(errorText(problem));
    }
    setReading(false);
  };
  const change = (path: string, values: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.file === path ? { ...r, ...values } : r)));

  const emailProblem = (row: Row) => {
    if (!isEmail(row.email)) return row.email.trim() ? "This is not an email address." : "Add their email.";
    const same = adding.filter((r) => r.email.trim().toLowerCase() === row.email.trim().toLowerCase());
    return same.length > 1 ? "Two people have this email." : "";
  };

  const phoneProblem = (row: Row) => (row.phone && !isMobile(row.phone) ? WRONG_MOBILE : "");

  const save = () => {
    setTried(true);
    const wrongDetails = adding.filter((r) => DETAILS.some(({ key }) => detailProblem(key, r.details))).map((r) => r.file);
    if (wrongDetails.length) setRows((all) => all.map((r) => (wrongDetails.includes(r.file) ? { ...r, editing: true } : r)));
    if (wrongDetails.length || adding.some((r) => !r.full_name.trim() || emailProblem(r) || phoneProblem(r))) return setError("Check the boxes marked in red.");
    const list = adding.map((r) => ({
      file: r.file,
      full_name: r.full_name.trim(),
      email: r.email.trim(),
      phone: r.phone.trim() || null,
      city: r.details.city.trim() || null,
      experience_years: r.details.experience_years.trim() ? Number(r.details.experience_years) : null,
      notice_period_days: r.details.notice_period_days.trim() ? Number(r.details.notice_period_days) : null,
      class_10: r.details.class_10.trim() || null,
      class_12: r.details.class_12.trim() || null,
      degree: r.details.degree.trim() || null,
      masters: r.details.masters.trim() || null,
      skills: skillsIn(r.details.skills),
      referred_by: referred ? chosen(r.referrer ?? everyone) : null,
    }));
    void submit(async () => {
      const result = await addFromZip(requestId([file!.name, file!.size, file!.lastModified, list]), job.id, referred ? "referral" : "import", file!, list);
      await reload();
      const before = result.already_applied;
      toast(
        [
          result.added ? `${plural(result.added, "candidate")} added` : "Nobody was added",
          before.length ? `${before.join(", ")} already applied for this job` : "",
        ]
          .filter(Boolean)
          .join(". "),
      );
    });
  };

  return (
    <Dialog wide title={referred ? "Add Referred Candidates" : "Import Candidates"} note={`${job.title}. They start in Application, with their resume.`}>
      <DialogForm
        submitLabel={adding.length ? `Add ${plural(adding.length, "Candidate")}` : "Add Candidates"}
        error={error}
        busy={busy}
        disabled={!adding.length}
        onSubmit={save}
      >
        <FileDrop
          label="Resume ZIP File"
          hint={`PDF or Word. Up to 50 resumes and ${MAX_MB} MB.`}
          accept=".zip"
          file={file}
          disabled={reading || busy}
          onFile={(next) => void choose(next)}
          onProblem={setError}
        />
        <p role="status" className="text-[13.5px] empty:hidden">
          {reading ? "Reading the resumes…" : null}
          {usable.length ? "Check each person against their resume before you add them. Nothing is saved yet." : null}
        </p>
        {usable.length ? (
          <>
            {referred ? (
              <PersonField
                label="Referred By"
                value={everyone}
                onChange={setEveryone}
                nobody="Not Set"
                people={people}
                hint="For everyone below. You can change it for one person."
              />
            ) : null}
            <ul className="divide-y divide-foreground/[0.07] rounded-[12px] border">
              {usable.map((row) => {
                const name = fileName(row.file);
                const checked = tried && row.adding;
                const wrongEmail = checked ? emailProblem(row) : "";
                const note = row.already_applied ? "Already applied for this job" : row.was_read ? "" : "Could not be read, so type the details";
                return (
                  <li key={row.file} className="px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] sm:flex-nowrap">
                      <Checkbox label={`Add ${name}`} checked={row.adding} onChange={(on) => change(row.file, { adding: on })} />
                      <span title={row.file} className="min-w-0 flex-1 truncate font-medium">
                        {name}
                      </span>
                      {note ? <span className="w-full shrink-0 pl-[30px] text-[12.5px] text-foreground/55 sm:w-auto sm:pl-0">{note}</span> : null}
                    </div>
                    {row.adding ? (
                      <div className={cn("mt-2.5 grid gap-2 sm:pl-[30px]", referred ? "sm:grid-cols-[1.1fr_1.4fr_1fr_1.1fr]" : "sm:grid-cols-[1.1fr_1.4fr_1fr]")}>
                        <input
                          aria-label={`Name in ${name}`}
                          placeholder="Name"
                          className={inputClass(checked && !row.full_name.trim())}
                          value={row.full_name}
                          onChange={(e) => change(row.file, { full_name: e.target.value })}
                        />
                        <div className="min-w-0">
                          <input
                            type="email"
                            aria-label={`Email in ${name}`}
                            placeholder="Email"
                            aria-invalid={wrongEmail ? true : undefined}
                            className={inputClass(!!wrongEmail)}
                            value={row.email}
                            onChange={(e) => change(row.file, { email: e.target.value })}
                          />
                          {wrongEmail ? <p className="pv-err mt-1">{wrongEmail}</p> : null}
                        </div>
                        <div className="min-w-0">
                          <PhoneInput
                            aria-label={`Phone in ${name}`}
                            placeholder="Phone"
                            aria-invalid={checked && phoneProblem(row) ? true : undefined}
                            className={inputClass(checked && !!phoneProblem(row))}
                            value={row.phone}
                            onChange={(value) => change(row.file, { phone: value })}
                          />
                          {checked && phoneProblem(row) ? <p className="pv-err mt-1">{phoneProblem(row)}</p> : null}
                        </div>
                        {referred ? (
                          <Select
                            label={`Referred by, for ${name}`}
                            value={row.referrer ?? everyone}
                            options={[orNobody("Referred By: Not Set"), ...people]}
                            onChange={(value) => change(row.file, { referrer: value })}
                            search="Search by name"
                          />
                        ) : null}
                        <OtherDetails
                          name={name}
                          details={row.details}
                          editing={row.editing}
                          checked={checked}
                          onEdit={() => change(row.file, { editing: true })}
                          onChange={(key, value) => change(row.file, { details: { ...row.details, [key]: value } })}
                        />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
        {refused.length ? (
          <div className="text-[13.5px]">
            <p>{plural(refused.length, "file")} cannot be added:</p>
            <ul className="mt-2 divide-y divide-foreground/[0.07] rounded-[12px] border">
              {refused.map((r) => (
                <li key={r.file} className="px-3.5 py-2 text-[13px] break-words">
                  {fileName(r.file)}: {r.problem}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </DialogForm>
    </Dialog>
  );
}

interface OtherDetailsProps {
  name: string;
  details: Details;
  editing: boolean;
  /** Mark what is wrong. */
  checked: boolean;
  onEdit: () => void;
  onChange: (key: Detail, value: string) => void;
}

/** What else the resume says, on one line until HR wants to change it. */
function OtherDetails({ name, details, editing, checked, onEdit, onChange }: OtherDetailsProps) {
  if (editing)
    return (
      <div className="col-span-full mt-1 grid grid-cols-2 gap-x-2 gap-y-3 sm:grid-cols-10">
        {DETAILS.map(({ key, label }) => (
          <div key={key} className={key === "skills" ? "col-span-full" : key === "degree" || key === "masters" ? "col-span-2 sm:col-span-5" : "sm:col-span-2"}>
            <TextField
              label={label}
              aria-label={`${label} in ${name}`}
              maxLength={key === "skills" ? 5000 : 200}
              value={details[key]}
              error={checked ? detailProblem(key, details) : ""}
              onChange={(value) => onChange(key, value)}
            />
          </div>
        ))}
      </div>
    );
  const said = DETAILS.filter(({ key }) => details[key]).map((d) => d.said(details[d.key]));
  return (
    <p className="col-span-full text-[13px] text-foreground/65">
      {said.length ? said.join(" · ") : "No other details found."}{" "}
      <button type="button" aria-label={`Edit the other details of ${name}`} onClick={onEdit} className="pv-link cursor-pointer">
        {said.length ? "Edit" : "Add"}
      </button>
    </p>
  );
}
