import { AlertCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useVaultStore } from '@/store/useVaultStore';
import { signOut, unlock } from '@/services/authService';
import { Footer } from '@/components/layout/Footer';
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
    <div className="flex min-h-dvh flex-col justify-between bg-canvas px-4 pt-safe pb-safe">
      <div className="h-4 shrink-0" aria-hidden />

      <main className="mx-auto my-auto w-full max-w-sm py-8 animate-rise">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo size="lg" animated />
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
            <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger animate-pop">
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
      </main>

      <Footer variant="minimal" />
    </div>
  );
}