"use client";

import { HardBreak } from "@tiptap/extension-hard-break";
import { Markdown as MarkdownText } from "@tiptap/markdown";
import { Plugin } from "@tiptap/pm/state";
import { EditorContent, Extension, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import {
  Bold,
  Heading,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Redo2,
  Underline,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/cn";
import { keepPlaceholders } from "@/shared/lib/formatting";
import { Button } from "./button";
import { useFocusTrap } from "./dialog";

interface MarkdownFieldProps {
  /** Read out by screen readers. The page shows its own heading above the box. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** A lower box, for a few lines. It grows while someone types. */
  short?: boolean;
}

const HEADING = 3;
const MARKED_LINE = /^\s*(#{1,6}|[-*+]|\d+[.)])\s/m;
/** Headings and lists pasted as plain markdown are formatted, as they are while typing. */
const PasteMarkdown = Extension.create({
  name: "pasteMarkdown",
  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        props: {
          handlePaste: (_view, event) => {
            const text = event.clipboardData?.getData("text/plain") ?? "";
            if (event.clipboardData?.types.includes("text/html") || !MARKED_LINE.test(text)) return false;
            const markdown = text
              .replace(/\r\n?/g, "\n")
              .replace(/^\s*#{1,6}\s+/gm, `${"#".repeat(HEADING)} `)
              // a new line stays a new line, which markdown alone would join
              .replace(/([^\n])\n(?!\n|\s*(?:#{1,6}|[-*+]|\d+[.)])\s)/g, "$1\n\n");
            return editor.commands.insertContent(markdown, { contentType: "markdown" });
          },
        },
      }),
    ];
  },
});
/** Only what the finished text can show. */
const EXTENSIONS = [
  StarterKit.configure({
    heading: { levels: [HEADING] },
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    link: false,
    strike: false,
    hardBreak: false,
  }),
  // Shift+Enter. Two spaces at the end of a line, as markdown has it, can end the bullet
  HardBreak.extend({ renderMarkdown: () => "<br>" }),
  MarkdownText,
  PasteMarkdown,
];

/** Box for longer answers. It looks like the finished text while someone types, and is saved as markdown. */
export function MarkdownField({ label, value, onChange, short = false }: MarkdownFieldProps) {
  const [large, setLarge] = useState(false);
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: value,
    contentType: "markdown",
    immediatelyRender: false,
    editorProps: { attributes: { class: "pv-md", role: "textbox", "aria-multiline": "true", "aria-label": label } },
    onUpdate: ({ editor: changed }) => onChange(changed.isEmpty ? "" : keepPlaceholders(changed.getMarkdown().trim())),
  });
  const close = () => {
    setLarge(false);
    // back in the small box, where they left off
    requestAnimationFrame(() => editor?.commands.focus());
  };

  return (
    <div className={cn("pv-write", short && "short")}>
      {/* one editor in two places: what is typed, the cursor and Undo stay the same */}
      {large ? <div className="page" aria-hidden /> : <Page editor={editor} onEnlarge={() => setLarge(true)} />}
      {large ? <LargeBox label={label} editor={editor} onClose={close} /> : null}
    </div>
  );
}

/** The same box in a form, with its label above it. */
export function FormattedField(props: MarkdownFieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span aria-hidden="true" className="text-[13px] leading-5 font-medium">
        {props.label}
      </span>
      <MarkdownField {...props} />
    </div>
  );
}

function Page({ editor, onEnlarge }: { editor: Editor | null; onEnlarge?: () => void }) {
  return (
    <>
      <Toolbar editor={editor} onEnlarge={onEnlarge} />
      <EditorContent editor={editor} className="page" />
    </>
  );
}

/** The same text in the middle of the screen, with more room. */
function LargeBox({ label, editor, onClose }: { label: string; editor: Editor | null; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const trapFocus = useFocusTrap(box);
  const titleId = useId();
  useEffect(() => {
    const frame = requestAnimationFrame(() => editor?.commands.focus());
    return () => cancelAnimationFrame(frame);
  }, [editor]);
  return createPortal(
    <div
      className="pv-large"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="pv-write"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
          } else trapFocus(event);
        }}
      >
        <header>
          <h2 id={titleId}>{label}</h2>
          <Button variant="ghost" aria-label="Close" onClick={onClose} className="px-2">
            <X className="size-4" />
          </Button>
        </header>
        <Page editor={editor} />
        <footer>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

interface Tool {
  name: string;
  Icon: LucideIcon;
  run: () => void;
  on?: boolean;
  off?: boolean;
}

function Toolbar({ editor, onEnlarge }: { editor: Editor | null; onEnlarge?: () => void }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e && {
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        heading: e.isActive("heading"),
        bullets: e.isActive("bulletList"),
        numbers: e.isActive("orderedList"),
        inner: e.can().sinkListItem("listItem"),
        outer: e.can().liftListItem("listItem"),
        undo: e.can().undo(),
        redo: e.can().redo(),
      },
  });
  const then = () => editor!.chain().focus();
  const groups: Tool[][] = [
    [
      { name: "Bold", Icon: Bold, on: state?.bold, run: () => then().toggleBold().run() },
      { name: "Italic", Icon: Italic, on: state?.italic, run: () => then().toggleItalic().run() },
      { name: "Underline", Icon: Underline, on: state?.underline, run: () => then().toggleUnderline().run() },
      { name: "Heading", Icon: Heading, on: state?.heading, run: () => then().toggleHeading({ level: HEADING }).run() },
    ],
    [
      { name: "Bullet points", Icon: List, on: state?.bullets, run: () => then().toggleBulletList().run() },
      { name: "Numbered list", Icon: ListOrdered, on: state?.numbers, run: () => then().toggleOrderedList().run() },
      { name: "Move point in", Icon: IndentIncrease, off: !state?.inner, run: () => then().sinkListItem("listItem").run() },
      { name: "Move point out", Icon: IndentDecrease, off: !state?.outer, run: () => then().liftListItem("listItem").run() },
    ],
    [
      { name: "Undo", Icon: Undo2, off: !state?.undo, run: () => then().undo().run() },
      { name: "Redo", Icon: Redo2, off: !state?.redo, run: () => then().redo().run() },
    ],
  ];
  return (
    <div role="toolbar" aria-label="Formatting" className="tools">
      {groups.map((tools, i) => (
        <span key={i}>
          {tools.map(({ name, Icon, run, on, off }) => (
            <button
              key={name}
              type="button"
              title={name}
              aria-label={name}
              aria-pressed={on}
              disabled={!editor || off}
              // the text stays selected
              onPointerDown={(event) => event.preventDefault()}
              onClick={run}
            >
              <Icon className="size-4" strokeWidth={on ? 2.4 : 2} />
            </button>
          ))}
        </span>
      ))}
      {onEnlarge ? (
        <button type="button" className="enlarge" disabled={!editor} onClick={onEnlarge}>
          <Maximize2 className="size-3.5" />
          Enlarge
        </button>
      ) : null}
    </div>
  );
}
