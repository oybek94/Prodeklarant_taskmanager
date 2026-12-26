import { TYPE_META } from '../transactions/format';
import type { TransactionType } from '../transactions/types';

export interface MonthRow {
  date: string;
  type: TransactionType;
  party: string | null;
  category: string | null;
  amountUzs: number | null;
  original: number;
  currency: string | null;
  rate: number | null;
  comment: string | null;
}

/** Oyning hamma amallarini Excel fayl qilib yuklab beradi */
export async function exportMonth(month: string, rows: MonthRow[]): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(month);
  sheet.columns = [
    { header: 'Sana', width: 12 },
    { header: 'Turi', width: 10 },
    { header: 'Mijoz / xodim', width: 32 },
    { header: 'Toifa', width: 20 },
    { header: "Summa (so'm)", width: 18, style: { numFmt: '#,##0.00' } },
    { header: 'Asl summa', width: 16, style: { numFmt: '#,##0.00' } },
    { header: 'Valyuta', width: 10 },
    { header: 'Kurs', width: 12 },
    { header: 'Izoh', width: 40 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  for (const row of rows) {
    sheet.addRow([
      row.date.split('-').reverse().join('.'), TYPE_META[row.type].label, row.party ?? '', row.category ?? '',
      row.amountUzs, row.original, row.currency ?? '', row.rate, row.comment ?? '',
    ]);
  }
  const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `Hisobot_${month}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
