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

/** Where the panel opens: at a button, or at the cursor after "/". */
interface Place {
  anchor: HTMLElement;
  slash: boolean;
}

/** Opens the panel for one editor. */
export function useVariables(editor: Editor | null) {
  const [place, setPlace] = useState<Place | null>(null);
  const close = (typed: boolean) => {
    setPlace(null);
    // "/" was meant as a sign after all
    if (editor && place?.slash && typed) editor.chain().focus().insertContent({ type: "text", text: "/" }).run();
    else editor?.commands.focus();
  };
  return {
    openAt: (anchor: HTMLElement) => setPlace({ anchor, slash: false }),
    /** For handleKeyDown of the editor. "/" opens the panel at the start of a word, so dates such as 1/2 stay. */
    onKey: (view: Editor["view"], event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return false;
      const { from } = view.state.selection;
      const before = view.state.doc.textBetween(Math.max(0, from - 1), from, "\n", "x");
      if (before.trim()) return false;
      const box = view.coordsAtPos(from);
      const anchor = {
        getBoundingClientRect: () => new DOMRect(box.left, box.top, 0, box.bottom - box.top),
        contains: () => false,
      } as unknown as HTMLElement;
      setPlace({ anchor, slash: true });
      return true;
    },
    panel: place ? (
      <VariablePanel
        anchor={place.anchor}
        onPick={(key) => {
          setPlace(null);
          editor?.chain().focus().insertContent({ type: "variable", attrs: { key } }).run();
        }}
        onClose={close}
      />
    ) : null,
  };
}

interface VariablePanelProps {
  anchor: HTMLElement;
  onPick: (key: string) => void;
  /** typed is true when someone left with Escape, not by pressing elsewhere. */
  onClose: (typed: boolean) => void;
}

function VariablePanel({ anchor, onPick, onClose }: VariablePanelProps) {
  const [name, setName] = useState("");
  const at = useRef<HTMLElement | null>(anchor);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const key = keyOf(name);
  const found = Object.keys(KNOWN).filter((known) => KNOWN[known].toLowerCase().includes(name.trim().toLowerCase()));
  const isNew = !!key && !(key in KNOWN);
  useAnchoredPosition(true, at as RefObject<HTMLElement | null>, panel, { minWidth: 300 }, found.length + (isNew ? 10 : 0));
  useOutsidePress(true, [at, panel], () => onClose(false));
  useEffect(() => input.current?.focus({ preventScroll: true }), []);

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-label="Insert a variable"
      className={cn("pv-vars", POPOVER_SHADOW)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose(true);
      }}
    >
      <input
        ref={input}
        aria-label="Find a variable, or name your own"
        placeholder="Find one, or name your own"
        maxLength={40}
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          const pick = name.trim() ? (found[0] ?? (isNew ? key : null)) : null;
          if (pick) onPick(pick);
        }}
      />
      {found.length ? (
        <section>
          <h4>
            <Sparkles aria-hidden="true" />
            Filled in for you
          </h4>
          {found.map((known) => (
            <button key={known} type="button" className={tagClass(known)} onClick={() => onPick(known)}>
              {KNOWN[known]}
            </button>
          ))}
        </section>
      ) : null}
      {isNew ? (
        <section>
          <h4>
            <Plus aria-hidden="true" />
            Your own
          </h4>
          <button type="button" className={tagClass(key)} onClick={() => onPick(key)}>
            {labelOf(key)}
          </button>
          <p>You fill this in when you send the email.</p>
        </section>
      ) : name.trim() ? null : (
        <p>Need something else? Type its name, for example Joining date.</p>
      )}
    </div>,
    document.body,
  );
}
