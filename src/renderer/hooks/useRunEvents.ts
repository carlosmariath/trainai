import { useEffect } from 'react';
import { ipc } from '../ipc/client';
import type { RunEvent } from '../../shared/types';

export function useRunEvents(handler: (e: RunEvent) => void, runId?: string): void {
  useEffect(() => {
    const unsub = ipc.onRunEvent(e => { if (!runId || e.runId === runId) handler(e); });
    return () => { unsub(); };
  }, [handler, runId]);
}
