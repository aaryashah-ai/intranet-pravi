import ReactMarkdown from "react-markdown";
import { keepEmptyLines, readTags } from "@/shared/lib/formatting";

/** Text written with MarkdownField. Other HTML is ignored, and pictures are left out because they load from other sites. */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="pv-md">
      <ReactMarkdown
        remarkPlugins={[readTags]}
        disallowedElements={["img"]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {keepEmptyLines(text)}
      </ReactMarkdown>
    </div>
  );
}
