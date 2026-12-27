import React from 'react';

interface InvoiceBottomActionsProps {
  additionalInfoError: string | null;
  canEditEffective: boolean;
  invoysStageReady: boolean;
  markingReady: boolean;
  taskId: string | number | undefined;
  saving: boolean;
  handleMarkInvoysReady: () => void;
  navigate: (delta: number) => void;
}

export const InvoiceBottomActions: React.FC<InvoiceBottomActionsProps> = React.memo(({
  additionalInfoError,
  canEditEffective,
  invoysStageReady,
  markingReady,
  taskId,
  saving,
  handleMarkInvoysReady,
  navigate,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 mt-6 md:mt-8 pt-4 md:pt-6 border-t pdf-hide-border max-sm:[&>button]:flex-1">
      {additionalInfoError && (
        <div className="w-full text-sm text-red-600 text-right">
          {additionalInfoError}
        </div>
      )}
      {canEditEffective && !invoysStageReady && (
        <button
          type="button"
          onClick={handleMarkInvoysReady}
          disabled={markingReady || !taskId}
          className="px-6 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50"
          title="Invoys jarayonini tayyor qilish"
        >
          {markingReady ? 'Jarayon...' : 'Tayyor'}
        </button>
      )}
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="px-6 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors"
      >
        Bekor qilish
      </button>
      {canEditEffective && (
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
        >
          {saving ? 'Saqlanmoqda...' : 'Saqlash (Ctrl+S)'}
        </button>
      )}
    </div>
  );
});
