import { useEffect, useMemo, useState } from 'react';

import { useVaultStore } from '@/store/useVaultStore';
import { useNavigationStore, type AppView } from '@/store/useNavigationStore';
import { useAuthBootstrap } from '@/hooks/useAuthBootstrap';
import { useCommandPalette } from '@/hooks/useCommandPalette';
import { useTheme } from '@/hooks/useTheme';
import { useVaultSync } from '@/hooks/useVaultSync';

import { AppShell } from '@/components/layout/AppShell';
import { Logo } from '@/components/ui/Logo';
import { ToastContainer } from '@/components/ui/Toast';
import { AuthView } from '@/views/AuthView';
import { LockView } from '@/views/LockView';
import { SendReceiveView } from '@/views/SendReceiveView';

const VALID_VIEWS: readonly AppView[] = [
  'vault',
  'generator',
  'send',
  'reports',
  'settings'
];

function SplashView() {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas bg-vault-grid px-6">
      <div className="flex flex-col items-center text-center">
        <Logo size="xl" animated />
        <h1 className="mt-6 text-xl font-bold tracking-tight text-ink animate-rise">
          Locxy
        </h1>
        <p className="mt-1.5 text-xs font-medium tracking-wide text-muted animate-fade-in">
          Zero-Knowledge Vault
        </p>
      </div>
    </div>
  );
}

function useInitialRoute(): void {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    if (view && (VALID_VIEWS as readonly string[]).includes(view)) {
      useNavigationStore.getState().setActiveView(view as AppView);
    }
  }, []);
}

export default function App() {
  useAuthBootstrap();
  useCommandPalette();
  useTheme();
  useVaultSync();
  useInitialRoute();

  const status = useVaultStore((s) => s.status);
  const [minSplashElapsed, setMinSplashElapsed] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setMinSplashElapsed(true), 750);
    return () => window.clearTimeout(timer);
  }, []);

  const sendId = useMemo(() => {
    const match = window.location.pathname.match(/^\/send\/([^/]+)$/);
    return match ? decodeURIComponent(match[1]) : null;
  }, []);

  if (sendId) {
    return (
      <>
        <SendReceiveView sendId={sendId} />
        <ToastContainer />
      </>
    );
  }

  if (status === 'initialising' || !minSplashElapsed) return <SplashView />;
  if (status === 'signed-out') return <AuthView />;
  if (status === 'locked') return <LockView />;
  return <AppShell />;
}