import { AlertCircle, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useVaultStore } from '@/store/useVaultStore';
import { signIn } from '@/services/authService';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Logo } from '@/components/ui/Logo';

export function AuthView() {
  const setSession = useVaultStore((s) => s.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }
    if (!password) {
      setError('Please enter your master password');
      return;
    }

    setLoading(true);
    try {
      const session = await signIn(email, password);
      setSession({
        user: session.user,
        masterKey: session.masterKey,
        vaultKey: session.vaultKey,
        authHash: session.authHash,
        profile: session.profile
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-2">
      {/* Branding panel — desktop only */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-linear-to-br from-iris-600/25 via-canvas to-aqua-500/10 p-12 lg:flex">
        <div className="pointer-events-none absolute -right-40 -top-40 h-96 w-96 rounded-full bg-iris-500/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-aqua-500/10 blur-3xl" aria-hidden />

        <div className="relative flex items-center gap-3">
          <Logo size="lg" />
          <span className="text-2xl font-bold tracking-tight text-ink">Locxy</span>
        </div>

        <div className="relative max-w-md space-y-4">
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-ink">
            Your vault.
            <br />
            Your keys.
            <br />
            No one else.
          </h1>
          <p className="text-muted">
            Locxy is a zero-knowledge password manager. Everything is encrypted on your
            device — not even our servers can read your data.
          </p>
          <div className="flex items-center gap-2 text-sm text-muted">
            <ShieldCheck className="h-4 w-4 text-success" aria-hidden />
            <span>AES-256-GCM · Argon2id · Client-side</span>
          </div>
        </div>

        <p className="relative text-xs text-muted/70">
          © {new Date().getFullYear()} Locxy
        </p>
      </aside>

      {/* Sign-in panel */}
      <main className="flex items-center justify-center px-6 py-10 md:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center lg:hidden">
            <Logo size="lg" className="mx-auto" />
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">
            Welcome back
          </h2>
          <p className="mt-2 text-sm text-muted">
            Sign in with your provisioned email and master password.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />

            <Input
              label="Master password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your master password"
              required
            />

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
              Sign in
            </Button>
          </form>

          {/* Inside <aside>, replace the bottom <p> tag: */}
        <p className="relative text-xs text-muted/70">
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
      </main>
    </div>
  );
}