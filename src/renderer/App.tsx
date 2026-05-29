import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { CasesView } from './views/Cases';
import { AgentsView } from './views/Agents';
import { ConnectorsView } from './views/Connectors';
import { RunsView } from './views/Runs';
import { CompareView } from './views/Compare';
import { SettingsView } from './views/Settings';

const NAV = [
  { to: '/cases', label: 'Cases' },
  { to: '/agents', label: 'Agents' },
  { to: '/connectors', label: 'Connectors' },
  { to: '/runs', label: 'Runs' },
  { to: '/compare', label: 'Compare' },
  { to: '/settings', label: 'Settings' },
];

export default function App() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', height: '100vh' }}>
      <aside style={{ borderRight: '1px solid var(--border)', padding: 12, background: 'var(--bg-2)' }}>
        <h2 style={{ margin: '4px 0 18px', fontSize: 18 }}>TrainAI</h2>
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {NAV.map(n => (
            <NavLink key={n.to} to={n.to} style={({ isActive }) => ({
              padding: '6px 10px', borderRadius: 6, textDecoration: 'none',
              color: isActive ? 'var(--fg)' : 'var(--fg-2)',
              background: isActive ? 'var(--bg-3)' : 'transparent',
            })}>{n.label}</NavLink>
          ))}
        </nav>
      </aside>
      <main style={{ overflow: 'auto', padding: 24 }}>
        <Routes>
          <Route path="/" element={<Navigate to="/cases" replace />} />
          <Route path="/cases/*" element={<CasesView />} />
          <Route path="/agents/*" element={<AgentsView />} />
          <Route path="/connectors/*" element={<ConnectorsView />} />
          <Route path="/runs/*" element={<RunsView />} />
          <Route path="/compare" element={<CompareView />} />
          <Route path="/settings" element={<SettingsView />} />
        </Routes>
      </main>
    </div>
  );
}
