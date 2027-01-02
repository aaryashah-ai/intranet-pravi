"use client";

import { HardBreak } from "@tiptap/extension-hard-break";
import { MarkdownManager, Markdown as MarkdownText } from "@tiptap/markdown";
import { Plugin } from "@tiptap/pm/state";
import { EditorContent, Extension, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import {
  Bold,
  Braces,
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
import { Req } from "./field";
import { cn } from "@/shared/lib/cn";
import { keepPlaceholders } from "@/shared/lib/formatting";
import { withoutTags, withTags, type Piece } from "@/shared/lib/variables";
import { Button } from "./button";
import { useFocusTrap } from "./dialog";
import { ListsOnAnyLine } from "./lists-on-any-line";
import { useVariables, Variable } from "./variables";

interface MarkdownFieldProps {
  required?: boolean;
  /** Read out by screen readers. The page shows its own heading above the box. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** A lower box, for a few lines. It grows while someone types. */
  short?: boolean;
  /** For emails. "show" shows the variables in the text as tags, "insert" also offers more. */
  variables?: "show" | "insert";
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
  ListsOnAnyLine,
];

const WITH_VARIABLES = [...EXTENSIONS, Variable];
// Markdown keeps no bold on a tag, so variables are plain text while it reads and writes
const markdown = new MarkdownManager({ extensions: EXTENSIONS });
const read = (text: string) => withTags(markdown.parse(text) as Piece);
const write = (editor: Editor) => markdown.serialize(withoutTags(editor.getJSON() as Piece) as Parameters<typeof markdown.serialize>[0]);

/** Box for longer answers. It looks like the finished text while someone types, and is saved as markdown. */
export function MarkdownField({ label, value, onChange, short = false, variables }: MarkdownFieldProps) {
  const [large, setLarge] = useState(false);
  const onKey = useRef<ReturnType<typeof useVariables>["onKey"]>(() => false);
  const editor = useEditor({
    ...(variables
      ? { extensions: WITH_VARIABLES, content: read(value) }
      : { extensions: EXTENSIONS, content: value, contentType: "markdown" as const }),
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "pv-md", role: "textbox", "aria-multiline": "true", "aria-label": label },
      handleKeyDown: (_view, event) => onKey.current(event),
    },
    onUpdate: ({ editor: changed }) =>
      onChange(changed.isEmpty ? "" : keepPlaceholders((variables ? write(changed) : changed.getMarkdown()).trim())),
  });
  const inserting = useVariables(editor, variables === "insert");
  // eslint-disable-next-line react-hooks/refs -- the editor keeps the first function it gets
  onKey.current = inserting.onKey;
  const onVariable = variables === "insert" ? inserting.openAt : undefined;
  const close = () => {
    setLarge(false);
    // back in the small box, where they left off
    requestAnimationFrame(() => editor?.commands.focus());
  };

  return (
    <div className={cn("pv-write", short && "short")}>
      {/* one editor in two places: what is typed, the cursor and Undo stay the same */}
      {large ? <div className="page" aria-hidden /> : <Page editor={editor} onVariable={onVariable} onEnlarge={() => setLarge(true)} />}
      {large ? <LargeBox label={label} editor={editor} onVariable={onVariable} onClose={close} /> : null}
      {inserting.panel}
    </div>
  );
}

/** The same box in a form, with its label above it. */
export function FormattedField(props: MarkdownFieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span aria-hidden="true" className="text-[13px] leading-5 font-medium">
        {props.label}
        {props.required ? <Req /> : null}
      </span>
      <MarkdownField {...props} />
    </div>
  );
}

interface PageProps {
  editor: Editor | null;
  /** Opens the panel with variables at this button. */
  onVariable?: (button: HTMLElement) => void;
  onEnlarge?: () => void;
}

function Page({ editor, onVariable, onEnlarge }: PageProps) {
  return (
    <>
      <Toolbar editor={editor} onVariable={onVariable} onEnlarge={onEnlarge} />
      <EditorContent editor={editor} className="page" />
    </>
  );
}

/** The same text in the middle of the screen, with more room. */
function LargeBox({ label, editor, onVariable, onClose }: Omit<PageProps, "onEnlarge"> & { label: string; onClose: () => void }) {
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
          // Escape can also close something inside the text first
          if (event.key === "Escape" && event.defaultPrevented) return;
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
        <Page editor={editor} onVariable={onVariable} />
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

function Toolbar({ editor, onVariable, onEnlarge }: PageProps) {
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
      <span className="ends">
        {onVariable ? (
          <button
            type="button"
            className="named"
            title='Insert a variable, or type "/" in the text'
            disabled={!editor}
            onPointerDown={(event) => event.preventDefault()}
            onClick={(event) => onVariable(event.currentTarget)}
          >
            <Braces className="size-3.5" />
            Variable
          </button>
        ) : null}
        {onEnlarge ? (
          <button type="button" className="named" disabled={!editor} onClick={onEnlarge}>
            <Maximize2 className="size-3.5" />
            Enlarge
          </button>
        ) : null}
      </span>
    </div>
  );
}
