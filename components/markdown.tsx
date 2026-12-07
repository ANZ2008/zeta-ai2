import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
export default function Markdown({
  children,
  onCitation,
}: {
  children: string;
  onCitation?: (page: number, context: string) => void;
}) {
  let value = children
    .replace(/\\\[/g, () => "$$")
    .replace(/\\\]/g, () => "$$")
    .replace(/\\\(/g, "$")
    .replace(/\\\)/g, "$");
  if (onCitation) value = value.replace(/\[ص\s*(\d+)\]/g, "[ص $1](#source-page-$1)");
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
      components={{
        a: ({ href, children: label }) => {
          const match = href?.match(/^#source-page-(\d+)$/);
          return match && onCitation ? (
            <button className="citation-link" onClick={() => onCitation(Number(match[1]), children)}>
              {label}
            </button>
          ) : (
            <a href={href} rel="noopener noreferrer">
              {label}
            </a>
          );
        },
      }}
    >
      {value}
    </ReactMarkdown>
  );
}
