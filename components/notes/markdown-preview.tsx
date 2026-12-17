import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function MarkdownPreview({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  if (!content.trim()) {
    return (
      <p className={"text-sm text-muted-foreground " + (className ?? "")}>
        Nothing to preview yet. Start writing in the editor.
      </p>
    );
  }
  return (
    <div className={"prose-note text-sm " + (className ?? "")}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}
