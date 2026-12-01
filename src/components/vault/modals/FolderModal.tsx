import { useEffect, useState } from 'react';
import { confirmAction } from '@/store/useConfirmStore';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useModalStore } from '@/store/useModalStore';
import { useVaultStore } from '@/store/useVaultStore';
import { createFolder, deleteFolder, updateFolder } from '@/services/vaultService';
import { toast } from '@/store/useToastStore';

export function FolderModal() {
  const { folderModal, closeFolderModal } = useModalStore();
  const folders = useVaultStore((s) => s.folders);
  const filter = useVaultStore((s) => s.filter);
  const setFilter = useVaultStore((s) => s.setFilter);
  const userId = useVaultStore((s) => s.user?.uid);
  const vaultKey = useVaultStore((s) => s.vaultKey);

  const existing = folderModal.folderId
    ? folders.find((f) => f.id === folderModal.folderId) ?? null
    : null;

  const [name, setName] = useState(existing?.name ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setName(existing?.name ?? '');
  }, [folderModal.open, existing?.name]);

  const handleSave = async () => {
    if (!userId || !vaultKey) return;
    setSubmitting(true);
    try {
      if (existing) {
        await updateFolder(userId, vaultKey, existing.id, name);
        toast.success('Folder renamed');
      } else {
        const f = await createFolder(userId, vaultKey, name);
        setFilter(`folder:${f.id}`);
        toast.success('Folder created');
      }
      closeFolderModal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save folder');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!userId || !existing) return;
    const confirmed = await confirmAction({
      title: `Delete folder "${existing.name}"?`,
      message: 'All items inside this folder will be un-filed and moved to All Items. Nothing will be deleted.',
      confirmLabel: 'Delete folder',
      variant: 'danger'
    });
    if (!confirmed) return;

    setDeleting(true);
    try {
      await deleteFolder(userId, existing.id);
      if (filter === `folder:${existing.id}`) setFilter('all');
      toast.success('Folder deleted');
      closeFolderModal();
    } catch {
      toast.error('Could not delete folder', 'Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const footer = (
    <>
      {existing && (
        <Button
          variant="danger"
          onClick={handleDelete}
          loading={deleting}
          className="mr-auto"
        >
          Delete
        </Button>
      )}
      <Button variant="ghost" onClick={closeFolderModal} disabled={submitting || deleting}>
        Cancel
      </Button>
      <Button
        variant="primary"
        onClick={handleSave}
        loading={submitting}
        disabled={!name.trim()}
      >
        {existing ? 'Save' : 'Create'}
      </Button>
    </>
  );

  return (
    <Modal
      open={folderModal.open}
      onClose={closeFolderModal}
      title={existing ? 'Rename folder' : 'New folder'}
      footer={footer}
      size="sm"
    >
      <Input
        label="Folder name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === 'Enter') void handleSave();
        }}
      />
    </Modal>
  );
}