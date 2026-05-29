import * as React from 'react';
import { cn } from '@renderer/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          'h-9 w-full rounded-md border border-border bg-surface px-3 text-sm text-fg placeholder:text-fg-faint focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:border-accent focus-visible:outline-none transition-colors duration-150 disabled:opacity-50 disabled:pointer-events-none',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';
