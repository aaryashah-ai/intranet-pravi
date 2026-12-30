/** Text with bold, italic, underline and lists is saved as markdown. The backend reads it the same way, in formatting.py. */

/** Markdown has no underline, and a new line inside a bullet is safest as a tag. No other tags are read. */
const TAG = /^<(\/?)(u|em|strong|br)\s*\/?>$/i;

interface Node {
  type: string;
  value?: string;
  data?: { hName: string };
  children?: Node[];
}

function withTags(nodes: Node[]): Node[] {
  const open: { name: string; before: Node[] }[] = [];
  let now: Node[] = [];
  for (const node of nodes) {
    const [, end, name = ""] = (node.type === "html" && TAG.exec(node.value ?? "")) || [];
    const tag = name.toLowerCase();
    // our own, because markdown adds a second new line after its break
    if (tag === "br" || node.type === "break") now.push({ type: "br", data: { hName: "br" } });
    else if (!tag) now.push(node.children ? { ...node, children: withTags(node.children) } : node);
    else if (!end) {
      open.push({ name: tag, before: now });
      now = [];
    } else if (open.at(-1)?.name === tag) {
      const inner = now;
      now = open.pop()!.before;
      now.push({ type: tag, data: { hName: tag }, children: inner });
    }
  }
  // a tag that never ends changes nothing
  while (open.length) now = [...open.pop()!.before, ...now];
  return now;
}

/** For react-markdown. */
export const readTags = () => (tree: unknown) => {
  const root = tree as Node;
  root.children = withTags(root.children ?? []);
};

/** Empty lines stay, as in the box where the text was written. Markdown alone joins them. */
export const keepEmptyLines = (text: string) =>
  text.replace(/\n{4,}/g, (lines) => `\n\n${"&nbsp;\n\n".repeat(Math.floor(lines.length / 2) - 1)}`);

/** The editor puts a backslash before "_", which would break {{candidate_name}}. */
export const keepPlaceholders = (text: string) => text.replace(/{{[^{}]*}}/g, (placeholder) => placeholder.replace(/\\/g, ""));

/** Someone's name or a job title inside formatted text, so that a sign in it is not read as formatting. */
export const asPlain = (text: string) => text.replace(/[\\`*_[\]<>&~#]/g, "\\$&");
