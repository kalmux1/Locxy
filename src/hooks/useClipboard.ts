import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/store/useToastStore';

const CLEAR_DELAY_MS = 30_000;
const FEEDBACK_MS = 1_500;

/**
 * Copies text to the clipboard, clears it after 30 s, and returns a short-
 * lived `wasJustCopied` flag that flips back to false automatically.
 *
 * The clear timer writes an empty string. If the user has already copied
 * something else in the meantime, the read-only Clipboard API won't let us
 * verify — but by design a slightly over-eager wipe is safer than leaving a
 * password on the clipboard indefinitely.
 */
export function useClipboard(): {
  copy: (text: string, label?: string) => Promise<void>;
  wasJustCopied: boolean;
} {
  const [wasJustCopied, setWasJustCopied] = useState(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (clearTimer.current) clearTimeout(clearTimer.current);
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    },
    []
  );

  const copy = useCallback(async (text: string, label = 'Secret') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setWasJustCopied(true);
      toast.success(`${label} copied — clears in 30 s`);
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      feedbackTimer.current = setTimeout(() => setWasJustCopied(false), FEEDBACK_MS);

      if (clearTimer.current) clearTimeout(clearTimer.current);
      clearTimer.current = setTimeout(async () => {
        try {
          await navigator.clipboard.writeText('');
          toast.info('Clipboard cleared');
        } catch {
          /* another tab may hold the clipboard — nothing to do */
        }
      }, CLEAR_DELAY_MS);
    } catch {
      toast.error('Could not copy to clipboard');
    }
  }, []);

  return { copy, wasJustCopied };
}