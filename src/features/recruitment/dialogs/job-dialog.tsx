"use client";

import { useState } from "react";
import { Checkbox } from "@/shared/ui/controls";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextAreaField, TextField } from "@/shared/ui/field";
import { SelectField } from "@/shared/ui/select";
import { JOB_STATUSES } from "@/shared/config/options";
import { createJob, PLATFORM_NAMES, updateJob } from "@/shared/api/recruitment";
import type { Job, JobStatus, Platform } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { chosen, NOBODY, orNobody, personOptions, TWO_COLUMNS } from "./shared";

/** Posts a new job, or edits the one it is given. */
export function JobDialog({ job }: { job?: Job }) {
  const { data, reload } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  // a retired department stays on the jobs that already have it
  const departments = data.departments.filter((d) => d.active || d.id === job?.departmentId);
  const [title, setTitle] = useState(job?.title ?? "");
  const [departmentId, setDepartmentId] = useState(job?.departmentId ?? departments[0]?.id ?? "");
  const [managerId, setManagerId] = useState(job?.managerId ?? NOBODY);
  const [location, setLocation] = useState(job?.location ?? "");
  const [description, setDescription] = useState(job?.description ?? "");
  const [status, setStatus] = useState<JobStatus>(job?.status ?? "open");
  const [platforms, setPlatforms] = useState<Platform[]>(["career_page", "linkedin"]);

  const save = () => {
    if (!title.trim()) return setError("Add a job title.");
    if (!departmentId) return setError("Add a department first, under IAM Permissions.");
    if (!location.trim()) return setError("Add a location.");
    if (!description.trim()) return setError("Add a job description.");
    const draft = { title, departmentId, managerId: chosen(managerId), location, description, status };
    void submit(
      async () => {
        await (job ? updateJob(job.id, draft) : createJob(draft, platforms));
        await reload();
      },
      job ? "Job saved" : "Live on the career page",
    );
  };

  return (
    <Dialog title={job ? "Edit job" : "Post a job"}>
      <DialogForm submitLabel={job ? "Save job" : "Create job"} error={error} busy={busy} onSubmit={save}>
        <TextField label="Job title" value={title} onChange={setTitle} />
        <div className={TWO_COLUMNS}>
          <SelectField
            label="Department"
            value={departmentId}
            onChange={setDepartmentId}
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
          />
          <SelectField
            label="Hiring manager"
            value={managerId}
            onChange={setManagerId}
            options={[orNobody("Not set"), ...personOptions(data.people.map((p) => p.id))]}
          />
          <TextField label="Location" value={location} onChange={setLocation} />
          {job ? (
            <SelectField
              label="Status"
              value={status}
              onChange={(value) => setStatus(value as JobStatus)}
              options={JOB_STATUSES}
              hint={status === "open" ? undefined : "Nobody can apply while the job is not open."}
            />
          ) : null}
        </div>
        <TextAreaField label="Job description" rows={7} value={description} onChange={setDescription} />
        {job ? null : (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium">Where will it be posted?</legend>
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
