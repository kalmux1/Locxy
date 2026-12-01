import { CreditCard } from 'lucide-react';
import { useState } from 'react';

import { CopyButton } from '../CopyButton';
import type { CardItemPayload, DecryptedVaultItem } from '@/types/vault';

interface Props {
  item: DecryptedVaultItem & { payload: CardItemPayload };
}

function formatNumber(n: string): string {
  const digits = n.replace(/\D/g, '');
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

export function CardDetail({ item }: Props) {
  const { card } = item.payload;
  const [revealNumber, setRevealNumber] = useState(false);
  const [revealCvv, setRevealCvv] = useState(false);
  const maskedNumber = `•••• •••• •••• ${card.number.slice(-4) || '••••'}`;

  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-wider text-muted">
        <CreditCard className="h-4 w-4" aria-hidden />
        <span className="capitalize">{card.brand}</span>
        {card.cardholderName && <span>· {card.cardholderName}</span>}
      </div>

      <div className="space-y-3">
        <div>
          <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">Card number</div>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 font-mono text-base text-ink">
              {revealNumber ? formatNumber(card.number) : maskedNumber}
            </span>
            <button
              type="button"
              onClick={() => setRevealNumber((v) => !v)}
              className="text-xs text-brand hover:underline"
            >
              {revealNumber ? 'Hide' : 'Show'}
            </button>
            {card.number && <CopyButton value={card.number} label="Card number" />}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">Expires</div>
            <span className="text-sm text-ink">
              {card.expMonth || '--'}/{card.expYear || '----'}
            </span>
          </div>
          <div>
            <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">CVV</div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm text-ink">{revealCvv ? card.code : '•••'}</span>
              <button
                type="button"
                onClick={() => setRevealCvv((v) => !v)}
                className="text-xs text-brand hover:underline"
              >
                {revealCvv ? 'Hide' : 'Show'}
              </button>
              {card.code && <CopyButton value={card.code} label="CVV" />}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}