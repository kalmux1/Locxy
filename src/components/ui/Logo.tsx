import logoSrc from '@/assets/locxy-logo.png';
import { cn } from '@/lib/utils';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  className?: string;
}

const SIZES = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-16 w-16 rounded-2xl',
  xl: 'h-24 w-24 rounded-2xl'
} as const;

export function Logo({ size = 'md', animated = false, className }: LogoProps) {
  if (!animated) {
    return (
      <img
        src={logoSrc}
        alt="Locxy"
        draggable={false}
        className={cn(
          'inline-block aspect-square shrink-0 select-none object-contain shadow-glow',
          SIZES[size],
          className
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        'relative inline-flex aspect-square shrink-0 select-none items-center justify-center animate-logo-enter',
        SIZES[size],
        className
      )}
    >
      {/* Ambient pulsing glow behind the square logo */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-2.5 rounded-[inherit] bg-linear-to-tr from-iris-600/40 via-brand/30 to-aqua-400/25 blur-xl animate-aura-pulse"
      />

      {/* Floating square container preserving full original logo */}
      <div className="relative h-full w-full overflow-hidden rounded-[inherit] ring-1 ring-iris-400/40 shadow-glow animate-float">
        <img
          src={logoSrc}
          alt="Locxy"
          draggable={false}
          className="h-full w-full object-contain"
        />

        {/* Subtle diagonal light sheen across the square logo */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 w-1/2 bg-linear-to-r from-transparent via-white/25 to-transparent animate-logo-sheen"
        />
      </div>
    </div>
  );
}