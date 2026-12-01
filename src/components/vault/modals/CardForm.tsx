import { useEffect, useState } from 'react';

import { Input } from '@/components/ui/Input';
import type { CardBrand, CardItemPayload } from '@/types/vault';

type FullPayload = CardItemPayload;

interface Props {
  initial: CardItemPayload | null;
  onChange: (payload: FullPayload, valid: boolean) => void;
}

const BRANDS: ReadonlyArray<CardBrand> = [
  'visa', 'mastercard', 'amex', 'discover', 'diners', 'jcb', 'maestro', 'unionpay', 'other'
];

export function CardForm({ initial, onChange }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [holder, setHolder] = useState(initial?.card.cardholderName ?? '');
  const [brand, setBrand] = useState<CardBrand>(initial?.card.brand ?? 'visa');
  const [number, setNumber] = useState(initial?.card.number ?? '');
  const [expMonth, setExpMonth] = useState(initial?.card.expMonth ?? '');
  const [expYear, setExpYear] = useState(initial?.card.expYear ?? '');
  const [code, setCode] = useState(initial?.card.code ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');

  useEffect(() => {
    const payload: FullPayload = {
      type: 'card',
      name,
      notes,
      reprompt: initial?.reprompt ?? 0,
      customFields: initial?.customFields ?? [],
      card: { cardholderName: holder, brand, number, expMonth, expYear, code }
    };
    onChange(payload, name.trim().length > 0);
  }, [name, holder, brand, number, expMonth, expYear, code, notes, initial, onChange]);

  return (
    <div className="space-y-3">
      <Input
        label="Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Personal Visa"
        required
      />
      <Input
        label="Cardholder name"
        value={holder}
        onChange={(e) => setHolder(e.target.value)}
      />
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <Input
            label="Card number"
            inputMode="numeric"
            value={number}
            onChange={(e) => setNumber(e.target.value.replace(/\D/g, '').slice(0, 19))}
            placeholder="•••• •••• •••• ••••"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted">Brand</label>
          <select
            value={brand}
            onChange={(e) => setBrand(e.target.value as CardBrand)}
            className="h-11 w-full rounded-lg border border-line bg-elevated px-2 text-sm capitalize text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
          >
            {BRANDS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Input
          label="Month"
          inputMode="numeric"
          value={expMonth}
          onChange={(e) => setExpMonth(e.target.value.replace(/\D/g, '').slice(0, 2))}
          placeholder="MM"
        />
        <Input
          label="Year"
          inputMode="numeric"
          value={expYear}
          onChange={(e) => setExpYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="YYYY"
        />
        <Input
          label="CVV"
          type="password"
          inputMode="numeric"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="123"
        />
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