import logoSrc from '@/assets/locxy-logo.png';
import { cn } from '@/lib/utils';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZES = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-16 w-16 rounded-2xl'
} as const;

export function Logo({ size = 'md', className }: LogoProps) {
  return (
    <img
      src={logoSrc}
      alt="Locxy"
      draggable={false}
      className={cn(
        'inline-block shrink-0 select-none object-cover shadow-glow',
        SIZES[size],
        className
      )}
    />
  );
}