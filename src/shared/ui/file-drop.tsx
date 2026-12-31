"use client";

import { FileArchive, Upload } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { cn } from "@/shared/lib/cn";

interface FileDropProps {
  label: string;
  hint: string;
  /** Endings that are taken, like ".zip". */
  accept: string;
  file: File | null;
  disabled?: boolean;
  onFile: (file: File) => void;
  /** Why what was dropped cannot be used. */
  onProblem: (problem: string) => void;
}

const isFiles = (event: DragEvent) => !!event.dataTransfer?.types.includes("Files");

/** One file, dropped or picked. A drop anywhere on the page counts, so that missing the box never opens the file instead. */
export function FileDrop({ label, hint, accept, file, disabled = false, onFile, onProblem }: FileDropProps) {
  const id = useId();
  const [over, setOver] = useState(false);

  const take = (files: File[]) => {
    if (disabled || !files.length) return;
    if (files.length > 1) return onProblem("Drop one ZIP file at a time.");
    if (!files[0].name.toLowerCase().endsWith(accept)) return onProblem(`${files[0].name} is not a ZIP file.`);
    onFile(files[0]);
  };
  const takeDropped = useEffectEvent(take);

  useEffect(() => {
    // entering a child fires before leaving its parent, so count both
    let depth = 0;
    const enter = (event: DragEvent) => {
      if (!isFiles(event)) return;
      depth += 1;
      setOver(true);
    };
    const leave = (event: DragEvent) => {
      if (!isFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const move = (event: DragEvent) => {
      if (isFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!isFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setOver(false);
      takeDropped(Array.from(event.dataTransfer!.files));
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", move);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", move);
      window.removeEventListener("drop", drop);
    };
  }, []);

  const Icon = file ? FileArchive : Upload;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[13px] leading-5 font-medium">{label}</span>
      <label
        htmlFor={id}
        data-over={over && !disabled ? "" : undefined}
        className={cn(
          "flex items-center gap-3.5 rounded-[12px] border border-dashed border-foreground/25 bg-background/50 px-4 transition-colors duration-150",
          "focus-within:border-(--blue) data-over:border-(--blue) data-over:bg-(--blue-pale)",
          file ? "py-3" : "flex-col py-8 text-center",
          disabled ? "opacity-60" : "cursor-pointer hover:border-foreground/45",
        )}
      >
        <Icon aria-hidden className={cn("shrink-0 text-(--blue)", file ? "size-5" : "size-6")} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium">
            {over && !disabled ? "Drop it here" : file ? file.name : "Drop the ZIP file here, or click to choose it"}
          </span>
          <span className="block text-[12.5px] text-foreground/55">{file ? "Drop another ZIP here, or click to change it" : hint}</span>
        </span>
        <input
          id={id}
          type="file"
          accept={accept}
          disabled={disabled}
          className="sr-only"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            // so that the same file can be picked again after it was changed
            event.target.value = "";
            take(files);
          }}
        />
      </label>
    </div>
  );
}
