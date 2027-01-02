"use client";

import { InputRule, mergeAttributes, Node, type Editor } from "@tiptap/react";
import { Plus, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/cn";
import { keyOf, KNOWN, labelOf } from "@/shared/lib/variables";
import { useAnchoredPosition, useOutsidePress } from "./popover";
import { POPOVER_SHADOW } from "./styles";

const tagClass = (key: string) => cn("pv-var", !(key in KNOWN) && "own");
const hintOf = (key: string) => (key in KNOWN ? "Filled in for each candidate" : "You fill this in when you send the email");

/** A variable in the text: one tag, which is selected and deleted as a whole. */
export const Variable = Node.create({
  name: "variable",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => ({ key: { default: "", parseHTML: (el: HTMLElement) => el.dataset.variable, renderHTML: ({ key }) => ({ "data-variable": key }) } }),
  parseHTML: () => [{ tag: "span[data-variable]" }],
  renderHTML: ({ node, HTMLAttributes }) => [
    "span",
    mergeAttributes(HTMLAttributes, { class: tagClass(node.attrs.key), title: hintOf(node.attrs.key) }),
    labelOf(node.attrs.key),
  ],
  renderText: ({ node }) => `{{${node.attrs.key}}}`,
  addInputRules() {
    // for people who know how it is written
    return [
      new InputRule({
        find: /{{\s*([a-z][a-z0-9_]{0,39})\s*}}$/,
        handler: ({ range, match, chain }) => {
          chain().insertContentAt(range, { type: this.name, attrs: { key: match[1] } }).run();
        },
      }),
    ];
  },
});

/** Where the panel opens: at a button, or at a "/" in the text. */
interface Place {
  anchor: HTMLElement;
  /** Position of the "/". What follows it is the search, so people simply go on typing. */
  slash?: number;
  /** The "/" follows a word, as in "and/or". Then only known variables are offered. */
  inWord?: boolean;
}

/** After these, "/" belongs to a date or an address. */
const NOT_AFTER = /[0-9:/]/;
/** These end the search: someone is writing a sentence. */
const ENDS = /^\s|[.,;:!?()/]|\s{2}/;

const matches = (label: string, search: string) =>
  label.toLowerCase().startsWith(search) || label.toLowerCase().split(" ").some((word) => word.startsWith(search));

/** The variables for a search, and a new one with that name. */
function optionsFor(search: string, inWord = false) {
  const key = keyOf(search);
  const found = Object.keys(KNOWN).filter((known) => matches(KNOWN[known], search.trim().toLowerCase()));
  return { found, own: key && !(key in KNOWN) && !inWord ? key : null };
}

/** Adds variables to one editor: with a button, or with "/" anywhere in the text. */
export function useVariables(editor: Editor | null, enabled: boolean) {
  const [place, setPlace] = useState<Place | null>(null);
  const [search, setSearch] = useState("");
  const [at, setAt] = useState(0);
  const { found, own } = optionsFor(search, place?.inWord);
  const keys = own ? [...found, own] : found;
  const open = (next: Place | null) => {
    setPlace(next);
    setSearch("");
    setAt(0);
  };
  const find = (text: string) => {
    setSearch(text);
    setAt(0);
  };

  useEffect(() => {
    if (!editor || !enabled) return;
    let slash: number | null = place?.slash ?? null;
    const onTransaction = ({ transaction }: { transaction: Editor["state"]["tr"] }) => {
      const { selection, doc } = editor.state;
      const { $from, from, empty } = selection;
      const line = $from.parent.textBetween(0, $from.parentOffset, "\n", "\n");
      if (slash !== null) {
        slash = transaction.mapping.map(slash, -1);
        const text = slash < from && slash >= $from.start() ? doc.textBetween(slash, from, "\n", "\n") : "";
        if (empty && text.startsWith("/") && !text.includes("\n") && text.length <= 41 && !ENDS.test(text.slice(1))) return find(text.slice(1));
        slash = null;
        return open(null);
      }
      const typed = transaction.docChanged && doc.content.size > transaction.before.content.size && editor.isFocused && empty;
      if (!typed || !line.endsWith("/") || NOT_AFTER.test(line.at(-2) ?? "")) return;
      slash = from - 1;
      const box = editor.view.coordsAtPos(slash);
      const anchor = {
        getBoundingClientRect: () => new DOMRect(box.left, box.top, 0, box.bottom - box.top),
        contains: () => false,
      } as unknown as HTMLElement;
      open({ anchor, slash, inWord: /[\p{L}\p{M}]/u.test(line.at(-2) ?? "") });
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor, enabled, place?.slash]);

  const pick = (key: string) => {
    if (!editor) return;
    const { from, to, $from } = editor.state.selection;
    // the tag gets the bold or italic of the text around it
    const marks = (editor.state.storedMarks ?? $from.marks()).map((mark) => mark.toJSON() as { type: string });
    const range = { from: place?.slash ?? from, to };
    open(null);
    editor.chain().focus().insertContentAt(range, { type: "variable", attrs: { key }, marks }).run();
  };
  /** Keys for the open panel. Returns true when it used the key. */
  const onKey = (event: { key: string }) => {
    if (!place || (place.slash !== undefined && !keys.length)) return false;
    if (event.key === "Escape") {
      open(null);
      editor?.commands.focus();
      return true;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      setAt((at + (event.key === "ArrowDown" ? 1 : keys.length - 1)) % Math.max(1, keys.length));
      return true;
    }
    if (event.key !== "Enter" || !keys.length || (place.inWord && !search)) return false;
    pick(keys[at] ?? keys[0]);
    return true;
  };

  return {
    openAt: (anchor: HTMLElement) => open({ anchor }),
    /** For handleKeyDown of the editor. */
    onKey: (event: KeyboardEvent) => place?.slash !== undefined && onKey(event),
    panel:
      place && (place.slash === undefined || keys.length) ? (
        <VariablePanel
          key={place.slash ?? "button"}
          anchor={place.anchor}
          bySlash={place.slash !== undefined}
          search={search}
          found={found}
          own={own}
          at={keys[at]}
          onSearch={find}
          onKey={onKey}
          onPick={pick}
          onClose={() => open(null)}
        />
      ) : null,
  };
}

interface VariablePanelProps {
  anchor: HTMLElement;
  /** Opened with "/": the search is typed in the text, so the panel has no box for it. */
  bySlash: boolean;
  search: string;
  found: string[];
  own: string | null;
  /** The one that Enter adds. */
  at: string | undefined;
  onSearch: (text: string) => void;
  onKey: (event: { key: string }) => boolean;
  onPick: (key: string) => void;
  onClose: () => void;
}

function VariablePanel({ anchor, bySlash, search, found, own, at, onSearch, onKey, onPick, onClose }: VariablePanelProps) {
  const place = useRef<HTMLElement | null>(anchor);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useAnchoredPosition(true, place as RefObject<HTMLElement | null>, panel, { minWidth: 300 }, found.length + (own ? 10 : 0));
  useOutsidePress(true, [place, panel], onClose);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  const tag = (key: string) => (
    <button
      key={key}
      type="button"
      className={tagClass(key)}
      data-at={key === at || undefined}
      // the cursor stays in the text
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => onPick(key)}
    >
      {labelOf(key)}
    </button>
  );

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-label="Insert a variable"
      className={cn("pv-vars", POPOVER_SHADOW)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.target === input.current || event.key === "Escape") if (onKey(event) || event.key === "Enter") event.preventDefault();
      }}
    >
      {bySlash ? null : (
        <input
          ref={input}
          aria-label="Find a variable, or name your own"
          placeholder="Find one, or name your own"
          maxLength={40}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      )}
      {found.length ? (
        <section>
          <h4>
            <Sparkles aria-hidden="true" />
            Filled in for You
          </h4>
          {found.map(tag)}
        </section>
      ) : null}
      {own ? (
        <section>
          <h4>
            <Plus aria-hidden="true" />
            Your Own
          </h4>
          {tag(own)}
          <p>You fill this in when you send the email.</p>
        </section>
      ) : search.trim() ? null : (
        <p>Need something else? {bySlash ? "Keep typing" : "Type"} its name, for example Joining date.</p>
      )}
    </div>,
    document.body,
  );
}
