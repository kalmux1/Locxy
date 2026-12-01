import { cn } from '@/lib/utils';

interface FooterProps {
  variant?: 'bar' | 'minimal';
  className?: string;
}

export function Footer({ variant = 'bar', className }: FooterProps) {
  return (
    <footer
      className={cn(
        'w-full shrink-0 px-4 text-center text-xs text-muted',
        variant === 'bar'
          ? 'border-t border-line bg-surface/85 py-2.5 backdrop-blur-sm'
          : 'py-4',
        className
      )}
    >
      <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
        <span>© 2026 Locxy</span>
        <span aria-hidden className="text-muted/50">·</span>
        <span>
          Created by{' '}
          <a
            href="https://kalmux1.github.io/Kalmux-Portfolio/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-brand transition-colors hover:underline"
          >
            Kalmux
          </a>
        </span>
      </p>
    </footer>
  );
}