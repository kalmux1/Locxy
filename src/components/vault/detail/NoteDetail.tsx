import type { DecryptedVaultItem, NoteItemPayload } from '@/types/vault';

interface Props {
  item: DecryptedVaultItem & { payload: NoteItemPayload };
}

export function NoteDetail({ item }: Props) {
  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <pre className="whitespace-pre-wrap break-words font-sans text-sm text-ink">
        {item.payload.notes || 'No content.'}
      </pre>
    </section>
  );
}