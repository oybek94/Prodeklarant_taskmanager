import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import type { KpiConfig } from '../../types/settings';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { groupMoney, parseMoney } from '../clients/clientMoney';
import { DANGER, ICON_BUTTON, LINK, MUTED, PRIMARY } from '../common/ui';
import { FormWindow } from '../common/FormWindow';
import { MoneyField, SinceFields } from './priceFields';
import { effectiveIso, isUsdPay, moneyError, payText, sinceText, today } from './priceFormat';
import { stageRates, type StageRate } from './payRates';
import { ResourceCard } from '../common/ResourceCard';
import { useForm } from '../common/useForm';
import { useResource } from '../common/useResource';

export default function PayRatesSection({ isAdmin }: { isAdmin: boolean }) {
  const history = useResource<KpiConfig[]>('/kpi/configs/history');
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const { rates, planned } = useMemo(() => stageRates(history.data ?? []), [history.data]);

  const cancelPlanned = async (config: KpiConfig) => {
    if (!(await confirmAction({
      title: 'Rejadagi narx bekor qilinsinmi?',
      message: `${config.stageName}: ${payText(config.price)}, ${sinceText(config.effectiveFrom)}. Hozirgi narx amalda qolaveradi.`,
      confirmLabel: 'Bekor qilish',
    }))) return;
    try {
      await apiClient.delete(`/kpi/configs/${config.id}`);
      toast.success('Rejadagi narx bekor qilindi');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Rejadagi narx bekor qilinmadi'));
    }
    history.reload();
  };

  return (
    <ResourceCard
      title="Bosqich uchun to'lov"
      hint="Xodim bosqichni tugatganda shu summa ish haqiga yoziladi. Yangi narx oldin tugatilgan ishlarga ta'sir qilmaydi"
      resource={history}
      action={isAdmin && <button type="button" onClick={() => setEditing(true)} className={PRIMARY}>Narxlarni o'zgartirish</button>}
    >
      {(configs) => (
        <>
          <ul className="m-0 list-none p-0">
            {rates.map(({ stageName, price, since, previous }) => (
              <li key={stageName} className="flex items-start justify-between gap-4 border-b border-[#E3E6EB] py-2.5 last:border-b-0 dark:border-gray-700">
                <span className="min-w-0 text-sm font-medium">{stageName}</span>
                <span className="text-right">
                  <span className="block text-base font-bold leading-6 tabular-nums">{payText(price)}</span>
                  <span className={`block text-[13px] ${MUTED}`}>{since ? sinceText(since) : 'odatiy narx'}{previous !== null && `, oldin ${payText(previous)}`}</span>
                </span>
              </li>
            ))}
          </ul>
          {planned.length > 0 && (
            <div className="mt-4">
              <h3 className="m-0 text-sm font-bold">Rejadagi narxlar</h3>
              <ul className="m-0 list-none p-0">
                {planned.map((config) => (
                  <li key={config.id} className="flex min-h-11 items-center gap-3 text-sm">
                    <span className="min-w-0 flex-1">{config.stageName}: <span className="font-semibold tabular-nums">{payText(config.price)}</span> <span className={MUTED}>{sinceText(config.effectiveFrom)}</span></span>
                    {isAdmin && (
                      <button type="button" title="Bekor qilish" aria-label={`Rejani bekor qilish: ${config.stageName}, ${payText(config.price)}`} onClick={() => void cancelPlanned(config)} className={`${ICON_BUTTON} ${DANGER}`}>
                        <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {configs.length > 0 && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`mt-2 h-11 text-sm font-semibold ${LINK}`}>{open ? 'Tarixni yopish' : 'Narxlar tarixi'}</button>}
          {open && <RateHistory configs={configs} />}
          {editing && <RatesWindow rates={rates} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); history.reload(); }} />}
        </>
      )}
    </ResourceCard>
  );
}

/** Birga saqlangan narxlar bitta sanada turadi */
function RateHistory({ configs }: { configs: KpiConfig[] }) {
  const groups = new Map<string, KpiConfig[]>();
  for (const config of configs) groups.set(config.effectiveFrom, [...(groups.get(config.effectiveFrom) ?? []), config]);
  return (
    <ol className="m-0 flex list-none flex-col gap-3 p-0">
      {[...groups].map(([effectiveFrom, items]) => (
        <li key={effectiveFrom}>
          <p className="m-0 text-sm font-semibold">{sinceText(effectiveFrom)}{items[0].note && <span className={`font-normal ${MUTED}`}> · {items[0].note}</span>}</p>
          <p className={`m-0 text-[13px] leading-5 ${MUTED}`}>{items.map(({ stageName, price }) => `${stageName} ${payText(price)}`).join(' · ')}</p>
        </li>
      ))}
    </ol>
  );
}

function RatesWindow({ rates, onClose, onSaved }: { rates: StageRate[]; onClose: () => void; onSaved: () => void }) {
  const [start] = useState(() => Object.fromEntries(rates.map(({ stageName, price }) => [stageName, groupMoney(String(price))])));
  const state = useForm<{ prices: Record<string, string>; date: string; note: string }>({ prices: start, date: today(), note: '' }, ({ prices, date }) => ({
    ...(Object.values(prices).some(moneyError) && { prices: 'Summani yozing' }),
    ...(!date && { date: 'Sanani tanlang' }),
  }));
  const { form, set, errors } = state;

  const save = async () => {
    const changed = rates.flatMap(({ stageName, price: old }) => {
      const price = parseMoney(form.prices[stageName]) ?? 0;
      return price === old ? [] : [{ stageName, price }];
    });
    if (changed.length === 0) throw new Error("Hech bir narx o'zgarmagan");
    const dollars = changed.filter(({ price }) => isUsdPay(price));
    if (dollars.length > 0 && !(await confirmAction({
      title: 'Bu narxlar dollarda yozilsinmi?',
      message: `${dollars.map(({ stageName, price }) => `${stageName}: ${payText(price)}`).join('\n')}\n1000 dan kichik son dollar hisoblanadi.`,
      confirmLabel: 'Dollarda yozish',
      tone: 'primary',
    }))) return false;
    return apiClient.post('/kpi/configs/batch', { effectiveFrom: effectiveIso(form.date), note: form.note, prices: changed });
  };

  return (
    <FormWindow
      title="Bosqich narxlari"
      subtitle="1000 dan kichik son dollar, kattasi so'm hisoblanadi"
      icon="solar:wallet-money-bold-duotone"
      size="lg"
      state={state}
      save={save}
      saved="Yangi narxlar saqlandi"
      failed="Narxlar saqlanmadi"
      onClose={onClose}
      onSaved={onSaved}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {rates.map(({ stageName, price }, i) => {
          const typed = form.prices[stageName];
          return (
            <MoneyField
              key={stageName}
              autoFocus={i === 0}
              label={stageName}
              value={typed}
              error={errors.prices && moneyError(typed)}
              hint={typed === start[stageName] ? payText(price) : `${typed && !moneyError(typed) ? `${payText(parseMoney(typed)!)}, ` : ''}hozir ${payText(price)}`}
              onChange={(value) => set({ prices: { ...form.prices, [stageName]: value } })}
            />
          );
        })}
      </div>
      <SinceFields date={form.date} note={form.note} error={errors.date} onChange={set} />
    </FormWindow>
  );
}
