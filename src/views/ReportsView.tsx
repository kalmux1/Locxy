import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  CopyCheck,
  GlobeLock,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { runVaultHealthAudit } from '@/services/healthService';
import { useNavigationStore } from '@/store/useNavigationStore';
import { useVaultStore } from '@/store/useVaultStore';
import type { HealthIssue, HealthReport } from '@/types/vault';

interface CategorySectionProps {
  title: string;
  description: string;
  issues: readonly HealthIssue[];
  severity: 'danger' | 'warning';
  icon: typeof ShieldAlert;
  onInspect: (itemId: string) => void;
}

function CategorySection({
  title,
  description,
  issues,
  severity,
  icon: Icon,
  onInspect
}: CategorySectionProps) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
              issues.length === 0
                ? 'bg-success/10 text-success'
                : severity === 'danger'
                  ? 'bg-danger/10 text-danger'
                  : 'bg-warning/10 text-warning'
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ink">{title}</h2>
            <p className="mt-0.5 text-xs text-muted">{description}</p>
          </div>
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums',
            issues.length === 0
              ? 'bg-success/15 text-success'
              : severity === 'danger'
                ? 'bg-danger/15 text-danger'
                : 'bg-warning/15 text-warning'
          )}
        >
          {issues.length}
        </span>
      </div>

      {issues.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {issues.map((issue, idx) => (
            <li key={`${issue.itemId}-${idx}`} className="py-2.5">
              <button
                type="button"
                onClick={() => onInspect(issue.itemId)}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1 text-left transition hover:bg-elevated"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink">{issue.itemName}</div>
                  <div className="truncate text-xs text-muted">{issue.detail}</div>
                </div>
                <span className="shrink-0 text-xs font-medium text-brand">Open →</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ReportsView() {
  const items = useVaultStore((s) => s.items);
  const setSelectedItemId = useVaultStore((s) => s.setSelectedItemId);
  const setFilter = useVaultStore((s) => s.setFilter);
  const setActiveView = useNavigationStore((s) => s.setActiveView);

  const [report, setReport] = useState<HealthReport | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const startScan = async (checkBreaches: boolean) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setScanning(true);
    setError(null);
    setProgress(null);

    try {
      const result = await runVaultHealthAudit(items, {
        checkBreaches,
        signal: ctrl.signal,
        onProgress: (done, total) => setProgress({ done, total })
      });
      if (!ctrl.signal.aborted) {
        setReport(result);
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Health scan failed');
      }
    } finally {
      if (!ctrl.signal.aborted) {
        setScanning(false);
        setProgress(null);
      }
    }
  };

  useEffect(() => {
    void startScan(true);
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inspectItem = (itemId: string) => {
    setFilter('all');
    setSelectedItemId(itemId);
    setActiveView('vault');
  };

  return (
    <div className="h-full overflow-y-auto bg-canvas scrollbar-thin">
      <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-8">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-brand" aria-hidden />
              <h1 className="text-xl font-semibold text-ink md:text-2xl">Vault Health</h1>
            </div>
            <p className="mt-1 text-sm text-muted">
              Local audit + Have I Been Pwned k-Anonymity check (only 5-char SHA-1 prefixes leave your device).
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            loading={scanning}
            onClick={() => void startScan(true)}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Re-scan
          </Button>
        </header>

        {progress && (
          <div className="rounded-xl border border-line bg-surface px-4 py-3 text-xs text-muted">
            Checking breach range {progress.done} of {progress.total} unique passwords…
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            {error} — showing local checks if available.
          </div>
        )}

        {report && (
          <>
            <section className="flex items-center justify-between rounded-2xl border border-line bg-surface p-5">
              <div>
                <div className="text-xs uppercase tracking-wider text-muted">Security score</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span
                    className={cn(
                      'text-3xl font-bold tabular-nums',
                      report.score >= 85
                        ? 'text-success'
                        : report.score >= 60
                          ? 'text-warning'
                          : 'text-danger'
                    )}
                  >
                    {report.score}%
                  </span>
                  <span className="text-xs text-muted">
                    across {report.scanned} login {report.scanned === 1 ? 'item' : 'items'}
                  </span>
                </div>
              </div>
              <CheckCircle2
                className={cn(
                  'h-10 w-10',
                  report.score >= 85 ? 'text-success' : 'text-muted/40'
                )}
                aria-hidden
              />
            </section>

            <div className="space-y-4">
              <CategorySection
                title="Exposed passwords"
                description="Passwords found in known public data breaches via HIBP k-Anonymity."
                issues={report.exposed}
                severity="danger"
                icon={ShieldAlert}
                onInspect={inspectItem}
              />

              <CategorySection
                title="Reused passwords"
                description="Logins sharing the exact same password increase credential-stuffing risk."
                issues={report.reused}
                severity="warning"
                icon={CopyCheck}
                onInspect={inspectItem}
              />

              <CategorySection
                title="Weak passwords"
                description="Short or predictable passwords that are easy to crack offline."
                issues={report.weak}
                severity="warning"
                icon={AlertTriangle}
                onInspect={inspectItem}
              />

              <CategorySection
                title="Unsecured websites (HTTP)"
                description="Logins using unencrypted http:// URLs instead of https://."
                issues={report.insecure}
                severity="warning"
                icon={GlobeLock}
                onInspect={inspectItem}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}