import { Routes, Route, Navigate } from 'react-router-dom';
import { TooltipProvider, Toaster } from './components/ui';
import { AppSidebar } from './components/AppSidebar';
import { AppTopbar } from './components/AppTopbar';
import { CasesView } from './views/Cases';
import { AgentsView } from './views/Agents';
import { ConnectorsView } from './views/Connectors';
import { RunsView } from './views/Runs';
import { CompareView } from './views/Compare';
import { SettingsView } from './views/Settings';

export default function App() {
  return (
    <TooltipProvider delayDuration={300}>
      <div className="grid h-screen grid-cols-[232px_1fr] bg-app-gradient text-fg">
        <AppSidebar />
        <div className="flex min-w-0 flex-col">
          <AppTopbar />
          <main className="flex-1 overflow-auto">
            <div className="mx-auto max-w-[1180px] px-7 py-6">
              <Routes>
                <Route path="/" element={<Navigate to="/cases" replace />} />
                <Route path="/cases/*" element={<CasesView />} />
                <Route path="/agents/*" element={<AgentsView />} />
                <Route path="/connectors/*" element={<ConnectorsView />} />
                <Route path="/runs/*" element={<RunsView />} />
                <Route path="/compare" element={<CompareView />} />
                <Route path="/settings" element={<SettingsView />} />
              </Routes>
            </div>
          </main>
        </div>
      </div>
      <Toaster />
    </TooltipProvider>
  );
}
