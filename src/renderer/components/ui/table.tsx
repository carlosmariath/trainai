import * as React from 'react';
import { cn } from '@renderer/lib/utils';

export const Table = React.forwardRef<
  HTMLTableElement,
  React.ComponentProps<'table'>
>(({ className, ...props }, ref) => (
  <table
    ref={ref}
    className={cn('w-full border-collapse text-sm', className)}
    {...props}
  />
));
Table.displayName = 'Table';

export const THead = React.forwardRef<
  HTMLTableSectionElement,
  React.ComponentProps<'thead'>
>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn('text-xs text-fg-muted', className)} {...props} />
));
THead.displayName = 'THead';

export const TBody = React.forwardRef<
  HTMLTableSectionElement,
  React.ComponentProps<'tbody'>
>(({ className, ...props }, ref) => (
  <tbody ref={ref} className={className} {...props} />
));
TBody.displayName = 'TBody';

export const TR = React.forwardRef<
  HTMLTableRowElement,
  React.ComponentProps<'tr'>
>(({ className, ...props }, ref) => (
  <tr ref={ref} className={cn('border-b border-border', className)} {...props} />
));
TR.displayName = 'TR';

export const TH = React.forwardRef<
  HTMLTableCellElement,
  React.ComponentProps<'th'>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn('px-3 py-2 text-left font-medium', className)}
    {...props}
  />
));
TH.displayName = 'TH';

export const TD = React.forwardRef<
  HTMLTableCellElement,
  React.ComponentProps<'td'>
>(({ className, ...props }, ref) => (
  <td ref={ref} className={cn('px-3 py-2.5', className)} {...props} />
));
TD.displayName = 'TD';
