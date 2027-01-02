"use client";

import { PLATFORM_NAMES } from "@/shared/api/recruitment";
import type { Job } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { PostingDialog } from "./dialogs/posting-dialog";

const STATUS = { live: "Live", to_post: "Not Posted" };

/** Where a job is posted. Opens the posting pop-up. */
export function PostingChips({ job }: { job: Job }) {
  const { openDialog } = useApp();
  return (
    <button type="button" className="pv-posting" title="Links and Posting" onClick={() => openDialog(<PostingDialog job={job} />)}>
      {job.channels.map(({ platform, status }) =>
        status === "closed" ? null : (
          <span key={platform} data-live={status === "live" && job.status === "open" ? "" : undefined}>
            {PLATFORM_NAMES[platform]}: {STATUS[status]}
          </span>
        ),
      )}
      {job.channels.every((c) => c.status === "closed") ? <span>Not Posted</span> : null}
    </button>
  );
}
