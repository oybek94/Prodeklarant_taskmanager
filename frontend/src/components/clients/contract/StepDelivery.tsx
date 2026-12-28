import { Icon } from '@iconify/react';
import { CARD, DANGER, MUTED, SECONDARY } from '../../common/ui';
import { FieldFrame, TextField } from './ContractFields';
import { useContractForm } from './contractContext';

export default function StepDelivery() {
  const { form, change } = useContractForm();
  const count = Math.max(form.deliveryTerms.length, form.customsAddress.length, 1);
  /** Ikkala ro'yxat doim teng uzunlikda: juftlik o'rni siljib ketmaydi */
  const updatePairs = (update: (pairs: [string, string][]) => [string, string][]) => change((prev) => {
    const length = Math.max(prev.deliveryTerms.length, prev.customsAddress.length, 1);
    const pairs = update(Array.from({ length }, (_, i) => [prev.deliveryTerms[i] ?? '', prev.customsAddress[i] ?? '']));
    const kept = pairs.length > 0 ? pairs : [['', '']];
    return { ...prev, deliveryTerms: kept.map(([term]) => term), customsAddress: kept.map(([, address]) => address) };
  });
  const setCell = (index: number, column: 0 | 1, value: string) =>
    updatePairs((pairs) => pairs.map((pair, i) => (i !== index ? pair : column === 0 ? [value, pair[1]] : [pair[0], value])));

  return (
    <div className="flex flex-col gap-4">
      <section className={`${CARD} flex flex-col gap-4`}>
        <div>
          <h4 className="m-0 text-[15px] font-bold">Yetkazish sharti va rastamojka</h4>
          <p className={`m-0 mt-1 text-[13px] ${MUTED}`}>Har qatorda shart va shu shartga tegishli rastamojka manzili. Shartnoma PDF'ida birga chiqadi.</p>
        </div>
        {Array.from({ length: count }, (_, index) => {
          // Keng ekranda yorliq faqat birinchi qator ustida turadi, telefonda har maydon ustida
          const labelClassName = index > 0 ? 'sm:sr-only' : '';
          return (
            <div key={index} className="grid items-end gap-2.5 max-sm:border-b max-sm:border-[#E3E6EB] max-sm:pb-4 sm:grid-cols-[1fr_1.5fr_44px] dark:max-sm:border-gray-700">
              <FieldFrame name={`term-${index}`} label={index > 0 ? `${index + 1}-yetkazish sharti` : 'Yetkazish sharti («Условия поставки»)'} hint={index === 0 ? 'deliveryTerms' : undefined} labelClassName={labelClassName}>
                {(props) => <input {...props} autoComplete="off" placeholder="DAP - г. Москва" value={form.deliveryTerms[index] ?? ''} onChange={(e) => setCell(index, 0, e.target.value)} />}
              </FieldFrame>
              <FieldFrame name={`customs-${index}`} label={index > 0 ? `${index + 1}-rastamojka manzili` : 'Rastamojka manzili'} hint={index === 0 ? 'customsAddress' : undefined} labelClassName={labelClassName}>
                {(props) => <input {...props} autoComplete="off" value={form.customsAddress[index] ?? ''} onChange={(e) => setCell(index, 1, e.target.value)} />}
              </FieldFrame>
              <button type="button" onClick={() => updatePairs((pairs) => pairs.filter((_, i) => i !== index))} aria-label={`${index + 1}-qatorni o'chirish`} title="Qatorni o'chirish" className={`inline-flex h-11 w-11 items-center justify-center justify-self-end rounded-xl transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700 ${DANGER}`}>
                <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
        <button type="button" onClick={() => updatePairs((pairs) => [...pairs, ['', '']])} className={`${SECONDARY} self-start`}>
          <Icon icon="solar:add-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />
          Shart qo'shish
        </button>
      </section>
      <section className={CARD}>
        <TextField name="destinationPlaces" label="Yuk tushirish joylari («Место назначения»)" hint="destinationPlaces" rows={3} placeholder={'г. Москва, склад Садовод\nг. Казань'} />
        <p className={`mb-0 mt-1.5 text-[13px] ${MUTED}`}>Har qatorga bittadan. Mijozning Telegram botida tanlash tugmalari bo'lib chiqadi.</p>
      </section>
    </div>
  );
}
