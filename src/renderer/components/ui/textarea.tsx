import * as React from 'react';
import { cn } from '@renderer/lib/utils';

export interface TextareaProps extends React.ComponentProps<'textarea'> {
  mono?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, mono = false, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        className={cn(
          'min-h-[80px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm leading-relaxed text-fg placeholder:text-fg-faint focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:border-accent focus-visible:outline-none transition-colors duration-150 disabled:opacity-50 disabled:pointer-events-none',
          mono && 'font-mono text-[13px]',
          className,
        )}
        {...props}
      />
    );
  },
);
Textarea.displayName = 'Textarea';
