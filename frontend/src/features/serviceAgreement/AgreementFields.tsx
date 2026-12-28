import type { ReactNode } from 'react';
import { groupMoney } from '../../components/clients/clientMoney';
import ClientPicker, { type ClientOption } from '../../components/common/ClientPicker';
import { Choices, Field } from '../../components/common/formFields';
import { CARD, INPUT, MUTED } from '../../components/common/ui';
import DateInput from '../../components/DateInput';
import { formatAmount } from '../../utils/currencyFormatting';
import { plainCount, plainNumber, toIsoDate, type AgreementErrors } from './agreementForm';
import { withMainTariff } from './tariffs';
import { PAYMENT_MODEL_LABEL, PRICING_MODE_LABEL, STATUS_LABEL, type PaymentModel, type PricingMode, type ServiceAgreement } from './types';

const STATUS_OPTIONS = [
  { value: 'DRAFT' as const, label: STATUS_LABEL.DRAFT, hint: "Hali imzolanmagan. BYuD'ga faqat faol shartnoma raqami tushadi" },
  { value: 'ACTIVE' as const, label: STATUS_LABEL.ACTIVE, hint: "Imzolangan. Keyin qoralamaga qaytarib yoki o'chirib bo'lmaydi" },
];
const PAYMENT_HINTS: Record<PaymentModel, string> = {
  PREPAID: "Mijoz xizmatdan oldin to'laydi",
  MONTHLY: 'Oyning belgilangan kunida',
  PER_COUNT: "Bir nechta ishdan keyin to'lanadi",
  PER_AMOUNT: 'Qarz belgilangan summaga yetganda',
};
const PRICING_HINTS: Record<PricingMode, string> = {
  BHM: "BHM o'zgarsa, narx ham o'zgaradi",
  FIXED: "BHM o'zgarishi ta'sir qilmaydi",
};
const optionsFrom = <T extends string>(labels: Record<T, string>, hints: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value], hint: hints[value] }));
const PAYMENT_OPTIONS = optionsFrom(PAYMENT_MODEL_LABEL, PAYMENT_HINTS);
const PRICING_OPTIONS = optionsFrom(PRICING_MODE_LABEL, PRICING_HINTS);

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className={`${CARD} flex flex-col gap-4`}>
      <div>
        <h2 className="m-0 text-[17px] leading-6 font-bold">{title}</h2>
        {note && <p className={`m-0 mt-0.5 text-[13px] ${MUTED}`}>{note}</p>}
      </div>
      {children}
    </section>
  );
}

interface Props {
  form: ServiceAgreement;
  errors: AgreementErrors;
  /** Navbatdagi raqamni server bermadi */
  numberFailed: boolean;
  bhmUzs: number;
  /** Saqlangan holati qoralama: faol shartnoma qoralamaga qaytmaydi */
  isDraft: boolean;
  clientLoading: boolean;
  onChange: (patch: Partial<ServiceAgreement>) => void;
  onPickClient: (client: ClientOption) => void;
}

export default function AgreementFields({ form, errors, numberFailed, bhmUzs, isDraft, clientLoading, onChange, onPickClient }: Props) {
  const text = (key: 'agreementNumber' | 'customerName' | 'customerInn' | 'customerDirector', props?: { placeholder?: string; inputMode?: 'numeric' }) =>
    (ids: object) => <input {...ids} {...props} autoComplete="off" className={INPUT} value={form[key] ?? ''} onChange={(e) => onChange({ [key]: e.target.value })} />;
  const count = (key: 'monthlyDueDay' | 'perCountThreshold' | 'perCountDueDays' | 'perAmountDueDays', placeholder?: string) =>
    (ids: object) => <input {...ids} inputMode="numeric" autoComplete="off" placeholder={placeholder} className={`${INPUT} tabular-nums`} value={form[key] ?? ''} onChange={(e) => onChange({ [key]: plainCount(e.target.value) })} />;
  const money = (value: string | null, save: (value: string) => void) =>
    (ids: object) => <input {...ids} inputMode="decimal" autoComplete="off" placeholder="0" className={`${INPUT} tabular-nums`} value={groupMoney(value ?? '')} onChange={(e) => save(plainNumber(e.target.value))} />;

  /**
   * BYuD tarifi shartnomada ikki joyda chiqadi: band matnida va tarif jadvalining
   * birinchi qatorida. Ikkalasi shu yerdan yangilanadi, aks holda hujjatda ikki xil narx bo'ladi.
   */
  const setTariff = (mode: PricingMode, value: string) =>
    onChange({ pricingMode: mode, [mode === 'FIXED' ? 'mainTariffUzs' : 'mainTariffBhm']: value, tariffs: withMainTariff(form.tariffs, value, mode) });

  const tariffUzs = Number(form.mainTariffBhm) * bhmUzs;

  return (
    <>
      <Section title="Raqam va holat">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Shartnoma raqami" required error={errors.agreementNumber} hint={numberFailed && !form.agreementNumber ? "Navbatdagi raqamni olib bo'lmadi, o'zingiz yozing" : undefined}>
            {text('agreementNumber', { placeholder: `${new Date().getFullYear()}/001` })}
          </Field>
          <Field label="Shartnoma sanasi" required error={errors.agreementDate}>
            {(ids) => <DateInput id={ids.id} errorId={ids['aria-describedby']} className={INPUT} value={form.agreementDate.slice(0, 10)} onChange={(value) => onChange({ agreementDate: toIsoDate(value) })} />}
          </Field>
        </div>
        {isDraft && <Choices label="Holati" options={STATUS_OPTIONS} value={form.status} onChange={(status) => onChange({ status })} />}
      </Section>

      <Section title="Mijoz" note="Ma'lumotlar shartnomaga ko'chiriladi: mijoz kartasi keyin o'zgarsa ham bu yerda o'zgarmaydi">
        <Field label="Mijoz" required error={errors.clientId} hint={clientLoading ? 'Rekvizitlar olinmoqda…' : undefined}>
          {(ids) => <ClientPicker {...ids} value={form.clientId} fallbackName={form.customerName} disabled={clientLoading} onPick={onPickClient} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Korxona nomi" required error={errors.customerName}>{text('customerName', { placeholder: 'Sharq Logistik MChJ' })}</Field>
          <Field label="STIR">{text('customerInn', { placeholder: '123456789', inputMode: 'numeric' })}</Field>
        </div>
        <Field label="Direktor F.I.Sh." hint="To'liq yozing, shartnomada o'zi qisqaradi: Каримов Азиз Бахтиёрович → Каримов А.Б.">
          {text('customerDirector', { placeholder: 'Каримов Азиз Бахтиёрович' })}
        </Field>
        <Field label="Rekvizitlar" hint="Shartnoma oxiriga shu ko'rinishda tushadi, har bir rekvizit alohida qatorda">
          {(ids) => (
            <textarea
              {...ids}
              rows={7}
              className={`${INPUT} h-auto! resize-y py-2.5 leading-relaxed`}
              placeholder={'Манзил: Тошкент ш., Чилонзор т., 14-уй\nБанк: АТБ «Ипотека банк»\nҲ/р: 20208000000000000000\nМФО: 00491\nТел: +998 90 123-45-67\nE-mail: info@example.uz'}
              value={form.customerRequisites ?? ''}
              onChange={(e) => onChange({ customerRequisites: e.target.value })}
            />
          )}
        </Field>
      </Section>

      <Section title="To'lov shartlari">
        <Choices label="Mijoz qachon to'laydi" options={PAYMENT_OPTIONS} value={form.paymentModel} onChange={(paymentModel) => onChange({ paymentModel })} />
        {form.paymentModel !== 'PREPAID' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {form.paymentModel === 'MONTHLY' && <Field label="Oyning nechanchi kunigacha" required error={errors.monthlyDueDay}>{count('monthlyDueDay', '1–28')}</Field>}
            {form.paymentModel === 'PER_COUNT' && (
              <>
                <Field label="Nechta ishdan keyin" required error={errors.perCountThreshold}>{count('perCountThreshold')}</Field>
                <Field label="Necha bank kuni ichida" required error={errors.perCountDueDays}>{count('perCountDueDays')}</Field>
              </>
            )}
            {form.paymentModel === 'PER_AMOUNT' && (
              <>
                <Field label="Qarz qancha bo'lganda, so'm" required error={errors.perAmountThreshold}>{money(form.perAmountThreshold, (value) => onChange({ perAmountThreshold: value || null }))}</Field>
                <Field label="Necha bank kuni ichida" required error={errors.perAmountDueDays}>{count('perAmountDueDays')}</Field>
              </>
            )}
            {/* Eski (v1) shartnomada band raqamlangan, matni o'zgarmaydi: limitsiz ham chiziqcha bilan chiqadi */}
            <Field label="Kredit limiti, so'm" hint={form.templateVersion === 'v1' ? undefined : "Bo'sh qolsa, shartnomaga limit yozilmaydi"}>
              {money(form.creditLimit, (value) => onChange({ creditLimit: value || null }))}
            </Field>
          </div>
        )}
      </Section>

      <Section title="Narx">
        <Choices
          label="Narx qanday belgilanadi"
          options={PRICING_OPTIONS}
          value={form.pricingMode}
          onChange={(mode) => setTariff(mode, (mode === 'FIXED' ? form.mainTariffUzs : form.mainTariffBhm) ?? '')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {form.pricingMode === 'FIXED' ? (
            <Field key="fixed" label="Bitta BYuD narxi, so'm" required error={errors.mainTariffUzs}>{money(form.mainTariffUzs, (value) => setTariff('FIXED', value))}</Field>
          ) : (
            <Field key="bhm" label="Bitta BYuD tarifi, BHM" required error={errors.mainTariffBhm} hint={tariffUzs > 0 ? `Hozirgi BHM bilan ${formatAmount(tariffUzs, 'UZS')}` : undefined}>
              {money(form.mainTariffBhm, (value) => setTariff('BHM', value))}
            </Field>
          )}
        </div>
      </Section>
    </>
  );
}
