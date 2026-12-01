import { useEffect, useState } from 'react';

import { Input } from '@/components/ui/Input';
import type { NoteItemPayload } from '@/types/vault';

type FullPayload = NoteItemPayload;

interface Props {
  initial: NoteItemPayload | null;
  onChange: (payload: FullPayload, valid: boolean) => void;
}

export function NoteForm({ initial, onChange }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');

  useEffect(() => {
    const payload: FullPayload = {
      type: 'note',
      name,
      notes,
      reprompt: initial?.reprompt ?? 0,
      customFields: initial?.customFields ?? [],
      secureNote: { type: 0 }
    };
    onChange(payload, name.trim().length > 0);
  }, [name, notes, initial, onChange]);

  return (
    <div className="space-y-3">
      <Input
        label="Title"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Recovery codes, WiFi password, etc."
        required
      />
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Content</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={12}
          className="w-full rounded-lg border border-line bg-elevated p-3 font-mono text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
        />
      </div>
    </div>
  );
}