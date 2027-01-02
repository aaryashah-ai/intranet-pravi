"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Checkbox } from "@/shared/ui/controls";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { FormattedField } from "@/shared/ui/markdown-field";
import { SelectField } from "@/shared/ui/select";
import { JOB_STATUSES } from "@/shared/config/options";
import { createJob, PLATFORM_NAMES, updateJob } from "@/shared/api/recruitment";
import { jobHref } from "@/shared/lib/stages";
import type { Job, JobStatus, Platform } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { PersonField } from "./person-field";
import { chosen, NOBODY, TWO_COLUMNS } from "./shared";

interface JobDialogProps {
  /** Edits this job. */
  job?: Job;
  /** Opens this job again, as a new version with its own postings and candidates. */
  again?: Job;
}

/** Posts a new job, opens one again, or edits one. */
export function JobDialog({ job, again }: JobDialogProps) {
  const { data, me, reload } = useApp();
  const router = useRouter();
  const from = job ?? again;
  const { busy, error, setError, submit } = useSubmit();
  // a retired department stays on the jobs that already have it
  const departments = data.departments.filter((d) => d.active || d.id === job?.departmentId);
  const [title, setTitle] = useState(from?.title ?? "");
  const [departmentId, setDepartmentId] = useState(
    departments.find((d) => d.id === from?.departmentId)?.id ?? departments[0]?.id ?? "",
  );
  const [managerId, setManagerId] = useState(from?.managerId ?? NOBODY);
  const [ownerId, setOwnerId] = useState(from ? (from.hrOwnerId ?? NOBODY) : me.role === "hr" ? me.userId : NOBODY);
  // managers who may shortlist. Whoever has the job now stays in the list
  const managers = [...new Set([...(from?.managerId ? [from.managerId] : []), ...data.reviewers])];
  const owners = data.people.filter((p) => p.tone === "hr" || p.userId === from?.hrOwnerId);
  const [location, setLocation] = useState(from?.location ?? "");
  const [description, setDescription] = useState(from?.description ?? "");
  const [status, setStatus] = useState<JobStatus>(job?.status ?? "open");
  const [platforms, setPlatforms] = useState<Platform[]>(["career_page", "linkedin"]);

  const save = () => {
    if (!title.trim()) return setError("Add a job title.");
    if (!departmentId) return setError("Add a department first, under IAM Permissions.");
    if (status === "open" && !chosen(managerId)) return setError("Choose the manager who shortlists its resumes.");
    if (!location.trim()) return setError("Add a location.");
    if (!description.trim()) return setError("Add a job description.");
    const draft = { title, departmentId, managerId: chosen(managerId), hrOwnerId: chosen(ownerId), location, description, status };
    void submit(
      async () => {
        if (job) {
          await updateJob(job.id, draft);
          await reload();
          return;
        }
        const id = await createJob(draft, platforms, again?.id);
        await reload();
        router.push(jobHref(id));
      },
      job ? "Job saved" : "Live on the career page",
    );
  };

  return (
    <Dialog title={job ? "Edit Job" : again ? `Open ${again.title} Again` : "Post a Job"}>
      <DialogForm submitLabel={job ? "Save Job" : "Post Job"} error={error} busy={busy} onSubmit={save}>
        <TextField label="Job title" required value={title} onChange={setTitle} />
        <div className={TWO_COLUMNS}>
          <SelectField
            label="Department" required
            value={departmentId}
            onChange={setDepartmentId}
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
          />
          <PersonField
            label="Manager who shortlists"
            required={status === "open"}
            value={managerId}
            onChange={setManagerId}
            nobody="Not set"
            people={managers}
            hint={managers.length ? undefined : "Allow someone to review resumes under IAM Permissions first."}
          />
          <PersonField
            label="HR in charge"
            value={ownerId}
            onChange={setOwnerId}
            nobody="All of HR"
            people={owners.map((p) => ({ value: p.userId, label: p.name, isPerson: true }))}
          />
          <TextField label="Location" required value={location} onChange={setLocation} />
          {job ? (
            <SelectField
              label="Status" required
              value={status}
              onChange={(value) => setStatus(value as JobStatus)}
              options={JOB_STATUSES}
              hint={status === "open" ? undefined : "Nobody can apply while the job is not open."}
            />
          ) : null}
        </div>
        <FormattedField label="Job description" required value={description} onChange={setDescription} />
        {job ? null : (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium">Where Will It Be Posted?</legend>
            <ul className="divide-y divide-foreground/[0.07] rounded-[12px] border">
              {(Object.keys(PLATFORM_NAMES) as Platform[]).map((platform) => (
                <li key={platform} className="flex items-center gap-3 px-3.5 py-2.5 text-[14px]">
                  <Checkbox
                    label={PLATFORM_NAMES[platform]}
                    checked={platforms.includes(platform)}
                    locked={platform === "career_page" ? "Always published" : undefined}
                    onChange={(on) => setPlatforms(on ? [...platforms, platform] : platforms.filter((p) => p !== platform))}
                  />
                  <span>{PLATFORM_NAMES[platform]}</span>
                  <span className="ml-auto text-[12.5px] text-foreground/50">
                    {platform === "career_page" ? "Automatic" : "You post it, with a tracking link"}
                  </span>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
      </DialogForm>
    </Dialog>
  );
}
