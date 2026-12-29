"use client";

import { useState } from "react";
import { textareaClass } from "./field";
import { Markdown } from "./markdown";

interface MarkdownFieldProps {
  /** Read out by screen readers. The page shows its own heading above the box. */
  label: string;
  value: string;
  onChange: (value: string) => void;
}

/** Text box for longer answers, with a preview of the finished text. */
export function MarkdownField({ label, value, onChange }: MarkdownFieldProps) {
  const [preview, setPreview] = useState(false);
  return (
    <div className="pv-write">
      {preview ? (
        <div className="shown">
          <Markdown text={value} />
        </div>
      ) : (
        <textarea aria-label={label} rows={5} className={textareaClass} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
      <div className="under">
        <span>Start a line with - for a point. **Bold** works too.</span>
        {preview || value.trim() ? (
          <button type="button" aria-label={`${preview ? "Edit" : "Preview"} ${label}`} onClick={() => setPreview(!preview)}>
            {preview ? "Edit" : "Preview"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
