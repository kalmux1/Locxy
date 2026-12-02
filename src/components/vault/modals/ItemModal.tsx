import { Lock, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { useModalStore } from '@/store/useModalStore';
import { useVaultStore } from '@/store/useVaultStore';
import { createItem, updateItem, type VaultItemPayloadInput } from '@/services/vaultService';
import { toast } from '@/store/useToastStore';
import { ItemIcon } from '../ItemIcon';
import { LoginForm } from './LoginForm';
import { CardForm } from './CardForm';
import { IdentityForm } from './IdentityForm';
import { NoteForm } from './NoteForm';
import { SshKeyForm } from './SshKeyForm';
import type {
  CustomField,
  CustomFieldType,
  ItemType,
  VaultItemPayload
} from '@/types/vault';
import { ITEM_TYPE_LABELS } from '@/types/vault';

export function ItemModal() {
  const { itemModal, closeItemModal } = useModalStore();
  const items = useVaultStore((s) => s.items);
  const folders = useVaultStore((s) => s.folders);
  const userId = useVaultStore((s) => s.user?.uid);
  const vaultKey = useVaultStore((s) => s.vaultKey);
  const setSelectedId = useVaultStore((s) => s.setSelectedItemId);

  const existing = itemModal.itemId ? items.find((i) => i.id === itemModal.itemId) ?? null : null;
  const existingPayload = existing?.payload ?? null;

  const [type, setType] = useState<ItemType>(itemModal.type);
  const [folderId, setFolderId] = useState<string | null>(existing?.folderId ?? null);
  const [favorite, setFavorite] = useState(existing?.favorite ?? false);
  const [reprompt, setReprompt] = useState<0 | 1>(existingPayload?.reprompt ?? 0);
  const [customFields, setCustomFields] = useState<CustomField[]>(
    existingPayload?.customFields ?? []
  );
  const [formPayload, setFormPayload] = useState<VaultItemPayload | null>(null);
  const [valid, setValid] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!itemModal.open) return;
    setType(itemModal.type);
    setFolderId(existing?.folderId ?? null);
    setFavorite(existing?.favorite ?? false);
    setReprompt(existingPayload?.reprompt ?? 0);
    setCustomFields(existingPayload?.customFields ?? []);
    setFormPayload(null);
    setValid(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemModal.open, itemModal.type, itemModal.itemId]);

  const handleChange = useCallback((payload: VaultItemPayload, ok: boolean) => {
    setFormPayload(payload);
    setValid(ok);
  }, []);

  const addCustomField = () => {
    setCustomFields((prev) => [...prev, { name: '', value: '', type: 'text' }]);
  };

  const updateCustomField = (idx: number, patch: Partial<CustomField>) => {
    setCustomFields((prev) =>
      prev.map((cf, i) => (i === idx ? { ...cf, ...patch } : cf))
    );
  };

  const removeCustomField = (idx: number) => {
    setCustomFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const isCreate = itemModal.mode === 'create';

  const handleSubmit = async () => {
    if (!userId || !vaultKey || !formPayload) return;
    setSubmitting(true);
    try {
      const cleanedFields = customFields
        .map((cf) => ({ ...cf, name: cf.name.trim() }))
        .filter((cf) => cf.name.length > 0);

      const mergedPayload: VaultItemPayload = {
        ...formPayload,
        reprompt,
        customFields: cleanedFields
      };

      if (isCreate) {
        const created = await createItem({
          userId,
          vaultKey,
          payload: mergedPayload as VaultItemPayloadInput,
          folderId,
          favorite
        });
        setSelectedId(created.id);
        toast.success('Item created');
      } else if (existing) {
        await updateItem({
          userId,
          vaultKey,
          itemId: existing.id,
          payload: mergedPayload,
          folderId,
          favorite
        });
        toast.success('Item updated');
      }
      closeItemModal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save item');
    } finally {
      setSubmitting(false);
    }
  };

  const footer = (
    <>
      <Button variant="ghost" onClick={closeItemModal} disabled={submitting}>
        Cancel
      </Button>
      <Button
        variant="primary"
        onClick={handleSubmit}
        loading={submitting}
        disabled={!valid || !formPayload}
      >
        {isCreate ? 'Create' : 'Save changes'}
      </Button>
    </>
  );

  return (
    <Modal
      open={itemModal.open}
      onClose={closeItemModal}
      title={isCreate ? 'New item' : 'Edit item'}
      footer={footer}
      size="lg"
    >
      <div className="space-y-5">
        {isCreate && (
          <div>
            <span className="mb-2 block text-xs font-medium text-muted">Type</span>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {(Object.keys(ITEM_TYPE_LABELS) as ItemType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setType(t);
                    setFormPayload(null);
                    setValid(false);
                  }}
                  className={cn(
                    'flex flex-col items-center gap-1 rounded-lg border p-2 text-[10px] font-medium',
                    type === t
                      ? 'border-brand bg-brand/10 text-brand'
                      : 'border-line text-muted hover:bg-elevated hover:text-ink'
                  )}
                >
                  <ItemIcon type={t} size="sm" />
                  <span className="truncate">{ITEM_TYPE_LABELS[t]}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {type === 'login' && (
          <LoginForm
            initial={existingPayload?.type === 'login' ? existingPayload : null}
            onChange={handleChange}
          />
        )}
        {type === 'card' && (
          <CardForm
            initial={existingPayload?.type === 'card' ? existingPayload : null}
            onChange={handleChange}
          />
        )}
        {type === 'identity' && (
          <IdentityForm
            initial={existingPayload?.type === 'identity' ? existingPayload : null}
            onChange={handleChange}
          />
        )}
        {type === 'note' && (
          <NoteForm
            initial={existingPayload?.type === 'note' ? existingPayload : null}
            onChange={handleChange}
          />
        )}
        {type === 'sshKey' && (
          <SshKeyForm
            initial={existingPayload?.type === 'sshKey' ? existingPayload : null}
            onChange={handleChange}
          />
        )}

        {/* Custom Fields */}
        <div className="rounded-xl border border-line bg-elevated/40 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Custom fields</span>
            <button
              type="button"
              onClick={addCustomField}
              className="inline-flex items-center gap-0.5 text-xs text-brand hover:underline"
            >
              <Plus className="h-3 w-3" /> Add field
            </button>
          </div>

          {customFields.length === 0 ? (
            <p className="text-[11px] text-muted/80">
              Optional — add extra text, hidden secret, or boolean fields.
            </p>
          ) : (
            <div className="space-y-2">
              {customFields.map((cf, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                  <input
                    type="text"
                    value={cf.name}
                    onChange={(e) => updateCustomField(idx, { name: e.target.value })}
                    placeholder="Field name"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-brand focus:outline-none"
                  />
                  <select
                    value={cf.type}
                    onChange={(e) => {
                      const nextType = e.target.value as CustomFieldType;
                      updateCustomField(idx, {
                        type: nextType,
                        value: nextType === 'boolean' ? 'false' : cf.value
                      });
                    }}
                    aria-label="Custom field type"
                    className="h-9 rounded-lg border border-line bg-elevated px-2 text-xs text-ink focus:border-brand focus:outline-none"
                  >
                    <option value="text">Text</option>
                    <option value="hidden">Hidden</option>
                    <option value="boolean">Boolean</option>
                  </select>
                  {cf.type === 'boolean' ? (
                    <select
                      value={cf.value === 'true' ? 'true' : 'false'}
                      onChange={(e) => updateCustomField(idx, { value: e.target.value })}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-brand focus:outline-none"
                    >
                      <option value="false">No</option>
                      <option value="true">Yes</option>
                    </select>
                  ) : (
                    <input
                      type={cf.type === 'hidden' ? 'password' : 'text'}
                      value={cf.value}
                      onChange={(e) => updateCustomField(idx, { value: e.target.value })}
                      placeholder="Value"
                      className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-elevated px-2.5 font-mono text-xs text-ink focus:border-brand focus:outline-none"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => removeCustomField(idx)}
                    aria-label="Remove custom field"
                    className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Folder</label>
            <select
              value={folderId ?? ''}
              onChange={(e) => setFolderId(e.target.value || null)}
              className="h-10 w-full rounded-lg border border-line bg-elevated px-2 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
            >
              <option value="">No folder</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Favorite</label>
            <button
              type="button"
              onClick={() => setFavorite((v) => !v)}
              className={cn(
                'h-10 w-full rounded-lg border text-sm font-medium',
                favorite
                  ? 'border-amber-400 bg-amber-500/10 text-amber-400'
                  : 'border-line bg-elevated text-muted hover:text-ink'
              )}
            >
              {favorite ? '★ Favorite' : '☆ Not favorite'}
            </button>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Security</label>
            <button
              type="button"
              onClick={() => setReprompt((v) => (v === 1 ? 0 : 1))}
              className={cn(
                'inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border text-xs font-medium',
                reprompt === 1
                  ? 'border-brand bg-brand/15 text-brand'
                  : 'border-line bg-elevated text-muted hover:text-ink'
              )}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden />
              {reprompt === 1 ? 'Re-prompt: On' : 'Re-prompt: Off'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}