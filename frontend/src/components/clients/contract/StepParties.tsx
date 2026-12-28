import type { ReactNode } from 'react';
import { EXPORT_COUNTRIES } from '../../../constants/countries';
import { CARD, MUTED } from '../../common/ui';
import { FieldFrame, ImageField, TextField } from './ContractFields';
import { useContractForm } from './contractContext';

const DETAILS_PLACEHOLDER = 'STIR, MFO, bank, hisob raqam';
const COUNTRIES: readonly string[] = EXPORT_COUNTRIES;

interface Props {
  hasShipper: boolean;
  setHasShipper: (on: boolean) => void;
  hasConsignee: boolean;
  setHasConsignee: (on: boolean) => void;
}

export default function StepParties({ hasShipper, setHasShipper, hasConsignee, setHasConsignee }: Props) {
  const { form, patch } = useContractForm();
  // Eski shartnomada ro'yxatdan tashqari davlat bo'lishi mumkin: jimgina yo'qolmaydi, tuzatish so'raladi
  const unknownCountry = form.destinationCountry !== '' && !COUNTRIES.includes(form.destinationCountry);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Party title="Sotuvchi" role="eksportyor">
          <TextField name="sellerName" label="Korxona nomi" hint="sellerName" required />
          <div className="grid grid-cols-2 gap-3">
            <TextField name="sellerInn" label="STIR" hint="sellerInn" inputMode="numeric" />
            <TextField name="gln" label="GLN kod" hint="gln" inputMode="numeric" />
          </div>
          <TextField name="sellerLegalAddress" label="Yuridik manzili" hint="sellerLegalAddress" required rows={2} />
          <TextField name="sellerDetails" label="Qolgan rekvizitlar" hint="sellerDetails" rows={3} placeholder={DETAILS_PLACEHOLDER} />
          <TextField name="supplierDirector" label="Direktor F.I.O." hint="supplierDirector" required />
          <TextField name="goodsReleasedBy" label="Yukni topshirgan shaxs («Товар отпустил»)" hint="goodsReleasedBy" />
          <div className="grid gap-3 sm:grid-cols-2">
            <ImageField name="sellerSignatureUrl" label="Imzo" hint="sellerSignatureUrl" />
            <ImageField name="sellerSealUrl" label="Muhr" hint="sellerSealUrl" />
          </div>
        </Party>

        <Party title="Sotib oluvchi" role="importyor">
          <TextField name="buyerName" label="Korxona nomi" hint="buyerName" required />
          <FieldFrame name="destinationCountry" label="Davlati" hint="destinationCountry" required>
            {(props) => (
              <select {...props} required value={form.destinationCountry} onChange={(e) => patch({ destinationCountry: e.target.value })}>
                <option value="">Tanlang</option>
                {unknownCountry && <option value={form.destinationCountry}>{form.destinationCountry} (ro'yxatda yo'q, tuzating)</option>}
                {COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
              </select>
            )}
          </FieldFrame>
          <TextField name="buyerAddress" label="Yuridik manzili" hint="buyerAddress" required rows={2} />
          <TextField name="buyerDetails" label="Qolgan rekvizitlar" hint="buyerDetails" rows={3} placeholder="INN, KPP, bank, hisob raqam" />
          <TextField name="buyerDirector" label="Direktor F.I.O." hint="buyerDirector" />
          <div className="grid gap-3 sm:grid-cols-2">
            <ImageField name="buyerSignatureUrl" label="Imzo" hint="buyerSignatureUrl" />
            <ImageField name="buyerSealUrl" label="Muhr" hint="buyerSealUrl" />
          </div>
        </Party>
      </div>

      <OptionalParty label="Yukni boshqa korxona jo'natadi" note="Belgilanmasa, yuk jo'natuvchi sotuvchining o'zi bo'ladi" on={hasShipper} onChange={setHasShipper}>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField name="shipperName" label="Korxona nomi" hint="shipperName" />
          <TextField name="shipperInn" label="STIR" hint="shipperInn" inputMode="numeric" />
        </div>
        <TextField name="shipperAddress" label="Yuridik manzili" hint="shipperAddress" rows={2} />
        <TextField name="shipperDetails" label="Qolgan rekvizitlar" hint="shipperDetails" rows={3} placeholder={DETAILS_PLACEHOLDER} />
      </OptionalParty>

      <OptionalParty label="Yukni boshqa korxona qabul qiladi" note="Belgilanmasa, yuk qabul qiluvchi sotib oluvchining o'zi bo'ladi" on={hasConsignee} onChange={setHasConsignee}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="consigneeName" label="Korxona nomi" hint="consigneeName" />
          <TextField name="consigneeDirector" label="Direktor F.I.O." hint="consigneeDirector" />
        </div>
        <TextField name="consigneeAddress" label="Yuridik manzili" hint="consigneeAddress" rows={2} />
        <TextField name="consigneeDetails" label="Qolgan rekvizitlar" hint="consigneeDetails" rows={3} placeholder="INN, KPP, bank, hisob raqam" />
        <div className="grid gap-3 sm:grid-cols-2">
          <ImageField name="consigneeSignatureUrl" label="Imzo" hint="consigneeSignatureUrl" />
          <ImageField name="consigneeSealUrl" label="Muhr" hint="consigneeSealUrl" />
        </div>
      </OptionalParty>
    </div>
  );
}

function Party({ title, role, children }: { title: string; role: string; children: ReactNode }) {
  return (
    <section className={`${CARD} flex min-w-0 flex-col gap-4`}>
      <h4 className="m-0 text-[15px] font-bold">{title} <span className={`font-normal ${MUTED}`}>({role})</span></h4>
      {children}
    </section>
  );
}

function OptionalParty({ label, note, on, onChange, children }: { label: string; note: string; on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <section className={`${CARD} flex flex-col gap-4`}>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-bold">
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#004E98]" />
        <span>{label}<span className={`block text-[13px] font-normal ${MUTED}`}>{note}</span></span>
      </label>
      {on && children}
    </section>
  );
}
