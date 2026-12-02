import { cn } from '@/lib/utils';

interface FooterProps {
  variant?: 'default' | 'minimal';
}

export function Footer({ variant = 'default' }: FooterProps) {
  if (variant === 'minimal') {
    return (
      <footer className="shrink-0 py-4 text-center text-xs text-muted">
        <span>
          © 2026 Locxy · Created by{' '}
          <a
            href="https://kalmux1.github.io/Kalmux-Portfolio/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-brand transition hover:underline"
          >
            Kalmux
          </a>
        </span>
      </footer>
    );
  }

  return (
    <footer className="hidden shrink-0 items-center justify-center border-t border-line bg-surface/90 px-4 py-2 text-xs text-muted backdrop-blur-sm md:flex">
      <span>
        © 2026 Locxy · Created by{' '}
        <a
          href="https://kalmux1.github.io/Kalmux-Portfolio/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-brand transition hover:underline"
        >
          Kalmux
        </a>
      </span>
    </footer>
  );
}