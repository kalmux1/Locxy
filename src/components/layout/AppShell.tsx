import { useNavigationStore } from '@/store/useNavigationStore';
import { CommandPalette } from '@/components/CommandPalette';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ToastContainer } from '@/components/ui/Toast';
import { ItemModal } from '@/components/vault/modals/ItemModal';
import { FolderModal } from '@/components/vault/modals/FolderModal';
import { Footer } from './Footer';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import { Sidebar, SidebarDrawer } from './Sidebar';

import { VaultView } from '@/views/VaultView';
import { GeneratorView } from '@/views/GeneratorView';
import { SendView } from '@/views/SendView';
import { ReportsView } from '@/views/ReportsView';
import { SettingsView } from '@/views/SettingsView';

function ViewRouter() {
  const activeView = useNavigationStore((s) => s.activeView);
  switch (activeView) {
    case 'vault':
      return <VaultView />;
    case 'generator':
      return <GeneratorView />;
    case 'send':
      return <SendView />;
    case 'reports':
      return <ReportsView />;
    case 'settings':
      return <SettingsView />;
  }
}

export function AppShell() {
  return (
    <>
      <div className="flex h-dvh bg-canvas text-ink">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col pb-14 md:pb-0">
          <Header />
          <main className="min-h-0 flex-1 overflow-hidden">
            <ViewRouter />
          </main>
          <Footer />
        </div>
      </div>
      <MobileNav />
      <SidebarDrawer />
      <CommandPalette />
      <ItemModal />
      <FolderModal />
      <ConfirmDialog />
      <ToastContainer />
    </>
  );
}