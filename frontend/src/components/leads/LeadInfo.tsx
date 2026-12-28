import { formatDateTime } from './leadCall';
import type { LeadFull } from './leadStages';
import { CARD, MUTED, SECONDARY } from '../common/ui';

const volumeText = (volume: string | null): string | null =>
  volume && (Number.isNaN(Number(volume)) ? volume : Math.round(Number(volume)).toLocaleString('ru-RU'));

export default function LeadInfo({ lead, onEdit }: { lead: LeadFull; onEdit: () => void }) {
  const rows: [string, string | null][] = [
    ["Mas'ul shaxs", lead.contactPerson],
    ['Telefon', lead.phone],
    ['Viloyat', lead.region],
    ['Tuman', lead.district],
    ['STIR', lead.inn],
    ['Taxminiy fura soni', volumeText(lead.estimatedExportVolume)],
    ['Mahsulot turi', lead.productType],
    ['Eksport davlatlari', lead.exportedCountries],
    ['Hamkorlari', lead.partners],
  ];
  const missing = rows.filter(([, value]) => !value).map(([label]) => label);
  const filled = [
    ...rows.filter(([, value]) => value),
    ['Sotuvchi', lead.assignedTo?.name ?? 'Biriktirilmagan'],
    ['Chegirma', lead.hasDiscount ? 'Berilgan' : 'Berilmagan'],
    ["Qo'shilgan", formatDateTime(lead.createdAt)],
  ];
  return (
    <section aria-labelledby="lead-info" className={CARD}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="lead-info" className="m-0 text-[17px] font-bold">Ma'lumotlar</h2>
        <button type="button" onClick={onEdit} className={SECONDARY}>Tahrirlash</button>
      </div>
      <dl className="m-0 mt-2 divide-y divide-[#E3E6EB] dark:divide-gray-700">
        {filled.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
            <dt className={`shrink-0 ${MUTED}`}>{label}</dt>
            <dd className="m-0 min-w-0 text-right font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {missing.length > 0 && <p className={`mb-0 mt-2 text-[13px] leading-normal ${MUTED}`}>Kiritilmagan: {missing.join(', ')}</p>}
    </section>
  );
}
