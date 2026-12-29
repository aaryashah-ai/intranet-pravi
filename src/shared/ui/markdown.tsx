import ReactMarkdown from "react-markdown";

/** Text written with markdown. Raw HTML is ignored, and pictures are left out because they load from other sites. */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="pv-md">
      <ReactMarkdown
        disallowedElements={["img"]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
