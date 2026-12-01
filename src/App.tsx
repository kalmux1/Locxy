import { useEffect, useMemo } from 'react';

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
    <div className="grid min-h-dvh place-items-center bg-canvas">
      <div className="text-center">
        <Logo size="lg" className="mx-auto animate-pulse" />
        <p className="mt-6 text-sm text-muted">Unlocking Locxy…</p>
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

  if (status === 'initialising') return <SplashView />;
  if (status === 'signed-out') return <AuthView />;
  if (status === 'locked') return <LockView />;
  return <AppShell />;
}