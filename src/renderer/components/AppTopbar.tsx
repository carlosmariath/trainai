import { useLocation } from 'react-router-dom';
import { Search } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@renderer/components/ui';

function sectionTitle(pathname: string): string {
  const segment = pathname.split('/').filter(Boolean)[0] ?? 'cases';
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

export function AppTopbar() {
  const { pathname } = useLocation();

  return (
    <header className="flex h-12 items-center justify-between border-b border-border px-5">
      <span className="text-sm font-medium text-fg">
        {sectionTitle(pathname)}
      </span>

      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex h-7 cursor-default items-center gap-1.5 rounded-md border border-border px-2 text-[11px] text-fg-muted">
            <Search size={12} />
            <span>⌘K</span>
          </div>
        </TooltipTrigger>
        <TooltipContent>Command palette (coming soon)</TooltipContent>
      </Tooltip>
    </header>
  );
}
