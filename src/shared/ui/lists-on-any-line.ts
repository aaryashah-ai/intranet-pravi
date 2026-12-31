import { canSplit, findWrapping, canJoin } from "@tiptap/pm/transform";
import { Extension, InputRule } from "@tiptap/react";

/**
 * "- " and "1. " also make a list on a line that follows Shift+Enter, or a single new line in older text.
 * The editor's own rules only know the start of a paragraph, and such a line is in the middle of one.
 */
const RULES = [
  { list: "bulletList", sign: /\n([-+*])\s$/ },
  { list: "orderedList", sign: /\n(\d{1,3}\.)\s$/ },
];
const isBreak = (text: string) => text === "\n";

export const ListsOnAnyLine = Extension.create({
  name: "listsOnAnyLine",
  // before the editor's own rules, which would take the lines above along when those are empty
  priority: 1000,
  addInputRules() {
    return RULES.map(
      ({ list, sign }) =>
        new InputRule({
          find: (text) => {
            const match = sign.exec(text);
            // without the new line: only what was typed after it is taken away
            return match && { index: match.index + 1, text: match[0].slice(1), data: { start: parseInt(match[1], 10) } };
          },
          handler: ({ state, range, match }) => {
            const { tr } = state;
            const type = state.schema.nodes[list];
            const { $from } = state.selection;
            const item = $from.depth > 1 ? $from.node(-1) : null;
            const sameList = item?.type.name === "listItem" && $from.node(-2).type === type;

            // the rest of the paragraph after this line stays as it is
            if (!sameList) {
              const parent = $from.parent;
              const start = $from.start();
              let end = range.to;
              while (end < start + parent.content.size && !isBreak(parent.textBetween(end - start, end - start + 1, "", "\n"))) end++;
              if (end < start + parent.content.size) tr.delete(end, end + 1).split(end);
            }
            // the sign and the new line before it
            tr.delete(range.from - 1, range.to);
            const at = range.from - 1;
            const depth = sameList ? 2 : 1;
            if (!canSplit(tr.doc, at, depth)) return null;
            tr.split(at, depth);
            // in a list of the same kind this is simply the next point
            if (sameList) return;

            const inLine = at + 2;
            const block = tr.doc.resolve(inLine).blockRange();
            const wrapping = block && findWrapping(block, type, list === "orderedList" ? { start: match.data?.start ?? 1 } : undefined);
            if (!block || !wrapping) return null;
            tr.wrap(block, wrapping);
            const before = inLine - 1;
            if (tr.doc.resolve(before).nodeBefore?.type === type && canJoin(tr.doc, before)) tr.join(before);
          },
        }),
    );
  },
});
