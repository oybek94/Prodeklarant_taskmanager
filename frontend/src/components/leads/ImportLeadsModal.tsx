import { useRef, useState, type ChangeEvent } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { Modal } from '../common/Modal';
import { MUTED, PRIMARY, SECONDARY } from '../common/ui';

/** Server ustunlarni nomi bo'yicha emas, tartibi bo'yicha o'qiydi (backend routes/leads.ts, POST /import) */
const COLUMNS = ['Firma nomi', 'Viloyat', 'Tuman', 'STIR', 'Telefon', "Mas'ul shaxs", 'Taxminiy fura soni', 'Mahsulot turi', 'Eksport davlatlari', 'Hamkorlari'];

const downloadSample = () => {
  // BOM va nuqta-vergul: Excel (RU/UZ) faylni to'g'ri ustunlarga ajratib ochadi
  const url = URL.createObjectURL(new Blob([`\uFEFF${COLUMNS.join(';')}\r\n`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'lidlar-namuna.csv';
  link.click();
  URL.revokeObjectURL(url);
};

export default function ImportLeadsModal({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const { data } = await apiClient.post('/leads/import', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      const skipped = data.skipped ? `. ${data.skipped} ta qator o'tkazib yuborildi: firma nomi yozilmagan` : '';
      toast.success(`${data.imported} ta lid qo'shildi${skipped}`);
      onImported();
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Lidlar import qilinmadi'));
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      title="Excel'dan import"
      icon="solar:upload-bold-duotone"
      onClose={onClose}
      dismissible={!importing}
      footer={(
        <>
          <button type="button" onClick={downloadSample} className={SECONDARY}>Namuna fayl</button>
          <button type="button" onClick={() => inputRef.current?.click()} disabled={importing} className={PRIMARY}>
            {importing && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {importing ? 'Yuklanmoqda' : 'Fayl tanlash'}
          </button>
        </>
      )}
    >
      <input ref={inputRef} type="file" aria-label="Import fayli" accept=".xlsx,.csv" className="hidden" onChange={handleFile} />
      <p className="m-0 text-sm">Ustunlar aynan shu tartibda tursin. Birinchi qator sarlavha hisoblanadi, lidlar ikkinchi qatordan o'qiladi.</p>
      <ol className="my-4 grid list-none gap-x-6 gap-y-2 p-0 text-sm sm:grid-flow-col sm:grid-rows-5">
        {COLUMNS.map((column, i) => (
          <li key={column} className="flex items-center gap-2.5">
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F4F6F9] text-xs font-semibold dark:bg-gray-700 ${MUTED}`}>{String.fromCharCode(65 + i)}</span>
            {column}{i === 0 && <span className={MUTED}>(majburiy)</span>}
          </li>
        ))}
      </ol>
      <p className={`m-0 text-[13px] ${MUTED}`}>.xlsx yoki .csv, 10 MB gacha.</p>
    </Modal>
  );
}
