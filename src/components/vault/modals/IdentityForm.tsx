import { useEffect, useState } from 'react';

import { Input } from '@/components/ui/Input';
import type { IdentityData, IdentityItemPayload } from '@/types/vault';

type FullPayload = IdentityItemPayload;

interface Props {
  initial: IdentityItemPayload | null;
  onChange: (payload: FullPayload, valid: boolean) => void;
}

const BLANK: IdentityData = {
  title: '', firstName: '', middleName: '', lastName: '', username: '', company: '',
  ssn: '', passportNumber: '', licenseNumber: '', email: '', phone: '',
  address1: '', address2: '', address3: '', city: '', state: '', postalCode: '',
  country: '', birthDate: ''
};

const FIELDS: ReadonlyArray<{ key: keyof IdentityData; label: string; type?: string }> = [
  { key: 'firstName', label: 'First name' },
  { key: 'middleName', label: 'Middle name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'company', label: 'Company' },
  { key: 'address1', label: 'Address 1' },
  { key: 'address2', label: 'Address 2' },
  { key: 'address3', label: 'Address 3' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'postalCode', label: 'Postal code' },
  { key: 'country', label: 'Country' },
  { key: 'ssn', label: 'SSN' },
  { key: 'passportNumber', label: 'Passport' },
  { key: 'licenseNumber', label: 'License' },
  { key: 'birthDate', label: 'Birth date', type: 'date' }
];

export function IdentityForm({ initial, onChange }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [data, setData] = useState<IdentityData>(initial?.identity ?? BLANK);

  useEffect(() => {
    const payload: FullPayload = {
      type: 'identity',
      name,
      notes,
      reprompt: initial?.reprompt ?? 0,
      customFields: initial?.customFields ?? [],
      identity: data
    };
    onChange(payload, name.trim().length > 0);
  }, [name, notes, data, initial, onChange]);

  const set = (k: keyof IdentityData, v: string) =>
    setData((d) => ({ ...d, [k]: v }));

  return (
    <div className="space-y-3">
      <Input
        label="Item name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Personal identity"
        required
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {FIELDS.map(({ key, label, type }) => (
          <Input
            key={key}
            label={label}
            type={type}
            value={data[key]}
            onChange={(e) => set(key, e.target.value)}
          />
        ))}
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Notes</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className="w-full rounded-lg border border-line bg-elevated p-2 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
        />
      </div>
    </div>
  );
}