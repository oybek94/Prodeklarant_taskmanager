import type { FormEvent } from 'react';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface AddFieldModalProps {
  onClose: () => void;
  onAdd: (label: string) => void;
  newFieldLabel: string;
  setNewFieldLabel: (v: string) => void;
}

/**
 * Yangi custom maydon qo'shish modali (customFields yoki specCustomFields uchun).
 */
export function AddFieldModal({ onClose, onAdd, newFieldLabel, setNewFieldLabel }: AddFieldModalProps) {
  const close = () => {
    onClose();
    setNewFieldLabel('');
  };
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (newFieldLabel.trim()) onAdd(newFieldLabel.trim());
  };

  return (
    <Modal
      title="Yangi maydon qo'shish"
      size="sm"
      compact
      closeOnBackdrop={false}
      onClose={close}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={close}>Bekor qilish</Button>
          <Button type="submit" form="add-field-form" disabled={!newFieldLabel.trim()}>Qo&apos;shish</Button>
        </>
      }
    >
      <form id="add-field-form" onSubmit={handleSubmit}>
        <label htmlFor="add-field-modal-1" className="mb-1 block text-sm font-medium text-gray-700">
          Maydon nomi:
        </label>
        <input id="add-field-modal-1"
          type="text"
          autoFocus
          value={newFieldLabel}
          onChange={(e) => setNewFieldLabel(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          placeholder="Masalan: Номер контейнера"
        />
      </form>
    </Modal>
  );
}
