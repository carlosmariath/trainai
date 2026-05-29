import * as React from 'react';
import { cn } from '@renderer/lib/utils';

export type RunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface StatusDotProps extends React.ComponentProps<'span'> {
  status: RunStatus;
  pass?: boolean;
}

export function statusDotClass(status: RunStatus, pass?: boolean): string {
  switch (status) {
    case 'running':
      return 'bg-accent animate-pulse-ring';
    case 'completed':
      return pass ? 'bg-pass' : 'bg-fail';
    case 'error':
      return 'bg-fail';
    case 'queued':
    case 'cancelled':
    default:
      return 'bg-fg-faint';
  }
}

export function StatusDot({ status, pass, className, ...props }: StatusDotProps) {
  return (
    <span
      className={cn(
        'inline-block h-2 w-2 shrink-0 rounded-full',
        statusDotClass(status, pass),
        className,
      )}
      {...props}
    />
  );
}
