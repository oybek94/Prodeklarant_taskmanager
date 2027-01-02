import toast from 'react-hot-toast';

const ROW_TOAST = 'invoice-row-removed';
const COLUMN_TOAST = 'invoice-column-removed';

/** O'chirilgan qator yoki ustun haqida xabar: 8 soniya ichida qaytarib olish mumkin */
const showRemovedToast = (id: string, message: string, onUndo: () => void): void => {
  toast(
    <span className="flex items-center gap-3">
      <span>{message}</span>
      <button
        type="button"
        onClick={() => { toast.dismiss(id); onUndo(); }}
        className="min-h-8 shrink-0 rounded-md px-2 font-semibold text-indigo-600 hover:bg-indigo-50"
      >
        Qaytarish
      </button>
    </span>,
    { id, duration: 8000 },
  );
};

export const showRowRemovedToast = (message: string, onUndo: () => void): void => showRemovedToast(ROW_TOAST, message, onUndo);
export const showColumnRemovedToast = (message: string, onUndo: () => void): void => showRemovedToast(COLUMN_TOAST, message, onUndo);

/** Netto har qatorda alohida o'chadi: ikkinchi qator xabari birinchisining «Qaytarish»ini yopib qo'ymasin */
const netToasts = new Set<string>();
const netToastId = (row: number) => `invoice-net-cleared-${row}`;
export const showNetClearedToast = (row: number, message: string, onUndo: () => void): void => {
  netToasts.add(netToastId(row));
  showRemovedToast(netToastId(row), message, onUndo);
};
export const dismissNetClearedToast = (row: number): void => { if (netToasts.delete(netToastId(row))) toast.dismiss(netToastId(row)); };
/** Qatorlar surilganda raqami boshqa qatorga to'g'ri kelib qoladi */
export const dismissNetClearedToasts = (): void => { netToasts.forEach((id) => toast.dismiss(id)); netToasts.clear(); };

/** Invoys yopilganda yoki almashganda: qator, ustun yoki netto boshqa hujjatga qaytib qolmasin */
export const dismissRemovedToasts = (): void => { toast.dismiss(ROW_TOAST); toast.dismiss(COLUMN_TOAST); dismissNetClearedToasts(); };
