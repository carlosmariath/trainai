import * as React from 'react';
import { Toaster as SonnerToaster, toast } from 'sonner';

export { toast };

export type ToasterProps = React.ComponentProps<typeof SonnerToaster>;

export function Toaster(props: ToasterProps) {
  return (
    <SonnerToaster
      theme="dark"
      toastOptions={{
        classNames: {
          toast:
            'bg-elevated border border-border text-fg rounded-md shadow-2xl text-sm',
          title: 'text-fg font-medium',
          description: 'text-fg-muted',
          actionButton: 'bg-accent text-white',
          cancelButton: 'bg-surface-2 text-fg-muted',
          error: 'text-fail',
          success: 'text-pass',
          warning: 'text-warn',
          info: 'text-info',
          closeButton: 'bg-surface-2 border-border text-fg-muted',
        },
      }}
      {...props}
    />
  );
}
