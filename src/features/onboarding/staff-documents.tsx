"use client";

import { Download, FileText, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import {
  loadEmployeeDocuments,
  loadMyDocuments,
  myDocumentUrl,
  removeDocument,
  uploadDocument,
  type StaffDocument,
} from "@/shared/api/my-documents";
import { joinerFileUrl } from "@/shared/api/onboarding";
import { formatDate, today } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { errorText, useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ACCEPT, MAX_BYTES } from "./own/own-forms";
import { shrink } from "./own/shrink";

/** Own documents under My profile. Nothing is shown to people who have none here. */
export function MyDocuments() {
  const { value, reload } = useLoaded("my-documents", loadMyDocuments);
  if (!value?.length) return null;
  return (
    <section>
      <div className="pv-cardhead">
        <h2>Documents</h2>
      </div>
      <div className="pv-card">
        {value.map((row) => (
          <DocumentRow key={row.id} row={row} urlOf={myDocumentUrl} onRemove={row.can_change ? (fileId) => removeDocument(row.id, fileId).then(reload) : undefined}>
            {row.can_change && row.files.length < row.max_files ? <Upload row={row} onSaved={reload} /> : null}
          </DocumentRow>
        ))}
      </div>
    </section>
  );
}

/** What one person sent with the onboarding forms, for HR. Checking it happens on the page of the new joiner. */
export function EmployeeDocuments({ employeeId }: { employeeId: string }) {
  const { value } = useLoaded(`documents-${employeeId}`, () => loadEmployeeDocuments(employeeId));
  if (!value) return null;
  const { documents, answers } = value;
  const link = (
    <Link className="pv-link" href={`/people/joiners/${value.onboarding_id}`}>
      Onboarding
    </Link>
  );
  return (
    <>
      {answers.length ? (
        <div role="region" aria-label="Other details" className="jn-staffdocs">
          <div className="pv-cardhead">
            <h2>Other Details</h2>
            {documents.length ? null : link}
          </div>
          <div className="pv-card">
            {answers.map((row) => (
              <div key={row.id} className="pv-f">
                <b>{row.label}</b>
                <span className="jn-given">{row.kind === "date" ? formatDate(row.value) : row.value}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {documents.length ? (
        <div role="region" aria-label="Documents" className="jn-staffdocs">
          <div className="pv-cardhead">
            <h2>Documents</h2>
            {link}
          </div>
          <div className="pv-card">
            {documents.map((row) => (
              <DocumentRow key={row.id} row={row} urlOf={joinerFileUrl} />
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}

function statusOf(row: StaffDocument, own: boolean) {
  if (row.state === "again") return { text: `${own ? "Please upload it again" : "Asked again"}: ${row.reason}`, bad: true };
  if (row.files.length) return row.state === "open" ? { text: own ? "HR is checking it" : "Not checked yet", bad: false } : null;
  if (row.later_on) return { text: `${own ? "Needed by" : "Promised for"} ${formatDate(row.later_on)}`, bad: row.later_on < today() };
  return { text: "Missing", bad: true };
}

interface DocumentRowProps {
  row: StaffDocument;
  urlOf: (fileId: string) => string;
  onRemove?: (fileId: string) => Promise<unknown>;
  children?: ReactNode;
}

function DocumentRow({ row, urlOf, onRemove, children }: DocumentRowProps) {
  const { toast } = useApp();
  const status = statusOf(row, urlOf === myDocumentUrl);
  return (
    <div className="pv-f">
      <b>
        {row.label}
        {status ? <small className={status.bad ? "text-(--st-danger)!" : undefined}>{status.text}</small> : null}
      </b>
      <div className="jn-files">
        {row.files.map((file) => (
          <span key={file.id}>
            <a href={urlOf(file.id)} target="_blank" rel="noreferrer">
              <FileText aria-hidden />
              {file.file_name}
            </a>
            <a href={`${urlOf(file.id)}?download=true`} aria-label={`Download ${file.file_name}`} title="Download">
              <Download aria-hidden />
            </a>
            {onRemove ? (
              <button
                type="button"
                aria-label={`Remove ${file.file_name}`}
                title="Remove"
                onClick={() => void onRemove(file.id).catch((problem) => toast(errorText(problem), { durationMs: 7000 }))}
              >
                <X aria-hidden />
              </button>
            ) : null}
          </span>
        ))}
        {children}
      </div>
    </div>
  );
}

function Upload({ row, onSaved }: { row: StaffDocument; onSaved: () => Promise<void> }) {
  const { toast } = useApp();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const send = async (picked: File | undefined) => {
    if (!picked) return;
    setBusy(true);
    try {
      const file = await shrink(picked);
      if (file.size > MAX_BYTES) throw new Error("This file is larger than 5 MB.");
      await uploadDocument(row.id, file);
      await onSaved();
      toast("Sent to HR");
    } catch (problem) {
      toast(errorText(problem), { durationMs: 7000 });
    }
    setBusy(false);
  };
  return (
    <>
      <Button busy={busy} aria-label={`Choose a file for ${row.label}`} onClick={() => picker.current?.click()}>
        {row.files.length ? "Add File" : "Choose File"}
      </Button>
      <input
        ref={picker}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(event) => {
          void send(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </>
  );
}
