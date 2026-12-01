import { CopyButton } from '../CopyButton';
import type {
  DecryptedVaultItem,
  IdentityData,
  IdentityItemPayload
} from '@/types/vault';

interface Props {
  item: DecryptedVaultItem & { payload: IdentityItemPayload };
}

const FIELDS: ReadonlyArray<{ key: keyof IdentityData; label: string }> = [
  { key: 'firstName', label: 'First name' },
  { key: 'middleName', label: 'Middle name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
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
  { key: 'birthDate', label: 'Birth date' }
];

export function IdentityDetail({ item }: Props) {
  const data = item.payload.identity;
  const present = FIELDS.filter((f) => Boolean(data[f.key]));

  if (present.length === 0) {
    return <p className="text-sm text-muted">No fields set.</p>;
  }

  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <div className="space-y-2">
        {present.map(({ key, label }) => {
          const value = data[key];
          return (
            <div key={key} className="flex items-center gap-2 text-sm">
              <span className="w-1/3 shrink-0 text-xs text-muted">{label}</span>
              <span className="min-w-0 flex-1 truncate text-ink">{value}</span>
              <CopyButton value={value} label={label} />
            </div>
          );
        })}
      </div>
    </section>
  );
}