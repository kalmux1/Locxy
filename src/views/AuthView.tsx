import { AlertCircle, Lock, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useVaultStore } from '@/store/useVaultStore';
import { signIn } from '@/services/authService';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Logo } from '@/components/ui/Logo';

export function AuthView() {
  const setSession = useVaultStore((s) => s.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstTimeActivation, setFirstTimeActivation] = useState(false);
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
      const session = await signIn(email, password, firstTimeActivation);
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
      {/* Left Branding Panel — Desktop */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line/60 bg-linear-to-br from-iris-600/25 via-canvas to-aqua-500/10 p-12 lg:flex">
        <div
          className="pointer-events-none absolute -right-40 -top-40 h-96 w-96 rounded-full bg-iris-500/20 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-aqua-500/10 blur-3xl"
          aria-hidden
        />

        <div className="relative flex items-center gap-3.5">
          <Logo size="lg" animated />
          <span className="text-2xl font-bold tracking-tight text-ink">Locxy</span>
        </div>

        <div className="relative max-w-md space-y-5">
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-ink">
            Your vault.
            <br />
            Your keys.
            <br />
            No one else.
          </h1>
          <p className="text-base leading-relaxed text-muted">
            Locxy is a zero-knowledge password manager. Everything is encrypted on your
            device — not even our servers can read your data.
          </p>
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3.5 py-1.5 text-xs font-medium text-muted">
            <ShieldCheck className="h-4 w-4 text-success" aria-hidden />
            <span>AES-256-GCM · Argon2id · Client-side</span>
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-muted/80">
          <Lock className="h-3.5 w-3.5 text-brand" aria-hidden />
          <span>End-to-end encrypted before leaving your browser</span>
        </div>
      </aside>

      {/* Right Sign-In Column */}
      <main className="flex min-h-dvh flex-col justify-between px-6 pt-safe pb-safe sm:px-10">
        <div className="h-4 shrink-0" aria-hidden />

        <div className="mx-auto my-auto w-full max-w-md py-8 animate-rise">
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <Logo size="lg" animated />
            <span className="mt-3.5 text-xl font-bold tracking-tight text-ink">Locxy</span>
          </div>

          <div className="text-center lg:text-left">
            <h2 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Welcome back
            </h2>
            <p className="mt-2 text-sm text-muted">
              Sign in with your provisioned email and master password.
            </p>
          </div>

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

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-surface/70 px-3 py-2.5 text-xs text-muted transition hover:border-brand/40">
              <input
                type="checkbox"
                checked={firstTimeActivation}
                onChange={(e) => setFirstTimeActivation(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 accent-brand"
              />
              <span>
                <strong className="font-medium text-ink">First-time account activation</strong>
                <span className="block text-[11px] text-muted">
                  Only enable on your very first login with an admin-provisioned password (min 12 chars).
                </span>
              </span>
            </label>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger animate-pop">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
              {firstTimeActivation ? 'Activate & sign in' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-muted">
            Private access only — accounts are provisioned via Firebase Console.
          </p>
        </div>

        <Footer variant="minimal" />
      </main>
    </div>
  );
}