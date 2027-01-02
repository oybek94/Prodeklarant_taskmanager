import { useState } from 'react';
import { Modal, ModalCancelButton } from '../common/Modal';
import { LINK, PRIMARY } from '../common/ui';
import { ALL_REPORT_COLUMNS, INVOICE_REPORT_COLUMNS, type InvoiceReportColumnKey, type InvoiceReportColumns } from '../../hooks/useInvoiceReport';

const KEYS = Object.keys(INVOICE_REPORT_COLUMNS) as InvoiceReportColumnKey[];

interface Props {
  totalCount: number;
  loading: boolean;
  /** true — fayl yuklab olindi */
  onDownload: (columns: InvoiceReportColumns) => Promise<boolean>;
  onClose: () => void;
}

/** Excel hisobotga qaysi ustunlar kirishi (boshida hammasi) */
export function InvoiceReportModal({ totalCount, loading, onDownload, onClose }: Props) {
  const [columns, setColumns] = useState<InvoiceReportColumns>(ALL_REPORT_COLUMNS);
  const count = KEYS.filter((key) => columns[key]).length;
  const all = count === KEYS.length;
  const download = async () => { if (await onDownload(columns)) onClose(); };

  return (
    <Modal
      title="Hisobot ustunlari"
      subtitle={`Ro'yxatdagi ${totalCount} ta invoys Excel faylga yoziladi`}
      icon="solar:file-download-bold-duotone"
      onClose={onClose}
      footer={<>
        <ModalCancelButton />
        <button type="button" disabled={count === 0 || loading} onClick={() => { void download(); }} className={PRIMARY}>
          {loading ? 'Tayyorlanmoqda…' : `Yuklab olish (${count} ustun)`}
        </button>
      </>}
    >
      <div className="grid gap-x-4 sm:grid-cols-2">
        {KEYS.map((key) => (
          <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-[#151A22] dark:text-gray-100">
            <input type="checkbox" checked={columns[key]} onChange={() => setColumns((prev) => ({ ...prev, [key]: !prev[key] }))} className="h-4 w-4 shrink-0 accent-[#004E98]" />
            {INVOICE_REPORT_COLUMNS[key]}
          </label>
        ))}
      </div>
      <button type="button" onClick={() => setColumns(Object.fromEntries(KEYS.map((key) => [key, !all])) as InvoiceReportColumns)} className={`mt-2 h-11 text-sm font-semibold ${LINK}`}>
        {all ? 'Barchasini yechish' : 'Barchasini tanlash'}
      </button>
    </Modal>
  );
}
