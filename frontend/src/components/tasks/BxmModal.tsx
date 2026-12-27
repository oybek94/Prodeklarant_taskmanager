import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { formatMoney } from './taskHelpers';

interface BXMModalProps {
  show: boolean;
  bxmMultiplier: string;
  setBxmMultiplier: (val: string) => void;
  afterHoursDeclaration: boolean;
  setAfterHoursDeclaration: (val: boolean) => void;
  /** Joriy BXM (so'm). null — yuklanmadi: summa ko'rsatilmaydi, to'lovni server joriy BXM bilan o'zi hisoblaydi */
  bxmUzs: number | null;
  onConfirm: () => void;
  onClose: () => void;
}

const MULTIPLIERS = [1, 1.5, 2.5, 4];

const BXMModal: React.FC<BXMModalProps> = ({
  show,
  bxmMultiplier, setBxmMultiplier,
  afterHoursDeclaration, setAfterHoursDeclaration,
  bxmUzs,
  onConfirm, onClose,
}) => {
  return (
    <AnimatePresence>
      {show && (
        <Modal
          title="Deklaratsiya to'lovi"
          size="sm"
          compact
          className="z-[120]"
          onClose={onClose}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={onClose}>Bekor qilish</Button>
              <Button type="button" onClick={onConfirm}>Tasdiqlash</Button>
            </>
          }
        >
          <label htmlFor="bxm-multiplier" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Bojxona to&apos;lovi miqdori</label>
          <select
            id="bxm-multiplier"
            value={bxmMultiplier}
            onChange={(e) => setBxmMultiplier(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none transition-colors focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
          >
            {MULTIPLIERS.map((multiplier) => (
              <option key={multiplier} value={multiplier}>
                BXM {multiplier} barobari{bxmUzs !== null && ` (${formatMoney(bxmUzs * multiplier, 'UZS')})`}
              </option>
            ))}
          </select>
          {bxmUzs === null && (
            <p role="status" className="mt-2 mb-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Joriy BXM miqdori yuklanmadi, shuning uchun summalar ko&apos;rsatilmayapti. Tasdiqlasangiz, to&apos;lov serverdagi joriy BXM bo&apos;yicha hisoblanadi.
            </p>
          )}

          <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
            <input
              type="checkbox"
              checked={afterHoursDeclaration}
              onChange={(e) => setAfterHoursDeclaration(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-indigo-500"
            />
            Ish vaqtidan tashqari rasmiylashtiruv
          </label>
        </Modal>
      )}
    </AnimatePresence>
  );
};

export default BXMModal;
