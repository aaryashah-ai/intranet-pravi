"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { PLATFORM_NAMES, setChannel } from "@/shared/api/recruitment";
import { findJob } from "@/shared/lib/selectors";
import type { Channel, Job } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";

const STATUS_TEXT: Record<Channel["status"], string> = {
  live: "Live and tracked",
  to_post: "Copy the link, post it, then mark it here",
  closed: "Not in use. People cannot apply through this link",
};

/** Where a job is advertised, with a tracking link for each platform. */
export function PostingDialog({ job: { id } }: { job: Job }) {
  const { data, run, reload, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const job = findJob(data, id);

  const copyLink = async (channel: Channel) => {
    const link = window.location.origin + channel.applicationPath;
    try {
      await navigator.clipboard.writeText(link);
      toast("Tracking link copied");
    } catch {
      toast(link);
    }
  };
  const change = async ({ platform }: Channel, status: Channel["status"], done: string) => {
    setBusy(true);
    await run(async () => {
      await setChannel(id, platform, status);
      await reload();
    }, done);
    setBusy(false);
  };

  return (
    <Dialog title="Where it is posted" note={job.title}>
      {job.status === "open" ? null : (
        <p className="mb-3 text-[13.5px] text-(--st-danger)">This job is not open, so nobody can apply. Open it under Edit job.</p>
      )}
      <ul className="pv-post">
        {job.channels.map((channel) => {
          const name = PLATFORM_NAMES[channel.platform];
          return (
            <li key={channel.platform}>
              <span>
                <b>{name}</b>
                <small>{STATUS_TEXT[channel.status]}</small>
              </span>
              {channel.status === "closed" ? null : <Button onClick={() => void copyLink(channel)}>Copy link</Button>}
              {channel.status === "live" ? (
                <Button disabled={busy} onClick={() => void change(channel, "closed", `${name} link switched off`)}>
                  Switch off
                </Button>
              ) : (
                <Button
                  variant="primary"
                  disabled={busy || job.status !== "open"}
                  onClick={() => void change(channel, "live", `${name} is live`)}
                >
                  {channel.platform === "career_page" ? "Publish" : "Mark as posted"}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
