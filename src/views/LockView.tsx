import { AlertCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useVaultStore } from '@/store/useVaultStore';
import { signOut, unlock } from '@/services/authService';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Logo } from '@/components/ui/Logo';

export function LockView() {
  const email = useVaultStore((s) => s.user?.email);
  const setSession = useVaultStore((s) => s.setSession);
  const signOutLocal = useVaultStore((s) => s.signOutLocal);

  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await unlock(password);
      setSession({
        user: session.user,
        masterKey: session.masterKey,
        vaultKey: session.vaultKey,
        authHash: session.authHash,
        profile: session.profile
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlock vault');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      /* ignore */
    }
    signOutLocal();
  };

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Logo size="lg" className="mx-auto" />
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-ink">
            Vault locked
          </h1>
          {email && (
            <p className="mt-1.5 text-sm text-muted">
              Signed in as <span className="font-medium text-ink">{email}</span>
            </p>
          )}
        </div>

        <form onSubmit={handleUnlock} className="space-y-4">
          <Input
            label="Master password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your master password"
            autoFocus
            required
          />

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>{error}</span>
            </div>
          )}

          <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
            Unlock vault
          </Button>
        </form>

        <button
          type="button"
          onClick={handleSignOut}
          className="mt-6 w-full text-center text-sm text-muted transition hover:text-danger"
        >
          Sign out
        </button>

        <p className="mt-3 text-center text-xs text-muted lg:hidden">
            © 2026 Locxy · Created by{' '}
            <a
              href="https://kalmux1.github.io/Kalmux-Portfolio/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-brand hover:underline"
            >
              Kalmux
            </a>
        </p>
      </div>
    </div>
  );
}