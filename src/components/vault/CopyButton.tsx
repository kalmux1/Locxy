import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useClipboard } from '@/hooks/useClipboard';

interface Props {
  value: string;
  label?: string;
  className?: string;
  onBeforeCopy?: () => Promise<boolean>;
}

export function CopyButton({ value, label = 'Secret', className, onBeforeCopy }: Props) {
  const { copy, wasJustCopied } = useClipboard();

  const handleClick = async () => {
    if (!value) return;
    if (onBeforeCopy) {
      const ok = await onBeforeCopy();
      if (!ok) return;
    }
    await copy(value, label);
  };

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      disabled={!value}
      aria-label={`Copy ${label.toLowerCase()}`}
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted',
        'hover:bg-elevated hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent',
        className
      )}
    >
      {wasJustCopied ? (
        <Check className="h-4 w-4 text-success" />
      ) : (
        <Copy className="h-4 w-4" />
      )}
    </button>
  );
}