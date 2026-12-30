"use client";

import { Paperclip, X } from "lucide-react";
import { useId, useRef } from "react";
import { addDocument, documentUrl, type Leave, type LeaveDocument } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { useApp } from "@/shared/store/app-store";
import { FOCUS_RING, MUTED } from "@/shared/ui/styles";

const MOST = 5;
const MAX_MB = 5;
const TYPES = /\.(pdf|jpe?g|png)$/i;

/** What is wrong with a file, before it is sent. */
const problemOf = (file: File) =>
  !TYPES.test(file.name)
    ? `${file.name} is not a PDF, JPG or PNG.`
    : file.size > MAX_MB * 1024 * 1024
      ? `${file.name} is larger than ${MAX_MB} MB.`
      : file.size
        ? ""
        : `${file.name} is empty.`;

/** Opens each document in a new tab. */
export function DocumentLinks({ documents }: { documents?: LeaveDocument[] | null }) {
  return documents?.length ? (
    <span className="ld">
      {documents.map((d) => (
        <a key={d.id} href={documentUrl(d.id)} target="_blank" rel="noopener" title={d.file_name} className={FOCUS_RING}>
          <Paperclip aria-hidden="true" />
          <span>{d.file_name}</span>
        </a>
      ))}
    </span>
  ) : null;
}

interface ChooserProps {
  label: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
}

/** A button that opens the computer's file window. */
function Chooser({ label, multiple = false, onFiles }: ChooserProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="pv-link inline-flex items-center gap-1.5 text-[13px]" onClick={() => input.current?.click()}>
        <Paperclip className="size-3.5" aria-hidden="true" />
        {label}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        aria-label={label}
        accept=".pdf,.jpg,.jpeg,.png"
        multiple={multiple}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = ""; // the same file can be chosen again
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}

interface DocumentPickerProps {
  files: File[];
  onChange: (files: File[]) => void;
  onProblem: (text: string) => void;
}

/** Documents to send with a new request. */
export function DocumentPicker({ files, onChange, onProblem }: DocumentPickerProps) {
  const id = useId();
  const add = (more: File[]) => {
    const problem = more.map(problemOf).find(Boolean);
    if (problem) return onProblem(problem);
    if (files.length + more.length > MOST) return onProblem(`You can add up to ${MOST} documents.`);
    onProblem("");
    onChange([...files, ...more]);
  };
  return (
    <fieldset aria-describedby={id}>
      <legend className="text-[13px] leading-5 font-medium">Documents (optional)</legend>
      <p id={id} className={cn("mb-2 text-[12.5px]", MUTED)}>
        For example a medical certificate. PDF, JPG or PNG, up to {MAX_MB} MB each. Only your manager and HR can open them.
      </p>
      {files.length ? (
        <ul className="mb-2 divide-y divide-foreground/[0.07] rounded-[12px] border">
          {files.map((file, i) => (
            <li key={`${i} ${file.name}`} className="flex items-center justify-between gap-3 py-1.5 pr-1.5 pl-3 text-[13px]">
              <span className="min-w-0 truncate">{file.name}</span>
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                className={cn("grid size-7 shrink-0 cursor-pointer place-items-center rounded-[8px] hover:bg-foreground/[0.05]", FOCUS_RING)}
                onClick={() => onChange(files.filter((_, at) => at !== i))}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {files.length < MOST ? <Chooser label={files.length ? "Add another document" : "Add documents"} multiple onFiles={add} /> : null}
    </fieldset>
  );
}

/** Sends the documents one after the other. Gives the names of those that did not arrive. */
export async function sendDocuments(leaveId: string, files: File[]) {
  const failed: string[] = [];
  for (const file of files) {
    try {
      await addDocument(leaveId, file);
    } catch {
      failed.push(file.name);
    }
  }
  return failed;
}

/** For a document that comes later, such as a certificate after sick leave. */
export function AddDocument({ leave, onChanged }: { leave: Leave; onChanged: () => Promise<void> }) {
  const { run, toast } = useApp();
  if ((leave.status !== "pending" && leave.status !== "approved") || (leave.documents?.length ?? 0) >= MOST) return null;
  return (
    <div className="mt-1.5 -ml-2">
      <Chooser
        label="Add a document"
        onFiles={([file]) => {
          const problem = problemOf(file);
          if (problem) return toast(problem);
          void run(async () => {
            await addDocument(leave.id, file);
            await onChanged();
          }, "Document added");
        }}
      />
    </div>
  );
}
