import React from 'react';

interface InvoiceBottomActionsProps {
  additionalInfoError: string | null;
  canEditEffective: boolean;
  saving: boolean;
  /** Saqlanmagan o'zgarish bor: panel ekran pastida ko'rinib turadi */
  dirty: boolean;
  onBack: () => void;
}

export const InvoiceBottomActions: React.FC<InvoiceBottomActionsProps> = React.memo(({
  additionalInfoError,
  canEditEffective,
  saving,
  dirty,
  onBack,
}) => {
  return (
    <div className={`-mx-3 -mb-4 mt-6 flex flex-wrap items-center justify-end gap-3 rounded-b-lg border-t border-gray-300 bg-white px-3 py-4 pdf-hide-border sm:-mx-4 sm:px-4 md:-mx-14 md:mt-8 md:px-14 max-sm:[&>button]:flex-1 ${dirty ? 'sticky bottom-0 z-10 shadow-[0_-6px_16px_-8px_rgba(0,0,0,0.25)]' : ''}`}>
      {additionalInfoError && (
        <div className="w-full text-sm text-red-600 text-right">
          {additionalInfoError}
        </div>
      )}
      <span role="status" className="mr-auto flex items-center gap-1.5 text-sm text-gray-600 max-sm:sr-only">
        {dirty && (
          <>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
            Saqlanmagan o&apos;zgarishlar
          </>
        )}
      </span>
      <button
        type="button"
        onClick={onBack}
        className="px-6 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors"
      >
        {canEditEffective ? 'Bekor qilish' : 'Orqaga'}
      </button>
      {canEditEffective && (
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
        >
          {saving ? 'Saqlanmoqda...' : <>Saqlash<span className="max-sm:hidden"> (Ctrl+S)</span></>}
        </button>
      )}
    </div>
  );
});
