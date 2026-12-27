import { motion } from 'framer-motion';
import { ModalOverlay } from '../common/ModalOverlay';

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
  const handleAdd = () => {
    if (newFieldLabel.trim()) {
      onAdd(newFieldLabel.trim());
    }
  };

  return (
    <ModalOverlay
      onClose={() => { onClose(); setNewFieldLabel(''); }}
      label="Yangi maydon qo'shish"
      compact closeOnBackdrop={false}
    >
      <motion.div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-800">Yangi maydon qo&apos;shish</h2>
          <button aria-label="Yopish"
            onClick={() => {
              onClose();
              setNewFieldLabel('');
            }}
            className="text-gray-500 hover:text-gray-700 text-2xl"
          >
            ×
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="add-field-modal-1" className="block text-sm font-medium text-gray-700 mb-1">
              Maydon nomi:
            </label>
            <input id="add-field-modal-1"
              type="text"
              value={newFieldLabel}
              onChange={(e) => setNewFieldLabel(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              placeholder="Masalan: Номер контейнера"
              onKeyPress={(e) => {
                if (e.key === 'Enter' && newFieldLabel.trim()) {
                  handleAdd();
                }
              }}
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6 pt-4 border-t">
          <button
            type="button"
            onClick={() => {
              onClose();
              setNewFieldLabel('');
            }}
            className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors"
          >
            Bekor qilish
          </button>
          <button
            type="button"
            onClick={handleAdd}
            disabled={!newFieldLabel.trim()}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Qo&apos;shish
          </button>
        </div>
      </motion.div>
    </ModalOverlay>
  );
}
