"use client";

import { EditorContent, Node, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { Braces } from "lucide-react";
import { useRef } from "react";
import { Req } from "./field";
import { withoutTags, withTags, type Piece } from "@/shared/lib/variables";
import { useVariables, Variable } from "./variables";

/** One line of plain text. */
const EXTENSIONS = [
  Node.create({ name: "doc", topNode: true, content: "paragraph" }),
  StarterKit.configure({
    document: false,
    blockquote: false,
    bold: false,
    bulletList: false,
    code: false,
    codeBlock: false,
    hardBreak: false,
    heading: false,
    horizontalRule: false,
    italic: false,
    link: false,
    listItem: false,
    listKeymap: false,
    orderedList: false,
    strike: false,
    trailingNode: false,
    underline: false,
  }),
  Variable,
];

const read = (text: string): Piece =>
  withTags({ type: "doc", content: [{ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) }] });
const write = (doc: Piece) => withoutTags(doc).content?.[0]?.content?.map((part) => part.text ?? "").join("") ?? "";

interface SubjectFieldProps {
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  /** Offers variables to add. Those already in the text always show as tags. */
  canInsert?: boolean;
}

/** The subject of an email, with its variables as tags. */
export function SubjectField({ label, value, onChange, canInsert = false, required }: SubjectFieldProps) {
  const onKey = useRef<ReturnType<typeof useVariables>["onKey"]>(() => false);
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: read(value),
    immediatelyRender: false,
    editorProps: {
      attributes: { role: "textbox", "aria-label": label },
      handleKeyDown: (_view, event) => onKey.current(event) || event.key === "Enter",
      handlePaste: (view, event) => {
        view.dispatch(view.state.tr.insertText((event.clipboardData?.getData("text/plain") ?? "").replace(/\s+/g, " ")));
        return true;
      },
    },
    onUpdate: ({ editor: changed }) => onChange(write(changed.getJSON() as Piece)),
  });
  const variables = useVariables(editor, canInsert);
  // eslint-disable-next-line react-hooks/refs -- the editor keeps the first function it gets
  onKey.current = variables.onKey;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span aria-hidden="true" className="text-[13px] leading-5 font-medium">
        {label}
        {required ? <Req /> : null}
      </span>
      <div className="pv-line">
        <EditorContent editor={editor} />
        {canInsert ? (
          <button
            type="button"
            title="Insert a variable"
            aria-label="Insert a variable in the subject"
            onPointerDown={(event) => event.preventDefault()}
            onClick={(event) => variables.openAt(event.currentTarget)}
          >
            <Braces className="size-4" />
          </button>
        ) : null}
      </div>
      {variables.panel}
    </div>
  );
}
