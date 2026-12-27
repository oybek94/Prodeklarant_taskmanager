import toast from 'react-hot-toast';

const TOAST_ID = 'invoice-row-removed';

/** O'chirilgan qator haqida xabar: 8 soniya ichida qaytarib olish mumkin */
export const showRowRemovedToast = (message: string, onUndo: () => void): void => {
  toast(
    <span className="flex items-center gap-3">
      <span>{message}</span>
      <button
        type="button"
        onClick={() => { toast.dismiss(TOAST_ID); onUndo(); }}
        className="min-h-8 shrink-0 rounded-md px-2 font-semibold text-indigo-600 hover:bg-indigo-50"
      >
        Qaytarish
      </button>
    </span>,
    { id: TOAST_ID, duration: 8000 },
  );
};

/** Invoys yopilganda yoki almashganda: qator boshqa hujjatga qaytib qolmasin */
export const dismissRowRemovedToast = (): void => { toast.dismiss(TOAST_ID); };
