import { NavLink } from 'react-router-dom';
import {
  MessagesSquare,
  Bot,
  Plug,
  Play,
  GitCompareArrows,
  Settings2,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@renderer/lib/utils';

type NavItem = { to: string; label: string; icon: LucideIcon };

const WORKSPACE: NavItem[] = [
  { to: '/cases', label: 'Cases', icon: MessagesSquare },
  { to: '/agents', label: 'Agents', icon: Bot },
  { to: '/connectors', label: 'Connectors', icon: Plug },
  { to: '/runs', label: 'Runs', icon: Play },
  { to: '/compare', label: 'Compare', icon: GitCompareArrows },
];

function NavRow({ to, label, icon: Icon }: NavItem) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'group relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors',
          isActive
            ? 'bg-surface-2 text-fg'
            : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent" />
          )}
          <Icon size={16} className="shrink-0" />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
}

export function AppSidebar() {
  return (
    <aside className="flex flex-col border-r border-border bg-surface/60 px-3 py-4 backdrop-blur">
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-1.5">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          className="text-accent"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="3"
            width="13"
            height="13"
            rx="3.5"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <rect
            x="8"
            y="8"
            width="13"
            height="13"
            rx="3.5"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.6"
          />
        </svg>
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-tight text-fg">
            TrainAI
          </span>
          <span className="mt-1 text-[11px] text-fg-faint">
            agent validation console
          </span>
        </div>
      </div>

      {/* Workspace nav */}
      <nav className="mt-7 flex flex-col gap-0.5">
        <p className="mb-1 px-2.5 text-[11px] uppercase tracking-wider text-fg-faint">
          Workspace
        </p>
        {WORKSPACE.map((item) => (
          <NavRow key={item.to} {...item} />
        ))}
      </nav>

      {/* Settings — bottom */}
      <nav className="mt-auto flex flex-col gap-0.5 pt-4">
        <NavRow to="/settings" label="Settings" icon={Settings2} />
      </nav>

      {/* Footer */}
      <div className="mt-3 px-2.5 text-[11px] text-fg-faint">v0.0.1</div>
    </aside>
  );
}
