import { useState } from 'react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import type { BXMConfig, BranchCertifierFees, CertifierFees, StatePayment } from '../../types/settings';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { groupMoney, parseMoney } from '../clients/clientMoney';
import { MUTED, PRIMARY, SECONDARY } from '../common/ui';
import { dayKey } from '../transactions/format';
import { FormWindow } from '../common/FormWindow';
import { MoneyField, SinceFields } from './priceFields';
import { effectiveIso, moneyError, sinceText, somText, splitByDate, today, usdText } from './priceFormat';
import { PriceTimeline, type PriceRecord } from './PriceTimeline';
import { ResourceCard } from '../common/ResourceCard';
import { useForm } from '../common/useForm';
import { useResource } from '../common/useResource';

const removeRecord = async (url: string, title: string, message: string, done: string, failed: string, reload: () => void) => {
  if (!(await confirmAction({ title, message, confirmLabel: "O'chirish" }))) return;
  try {
    await apiClient.delete(url);
    toast.success(done);
  } catch (error) {
    toast.error(apiErrorMessage(error, failed));
  }
  reload();
};

export default function TariffsSection({ isAdmin }: { isAdmin: boolean }) {
  if (!isAdmin) return <CurrentBxm />;
  return (
    <>
      <BxmCard />
      <StatePaymentsCard />
      <CertifierFeesCard />
    </>
  );
}

const BXM_TITLE = 'BXM';
const BXM_HINT = "Bazaviy hisoblash miqdori: deklaratsiya to'lovi shundan hisoblanadi";

/** Xodimga faqat amaldagi qiymat ochiq */
function CurrentBxm() {
  const bxm = useResource<BXMConfig>('/bxm/current');
  return (
    <ResourceCard title={BXM_TITLE} hint={BXM_HINT} resource={bxm}>
      {({ amountUzs, amountUsd, effectiveFrom }) => (
        <>
          <p className="m-0 text-2xl font-bold tabular-nums">{somText(amountUzs)} <span className={`text-sm font-medium ${MUTED}`}>{usdText(amountUsd)}</span></p>
          <p className={`m-0 mt-0.5 text-[13px] ${MUTED}`}>Amalda, {sinceText(effectiveFrom)}</p>
        </>
      )}
    </ResourceCard>
  );
}

function BxmCard() {
  const bxm = useResource<BXMConfig[]>('/bxm');
  const [adding, setAdding] = useState(false);
  const { planned, past: [current, ...older] } = splitByDate(bxm.data ?? []);

  const remove = (record: PriceRecord) => removeRecord(
    `/bxm/${record.id}`,
    "BXM yozuvi o'chirilsinmi?",
    `${record.name}, ${record.since}.${record.state === 'current' && older[0] ? ` Joriy BXM ${somText(older[0].amountUzs)} bo'lib qaytadi.` : ''}`,
    "BXM yozuvi o'chirildi",
    "BXM yozuvi o'chirilmadi",
    bxm.reload,
  );

  return (
    <ResourceCard title={BXM_TITLE} hint={BXM_HINT} resource={bxm} action={<button type="button" onClick={() => setAdding(true)} aria-label="BXM: yangi qiymat" className={PRIMARY}>Yangi qiymat</button>}>
      {(list) => (
        <>
          <PriceTimeline
            onDelete={remove}
            records={list.map((item) => ({
              id: item.id,
              name: somText(item.amountUzs),
              value: <>{somText(item.amountUzs)} <span className="text-sm font-medium">{usdText(item.amountUsd)}</span></>,
              since: sinceText(item.effectiveFrom),
              note: item.note,
              state: planned.includes(item) ? 'planned' : item === current ? 'current' : 'past',
            }))}
          />
          {adding && <BxmWindow current={current} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); bxm.reload(); }} />}
        </>
      )}
    </ResourceCard>
  );
}

interface WindowProps { onClose: () => void; onSaved: () => void }

function BxmWindow({ current, onClose, onSaved }: WindowProps & { current?: BXMConfig }) {
  const state = useForm({ uzs: '', usd: '', date: today(), note: '' }, ({ uzs, usd, date }) => ({
    ...(!parseMoney(uzs) && { uzs: 'Summani yozing' }),
    ...(!parseMoney(usd) && { usd: 'Summani yozing' }),
    ...(!date && { date: 'Sanani tanlang' }),
  }));
  const { form, set, errors } = state;
  return (
    <FormWindow
      title="Yangi BXM"
      subtitle="Eski qiymat tarixda qoladi"
      icon="solar:tag-price-bold-duotone"
      state={state}
      submitLabel="Qo'shish"
      save={() => apiClient.post('/bxm', { amountUzs: parseMoney(form.uzs), amountUsd: parseMoney(form.usd), effectiveFrom: effectiveIso(form.date), note: form.note })}
      saved="Yangi BXM qo'shildi"
      failed="Yangi BXM qo'shilmadi"
      onClose={onClose}
      onSaved={onSaved}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyField autoFocus label="So'mda" value={form.uzs} error={errors.uzs} hint={current && `Hozir ${somText(current.amountUzs)}`} onChange={(uzs) => set({ uzs })} />
        <MoneyField label="Dollarda" value={form.usd} error={errors.usd} hint={current && `Hozir ${usdText(current.amountUsd)}`} onChange={(usd) => set({ usd })} />
      </div>
      <SinceFields date={form.date} note={form.note} error={errors.date} currentSince={current && dayKey(current.effectiveFrom)} onChange={set} />
    </FormWindow>
  );
}

const STATE_FEES = [
  { key: 'st1Payment', label: 'ST-1' },
  { key: 'fitoPayment', label: 'FITO' },
  { key: 'fumigationPayment', label: 'Fumigatsiya' },
  { key: 'internalCertPayment', label: 'Ichki sertifikat' },
] as const;

function StatePaymentsCard() {
  const payments = useResource<StatePayment[]>('/state-payments');
  const [adding, setAdding] = useState(false);
  const current = payments.data?.[0];

  const remove = (record: PriceRecord) => {
    const taskCount = payments.data?.find(({ id }) => id === record.id)?.taskCount ?? 0;
    return removeRecord(
      `/state-payments/${record.id}`,
      "Davlat to'lovi o'chirilsinmi?",
      `${record.since} amal qilgan qiymatlar butunlay o'chadi.${taskCount > 0 ? ` Shu davrda ochilgan ${taskCount} ta vazifaning foydasi oldingi qiymatlar bilan qayta hisoblanadi.` : ''}`,
      "Davlat to'lovi o'chirildi",
      "Davlat to'lovi o'chirilmadi",
      payments.reload,
    );
  };

  return (
    <ResourceCard
      title="Davlat to'lovlari"
      hint="Bitta vazifaga to'g'ri keladigan to'lovlar. Yangi qiymat faqat keyin ochilgan vazifalarga qo'llanadi"
      resource={payments}
      action={<button type="button" onClick={() => setAdding(true)} aria-label="Davlat to'lovlari: yangi qiymat" className={PRIMARY}>Yangi qiymat</button>}
    >
      {(list) => (
        <>
          {list.length === 0 && <p className={`m-0 text-sm ${MUTED}`}>Hali kiritilmagan: vazifalar foydasidan davlat to'lovi ayrilmayapti.</p>}
          <PriceTimeline
            onDelete={remove}
            records={list.map((item, index) => ({
              id: item.id,
              name: "Davlat to'lovi",
              value: index === 0 ? (
                <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 lg:grid-cols-4">
                  {STATE_FEES.map(({ key, label }) => (
                    <div key={key} className="min-w-0">
                      <dt className="text-[13px] font-medium leading-5">{label}</dt>
                      <dd className="m-0 text-base font-bold leading-6">{somText(item[key])}</dd>
                    </div>
                  ))}
                </dl>
              ) : STATE_FEES.map(({ key, label }) => `${label} ${somText(item[key])}`).join(' · '),
              since: sinceText(item.createdAt),
              note: item.taskCount > 0 ? `${item.taskCount} ta vazifa` : undefined,
              state: index === 0 ? 'current' : 'past',
            }))}
          />
          {adding && <StatePaymentWindow current={current} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); payments.reload(); }} />}
        </>
      )}
    </ResourceCard>
  );
}

type StateFeeForm = Record<(typeof STATE_FEES)[number]['key'], string>;

function StatePaymentWindow({ current, onClose, onSaved }: WindowProps & { current?: StatePayment }) {
  const start = Object.fromEntries(STATE_FEES.map(({ key }) => [key, current ? groupMoney(String(current[key])) : ''])) as StateFeeForm;
  const state = useForm(start, (form) => Object.fromEntries(STATE_FEES.flatMap(({ key }) => (moneyError(form[key]) ? [[key, moneyError(form[key])]] : []))));
  return (
    <FormWindow
      title="Davlat to'lovlari"
      subtitle="Hozirdan keyin ochilgan vazifalarga qo'llanadi, eski qiymat tarixda qoladi"
      icon="solar:tag-price-bold-duotone"
      state={state}
      save={() => apiClient.post('/state-payments', Object.fromEntries(STATE_FEES.map(({ key }) => [key, parseMoney(state.form[key])])))}
      saved="Davlat to'lovlari saqlandi"
      failed="Davlat to'lovlari saqlanmadi"
      onClose={onClose}
      onSaved={onSaved}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {STATE_FEES.map(({ key, label }, i) => (
          <MoneyField key={key} autoFocus={i === 0} label={`${label}, so'm`} value={state.form[key]} error={state.errors[key]} hint={current && `Hozir ${somText(current[key])}`} onChange={(value) => state.set({ [key]: value })} />
        ))}
      </div>
    </FormWindow>
  );
}

type FeeKey = Exclude<keyof CertifierFees, 'id' | 'createdAt'>;
const CERTIFIER_FEES: { key: FeeKey; label: string; percent?: true }[] = [
  { key: 'st1Rate', label: 'ST-1' },
  { key: 'fitoRate', label: 'FITO' },
  { key: 'aktRate', label: 'Ichki akt' },
  { key: 'fumigationRate', label: 'Fumigatsiya' },
  { key: 'hiredWorkerRate', label: 'Yollanma ishchi' },
  { key: 'serviceFeeTaxRatePercent', label: "Xizmat haqi solig'i", percent: true },
];
const DEFAULT_TAX_PERCENT = '9.5';
const feeText = (value: number, percent?: boolean) => (percent ? `${String(value).replace('.', ',')}%` : somText(value));

function CertifierFeesCard() {
  const fees = useResource<BranchCertifierFees[]>('/certifier-fee-config');
  const [editing, setEditing] = useState<BranchCertifierFees | null>(null);
  return (
    <ResourceCard title="Sertifikatchi tariflari" hint="Har filialda o'z tarifi. Yangi qiymat keyin ochilgan vazifalarga qo'llanadi" resource={fees}>
      {(list) => (
        <div className="flex flex-col gap-5">
          {list.length === 0 && <p className={`m-0 text-sm ${MUTED}`}>Avval "Filial va hududlar" bo'limida filial qo'shing.</p>}
          {list.map((item) => {
            const { branch, current, previous } = item;
            return (
              <div key={branch.id}>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <h3 className="m-0 text-sm font-bold">{branch.name}{!branch.isActive && <span className={`ml-1.5 font-normal ${MUTED}`}>(to'xtatilgan)</span>}</h3>
                  <button type="button" onClick={() => setEditing(item)} aria-label={`${branch.name}: tarifni ${current ? "o'zgartirish" : 'kiritish'}`} className={SECONDARY}>{current ? "O'zgartirish" : 'Kiritish'}</button>
                </div>
                {current ? (
                  <>
                    <p className={`m-0 mb-1 text-[13px] ${MUTED}`}>Amalda, {sinceText(current.createdAt)}</p>
                    <dl className="m-0 grid gap-x-8 sm:grid-cols-2">
                      {CERTIFIER_FEES.map(({ key, label, percent }) => (
                        <div key={key} className="flex items-baseline justify-between gap-3 border-b border-[#E3E6EB] py-2 dark:border-gray-700">
                          <dt className={`text-sm ${MUTED}`}>{label}</dt>
                          <dd className="m-0 text-right text-sm font-semibold tabular-nums">
                            {feeText(current[key], percent)}
                            {previous && previous[key] !== current[key] && <span className={`block text-xs font-normal ${MUTED}`}>oldin {feeText(previous[key], percent)}</span>}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </>
                ) : <p className={`m-0 text-sm ${MUTED}`}>Tarif kiritilmagan: sertifikatchi puli hisobga olinmayapti.</p>}
              </div>
            );
          })}
          {editing && <CertifierFeesWindow item={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); fees.reload(); }} />}
        </div>
      )}
    </ResourceCard>
  );
}

function CertifierFeesWindow({ item: { branch, current }, onClose, onSaved }: WindowProps & { item: BranchCertifierFees }) {
  const start = Object.fromEntries(CERTIFIER_FEES.map(({ key, percent }) => [key, current ? groupMoney(String(current[key])) : percent ? DEFAULT_TAX_PERCENT : ''])) as Record<FeeKey, string>;
  const state = useForm(start, (form) => Object.fromEntries(CERTIFIER_FEES.flatMap(({ key, percent }) => {
    const value = parseMoney(form[key]);
    const error = percent ? (value === null || value > 100 ? "Foiz 0 dan 100 gacha bo'ladi" : undefined) : moneyError(form[key]);
    return error ? [[key, error]] : [];
  })));
  return (
    <FormWindow
      title={`Sertifikatchi tarifi: ${branch.name}`}
      subtitle="Hozirdan keyin ochilgan vazifalarga qo'llanadi"
      icon="solar:tag-price-bold-duotone"
      state={state}
      save={() => apiClient.post('/certifier-fee-config', { branchId: branch.id, ...Object.fromEntries(CERTIFIER_FEES.map(({ key }) => [key, parseMoney(state.form[key])])) })}
      saved="Sertifikatchi tarifi saqlandi"
      failed="Sertifikatchi tarifi saqlanmadi"
      onClose={onClose}
      onSaved={onSaved}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {CERTIFIER_FEES.map(({ key, label, percent }, i) => (
          <MoneyField key={key} autoFocus={i === 0} label={`${label}, ${percent ? '%' : "so'm"}`} value={state.form[key]} error={state.errors[key]} hint={current && `Hozir ${feeText(current[key], percent)}`} onChange={(value) => state.set({ [key]: value })} />
        ))}
      </div>
    </FormWindow>
  );
}
