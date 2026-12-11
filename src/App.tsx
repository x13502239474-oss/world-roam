import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { SettingsModal } from './components/SettingsModal';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { FavoritesPage } from './pages/FavoritesPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { RandomExplorePage } from './pages/RandomExplorePage';
import { StreetViewPage } from './pages/StreetViewPage';
import { WorldMapPage } from './pages/WorldMapPage';

function ToastHost() {
  const { toastMessage } = useAppState();
  if (!toastMessage) return null;
  return (
    <div className="toast-pill" role="status" aria-live="polite">
      {toastMessage}
    </div>
  );
}

export function App() {
  return (
    <AppStateProvider>
      <HashRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/map" element={<WorldMapPage />} />
            <Route path="/random" element={<RandomExplorePage />} />
            <Route path="/favorites" element={<FavoritesPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/streetview" element={<StreetViewPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
        <SettingsModal />
        <ToastHost />
      </HashRouter>
    </AppStateProvider>
  );
}

export default App;
