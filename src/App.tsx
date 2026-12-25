import { BrowserRouter, Route, Routes, useLocation } from 'react-router';
import { useEffect } from 'react';
import i18n from './i18n';
import { Navbar } from './ui/Navbar';
import { LandingPage } from './ui/LandingPage';
import { NetworkBackdrop } from './ui/NetworkBackdrop';
import { Footer } from './ui/Footer';
import { ResourcesPage } from './ui/ResourcesPage';
import { CatalogPage } from './features/catalog/CatalogPage';
import { DeviceInspectorPage } from './features/device/DeviceInspectorPage';
import { ConnectPage } from './features/connect/ConnectPage';
import { LearnPage } from './features/learn/LearnPage';
import { ComparePage } from './features/compare/ComparePage';
import { LabPage } from './features/lab/LabPage';
import { RackLabPage } from './features/rack/RackLabPage';
import { NetworkSimLabPage } from './features/network/NetworkSimLabPage';
import { PonLabPage } from './features/pon/PonLabPage';
import { ServicesInstrumentsLabPage } from './features/services/ServicesInstrumentsLabPage';
import { MissionsLabPage } from './features/missions/MissionsLabPage';
import { LayersLabPage } from './features/layers/LayersLabPage';
import { DevicesGalleryPage } from './features/gallery/DevicesGalleryPage';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { PageTransition } from './ui/Feedback';
import { StyleguidePage } from './ui/StyleguidePage';
import { AnimLabPage } from './features/anim-lab/AnimLabPage';
import { FidelityReviewPage } from './features/dev/FidelityReviewPage';
import { AppPreloader } from './ui/AppPreloader';
import { RouteProgressBar } from './ui/RouteProgressBar';
import { syncGlobalEnginePause } from './anim';
import { applyThemeToDom, useAppStore } from './store/useAppStore';

function AppShell() {
  const location = useLocation();
  const theme = useAppStore((s) => s.theme);

  useEffect(() => {
    syncGlobalEnginePause(false);
  }, []);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const isFullViewport3D =
    location.pathname.startsWith('/device/') ||
    location.pathname === '/lab' ||
    location.pathname === '/labs/rack' ||
    location.pathname === '/connect';

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AppPreloader />
      <RouteProgressBar />
      {!isFullViewport3D && <NetworkBackdrop />}
      <Navbar />

      <div className="relative z-10 flex-1">
        <PageTransition transitionKey={location.pathname}>
          <Routes location={location}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/devices-gallery" element={<DevicesGalleryPage />} />
            <Route path="/device/:id" element={<DeviceInspectorPage />} />
            <Route path="/lab" element={<LabPage />} />
            <Route path="/labs/rack" element={<RackLabPage />} />
            <Route path="/labs/network" element={<NetworkSimLabPage />} />
            <Route path="/labs/pon" element={<PonLabPage />} />
            <Route path="/labs/services" element={<ServicesInstrumentsLabPage />} />
            <Route path="/labs/missions" element={<MissionsLabPage />} />
            <Route path="/layers" element={<LayersLabPage />} />
            <Route path="/connect" element={<ConnectPage />} />
            <Route path="/learn" element={<LearnPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/resources" element={<ResourcesPage />} />
            <Route path="/styleguide" element={<StyleguidePage />} />
            <Route path="/anim-lab" element={<AnimLabPage />} />
            <Route path="/dev/fidelity" element={<FidelityReviewPage />} />
          </Routes>
        </PageTransition>
      </div>

      {!isFullViewport3D && <Footer />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary
      fallback={(err, reset) => (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] p-6 text-center text-[var(--text-primary)]">
          <h1 className="text-xl font-semibold text-[#22D3EE]">
            {i18n.t('errors:boundaryTitle')}
          </h1>
          <p className="mt-2 max-w-[65ch] text-base leading-relaxed text-[var(--text-secondary)]">
            {err.message || i18n.t('errors:boundaryFallback')}
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-5 rounded-[12px] bg-[#22D3EE] px-5 py-2.5 text-sm font-semibold text-[#08090C] transition-colors duration-[250ms] ease-out hover:bg-[#38DFFA] cursor-pointer"
          >
            {i18n.t('errors:reloadApp')}
          </button>
        </div>
      )}
    >
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
