import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@renderer/lib/utils';

/**
 * Renders an agent/persona message with formatting (markdown) instead of a
 * single inline blob: paragraphs, lists, ordered steps, bold/italic, inline
 * code, fenced code blocks, links and tables — styled for the dark theme.
 */
export const MessageContent = memo(function MessageContent({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-2 text-sm leading-relaxed [&>*:first-child]:mt-0 [&>*:last-child]:mb-0', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="whitespace-pre-wrap">{children}</p>,
          ul: ({ children }) => <ul className="ml-4 flex list-disc flex-col gap-1 marker:text-fg-faint">{children}</ul>,
          ol: ({ children }) => <ol className="ml-4 flex list-decimal flex-col gap-1 marker:text-fg-faint">{children}</ol>,
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          strong: ({ children }) => <strong className="font-semibold text-fg">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          a: ({ children, href }) => (
            <a href={href} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2 hover:text-accent-hover">
              {children}
            </a>
          ),
          h1: ({ children }) => <h3 className="mt-1 text-sm font-semibold text-fg">{children}</h3>,
          h2: ({ children }) => <h3 className="mt-1 text-sm font-semibold text-fg">{children}</h3>,
          h3: ({ children }) => <h4 className="mt-1 text-[13px] font-semibold text-fg">{children}</h4>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-border-strong pl-3 text-fg-muted">{children}</blockquote>
          ),
          hr: () => <hr className="border-border" />,
          code: ({ className: cl, children }) => {
            const isBlock = /language-/.test(cl ?? '');
            if (isBlock) {
              return (
                <code className="block overflow-x-auto rounded-md border border-border bg-canvas px-3 py-2 font-mono text-[12px] leading-relaxed text-fg">
                  {children}
                </code>
              );
            }
            return (
              <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[12px] text-fg">{children}</code>
            );
          },
          pre: ({ children }) => <pre className="overflow-x-auto">{children}</pre>,
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">{children}</table>
            </div>
          ),
          th: ({ children }) => <th className="border border-border px-2 py-1 text-left font-medium text-fg-muted">{children}</th>,
          td: ({ children }) => <td className="border border-border px-2 py-1">{children}</td>,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
