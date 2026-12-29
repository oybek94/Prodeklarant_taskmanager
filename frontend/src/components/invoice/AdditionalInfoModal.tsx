import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import InvoiceFieldHint from './InvoiceFieldHint';
import { VehicleNumberInput } from './VehicleNumberInput';
import type { InvoiceFieldHintKey } from '../../constants/invoiceFieldHints';
import { Icon } from '@iconify/react';
import { twMerge } from 'tailwind-merge';
import type { Contract, CustomField, ViewTab, InvoiceFormData } from './types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { customsAddressForTerm } from './customsAddress';
import { isLongValue, layoutFields, moveField, type FieldLayout, type FieldPlacement, type LayoutField } from './fieldLayout';

interface AdditionalInfoModalProps {
  form: InvoiceFormData;
  setForm: (form: InvoiceFormData) => void;
  viewTab: ViewTab;
  canEditEffective: boolean;
  selectedContract: Contract | null;
  contractDeliveryTerms: string[];
  customFields: CustomField[];
  setCustomFields: (fields: CustomField[]) => void;
  specCustomFields: CustomField[];
  setSpecCustomFields: (fields: CustomField[]) => void;
  packingCustomFields: CustomField[];
  setPackingCustomFields: (fields: CustomField[]) => void;
  additionalInfoError: string | null;
  setAdditionalInfoError: (err: string | null) => void;
  toggleAdditionalInfoVisible: (key: string) => void;
  isAdditionalInfoVisible: (key: string) => boolean;
  addDeliveryTermOption: (term: string) => void;
  fieldLayout: FieldLayout;
  setFieldLayout: (layout: FieldLayout) => void;
  onClose: () => void;
  onShowAddField: () => void;
}

/* Umumiy input uslubi — indigo accent, bitta radius shkalasi (rounded-lg) */
const inputCls =
  'w-full h-[38px] px-3 border border-[#D5D8E6] rounded-[10px] text-sm text-[#151827] bg-white placeholder:text-[#9AA0B8] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all';

/* Ixcham input — Поля документа qatorlari uchun */
const inputCompactCls =
  'w-full h-8 px-2.5 border border-[#E3E5EE] rounded-lg text-sm text-[#151827] bg-[#F9FAFC] placeholder:text-[#9AA0B8] focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all';

/** Invoys qulflangan: maydonlar haqiqatan yopiladi (Tab bilan ham), CSS pointer-events yetarli emas */
const LockedContext = createContext(false);

/** Blok yorlig'i qaysi maydonga tegishli: yorliq bosilsa kursor o'tadi, ekran o'quvchi maydonni shu nom bilan aytadi */
const FieldIdContext = createContext<string | undefined>(undefined);

/** FieldBlock ichidagi kiritish maydoni: yorliqqa o'zi bog'lanadi */
function FieldInput(props: React.ComponentProps<'input'>) {
  const id = useContext(FieldIdContext);
  return <input id={id} {...props} />;
}

/**
 * Qo'shimcha ma'lumotlar oynasi (hujjatda: «Дополнительная информация»).
 * Условия поставки, Transport raqam, FSS, og'irlik, custom maydonlar va boshqalar.
 */
export function AdditionalInfoModal({
  form,
  setForm,
  canEditEffective,
  selectedContract,
  contractDeliveryTerms,
  customFields,
  setCustomFields,
  packingCustomFields,
  setPackingCustomFields,
  additionalInfoError,
  setAdditionalInfoError,
  toggleAdditionalInfoVisible,
  isAdditionalInfoVisible,
  addDeliveryTermOption,
  fieldLayout,
  setFieldLayout,
  onClose,
  onShowAddField,
}: AdditionalInfoModalProps) {
  const [draggedKey, setDraggedKey] = useState<string | null>(null);
  /** Sudralayotgan maydon tushadigan joy: qaysi maydonning oldi yoki keti (bo'sh guruhda — guruhning o'zi) */
  const [drop, setDrop] = useState<{ key: string; side: 'before' | 'after' } | null>(null);
  const [vehicleNumberCyrillicWarning, setVehicleNumberCyrillicWarning] = useState(false);

  // Saqlash shu ikki maydon sababli to'xtagan bo'lsa, xato maydonning yonida ko'rinadi
  const termsErrorId = useId();
  const vehicleErrorId = useId();
  const vehicleInputId = useId();
  const groupTitleId = useId();
  const termsMissing = additionalInfoError !== null && !form.deliveryTerms.trim();
  const vehicleMissing = additionalInfoError !== null && !form.vehicleNumber.trim();
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (additionalInfoError !== null) bodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [additionalInfoError]);

  const fields = layoutFields({ form, customFields, packingCustomFields, layout: fieldLayout });
  /** Упаковочный лист maydonlari o'z bo'limida turadi: ular faqat o'sha tabda chiqadi */
  const isPacking = (field: LayoutField) => field.key.startsWith('packing_');
  const fieldGroups = [
    { id: 'group-top', placement: 'top' as const, title: "Jadval tepasida: ro'yxat", fields: fields.filter((f) => !isPacking(f) && f.placement === 'top') },
    { id: 'group-cells', placement: 'cell' as const, title: 'Jadval ostida: kataklar', fields: fields.filter((f) => !isPacking(f) && f.placement !== 'top') },
  ];

  /** Ko'chgan maydon boshqa guruhda qaytadan chiziladi — klaviatura kursori uning tugmasida qolsin */
  const refocusKey = useRef<string | null>(null);
  useEffect(() => {
    if (refocusKey.current === null) return;
    const moved = [...(bodyRef.current?.querySelectorAll<HTMLElement>('[data-move-field]') ?? [])].find((el) => el.dataset.moveField === refocusKey.current);
    refocusKey.current = null;
    moved?.focus({ preventScroll: true });
  });

  const place = (field: LayoutField, placement: FieldPlacement, target?: Parameters<typeof moveField>[4]) =>
    setFieldLayout(moveField(fieldLayout, fields, field, placement, target));

  /** Tugma bilan: boshqa guruhning oxiriga */
  const moveToGroup = (field: LayoutField, placement: 'top' | 'cell') => {
    const last = fields.filter((f) => (f.placement === 'top') === (placement === 'top') && (isPacking(field) || !isPacking(f))).at(-1);
    refocusKey.current = field.layoutKey;
    place(field, placement, last && { layoutKey: last.layoutKey, side: 'after' });
  };

  const endDrag = () => {
    setDraggedKey(null);
    setDrop(null);
  };

  const dropField = (group: (typeof fieldGroups)[number]) => {
    const moved = fields.find((f) => f.layoutKey === draggedKey);
    if (moved && drop) {
      const target = group.fields.some((f) => f.layoutKey === drop.key) ? { layoutKey: drop.key, side: drop.side } : undefined;
      place(moved, group.fields.includes(moved) ? moved.placement : group.placement, target);
    }
    endDrag();
  };

  const placementButtons = (field: LayoutField) => canEditEffective && (
    <PlacementButtons
      field={field}
      onToggleRow={() => place(field, field.placement === 'row' ? 'cell' : 'row')}
      onMove={() => moveToGroup(field, field.placement === 'top' ? 'cell' : 'top')}
    />
  );

  // Helper function dynamically to update notes while keeping user custom text
  const updateNotesWithWeights = (
    currentNotes: string,
    palletW: string,
    vehicleW: string
  ): string => {
    let text = currentNotes || '';

    // Pattern to catch any previously added auto-notes
    const palletRegex = /Товары уложены на деревянных паллетах которые не являются товаром весом .*? кг\./g;
    const vehicleRegex = /Вес пустого автотранспорта без нагрузки составляет .*? кг\./g;

    text = text.replace(palletRegex, '').replace(vehicleRegex, '').trim();

    const parts = [text].filter(Boolean);

    if (palletW.trim()) {
      parts.push(`Товары уложены на деревянных паллетах которые не являются товаром весом ${palletW} кг.`);
    }
    if (vehicleW.trim()) {
      parts.push(`Вес пустого автотранспорта без нагрузки составляет ${vehicleW} кг.`);
    }

    return parts.join('\n');
  };

  const renderFieldByKey = ({ key, label, value }: LayoutField) => {
    switch (key) {
      // Qiymati yuqoridagi bo'limlarda kiritiladi, bu yerda faqat joyi belgilanadi
      case 'deliveryTerms':
      case 'vehicleNumber':
      case 'customsAddress':
        return (
          <div className="flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1 sm:flex-nowrap">
            <span className="w-full shrink-0 text-[13px] leading-tight text-[#5B6178] sm:w-[200px]">{label}:</span>
            <span className={`min-w-0 flex-1 break-words text-sm ${value ? 'text-[#151827]' : 'text-[#6A7088]'}`}>
              {value || "yuqorida to'ldiriladi"}
            </span>
            <fieldset role="presentation" disabled={!canEditEffective} className="flex shrink-0 items-center">
              <EyeToggle visible={isAdditionalInfoVisible(key)} onToggle={() => toggleAdditionalInfoVisible(key)} />
            </fieldset>
          </div>
        );
      case 'shipmentPlace':
        return (
          <FieldWithVisibility
            label="Место отгрузки груза:"
            hint="shipmentPlace"
            fieldKey="shipmentPlace"
            value={form.shipmentPlace}
            onChange={(v) => setForm({ ...form, shipmentPlace: v })}
            onClear={() => setForm({ ...form, shipmentPlace: '' })}
            toggleVisible={toggleAdditionalInfoVisible}
            isVisible={isAdditionalInfoVisible}
          />
        );
      case 'destination':
        return (
          <FieldWithVisibility
            label="Место назначения:"
            hint="destination"
            fieldKey="destination"
            value={form.destination}
            onChange={(v) => setForm({ ...form, destination: v })}
            onClear={() => setForm({ ...form, destination: '' })}
            toggleVisible={toggleAdditionalInfoVisible}
            isVisible={isAdditionalInfoVisible}
          />
        );
      case 'origin':
        return (
          <FieldWithVisibility
            label="Происхождение товара:"
            hint="origin"
            fieldKey="origin"
            value={form.origin !== undefined ? form.origin : 'Республика Узбекистан'}
            onChange={(v) => setForm({ ...form, origin: v })}
            onClear={() => setForm({ ...form, origin: '' })}
            toggleVisible={toggleAdditionalInfoVisible}
            isVisible={isAdditionalInfoVisible}
          />
        );
      case 'manufacturer':
        return (
          <FieldWithVisibility
            label="Производитель:"
            hint="manufacturer"
            fieldKey="manufacturer"
            value={form.manufacturer}
            onChange={(v) => setForm({ ...form, manufacturer: v })}
            onClear={() => setForm({ ...form, manufacturer: '' })}
            toggleVisible={toggleAdditionalInfoVisible}
            isVisible={isAdditionalInfoVisible}
          />
        );
      case 'orderNumber':
        return (
          <FieldWithVisibility
            label="Номер заказа:"
            hint="orderNumber"
            fieldKey="orderNumber"
            value={form.orderNumber}
            onChange={(v) => setForm({ ...form, orderNumber: v })}
            onClear={() => setForm({ ...form, orderNumber: '' })}
            toggleVisible={toggleAdditionalInfoVisible}
            isVisible={isAdditionalInfoVisible}
          />
        );
      case 'gln':
        return (
          <FieldWithVisibility
            label="Глобальный идентификационный номер GS1 (GLN):"
            hint="gln"
            fieldKey="gln"
            value={form.gln}
            onChange={(v) => setForm({ ...form, gln: v })}
            onClear={() => setForm({ ...form, gln: '' })}
            toggleVisible={toggleAdditionalInfoVisible}
            isVisible={isAdditionalInfoVisible}
            placeholder="Shartnomadan olinadi yoki qo'lda yoziladi"
          />
        );
      case 'temperature':
        return (
          <FieldWithVisibility
            label="Температура:"
            hint="temperature"
            fieldKey="temperature"
            value={form.temperature || ''}
            onChange={(v) => setForm({ ...form, temperature: v })}
            onClear={() => setForm({ ...form, temperature: '' })}
            toggleVisible={toggleAdditionalInfoVisible}
            isVisible={isAdditionalInfoVisible}
            placeholder="Masalan: +2 °C"
          />
        );
      case 'harvestYear':
        return (
          <FieldBlock
            inline
            label="Урожай:"
            hint="harvestYear"
            actions={
              <>
                <EyeToggle visible={isAdditionalInfoVisible('harvestYear')} onToggle={() => toggleAdditionalInfoVisible('harvestYear')} />
                <ClearBtn onClick={() => setForm({ ...form, harvestYear: new Date().getFullYear().toString() })} />
              </>
            }
          >
            <FieldInput type="text" value={form.harvestYear} onChange={(e) => setForm({ ...form, harvestYear: e.target.value })} className={inputCompactCls} />
          </FieldBlock>
        );
      default:
        if (key.startsWith('custom_')) {
          const fieldId = key.replace('custom_', '');
          const field = customFields.find(f => f.id === fieldId);
          if (!field) return null;
          return (
            <FieldBlock
              inline
              label={`${field.label}:`}
              actions={
                <>
                  <EyeToggle visible={isAdditionalInfoVisible(`custom_${field.id}`)} onToggle={() => toggleAdditionalInfoVisible(`custom_${field.id}`)} />
                  <ClearBtn onClick={() => setCustomFields(customFields.filter(f => f.id !== field.id))} />
                </>
              }
            >
              <FieldInput
                type="text"
                value={field.value}
                onChange={(e) => setCustomFields(customFields.map(f => f.id === field.id ? { ...f, value: e.target.value } : f))}
                className={inputCompactCls}
              />
            </FieldBlock>
          );
        }
        return null;
    }
  };

  return (
    <Modal
      title="Qo'shimcha ma'lumotlar"
      subtitle="Invoysda ko'rinadigan maydonlar va transport ma'lumotlari"
      icon="solar:clipboard-list-bold-duotone"
      size="xl"
      closeOnBackdrop={false}
      className="invoice-additional-info-modal"
      cardClassName={canEditEffective ? undefined : 'invoice-additional-info-modal-readonly'}
      onClose={onClose}
      footer={
        <>
          {/* Bu oyna invoysning bir qismi: o'zi alohida saqlamaydi */}
          <p className="m-0 mr-auto text-xs text-gray-600">
            {canEditEffective
              ? "Kiritilganlar invoys bilan birga saqlanadi: Ctrl+S yoki sahifadagi «Saqlash»."
              : "Invoys yopiq, faqat ko'rish mumkin."}
          </p>
          <Button type="button" onClick={onClose} className="max-sm:flex-none">Yopish</Button>
        </>
      }
    >
      <LockedContext.Provider value={!canEditEffective}>
        <div ref={bodyRef}>
          {/* ===== Поставка ===== */}
          <SectionCard icon="solar:delivery-bold-duotone" title="Поставка">
            {/* Условия поставки */}
            <FieldBlock
              label="Условия поставки:"
              hint="deliveryTerms"
              required
              actions={<EyeToggle visible={isAdditionalInfoVisible('deliveryTerms')} onToggle={() => toggleAdditionalInfoVisible('deliveryTerms')} />}
            >
              {contractDeliveryTerms.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {contractDeliveryTerms.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          const newDeliveryTerms = term;
                          setForm({ ...form, deliveryTerms: newDeliveryTerms, customsAddress: customsAddressForTerm(selectedContract, newDeliveryTerms, form.customsAddress) });
                          if (additionalInfoError && newDeliveryTerms.trim() && form.vehicleNumber.trim()) {
                            setAdditionalInfoError(null);
                          }
                        }}
                        className={`h-9 px-4 rounded-[10px] text-sm font-semibold border transition-colors ${
                          form.deliveryTerms === term
                            ? 'bg-[#EEF0FB] border-indigo-600 text-[#3F3BC4]'
                            : 'bg-white border-[#D5D8E6] text-[#3A4058] hover:bg-gray-50'
                        }`}
                      >
                        {term}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, deliveryTerms: '' })}
                      className={`h-9 px-3.5 rounded-[10px] text-sm font-medium border border-dashed transition-colors flex items-center gap-1.5 ${
                        !form.deliveryTerms || !contractDeliveryTerms.includes(form.deliveryTerms)
                          ? 'bg-[#EEF0FB] border-indigo-600 text-[#3F3BC4]'
                          : 'bg-[#F7F8FB] border-[#BFC4D8] text-[#5B6178] hover:bg-gray-100'
                      }`}
                    >
                      <Icon icon="solar:pen-new-square-line-duotone" className="w-4 h-4" />
                      Boshqa
                    </button>
                  </div>
                  {(!form.deliveryTerms || !contractDeliveryTerms.includes(form.deliveryTerms)) && (
                    <div className="flex items-center gap-2">
                      <FieldInput
                        type="text"
                        value={form.deliveryTerms}
                        onChange={(e) => {
                          const value = e.target.value;
                          setForm({ ...form, deliveryTerms: value });
                          if (additionalInfoError && value.trim() && form.vehicleNumber.trim()) {
                            setAdditionalInfoError(null);
                          }
                        }}
                        placeholder="Условия поставки ni qo'lda kiriting"
                        aria-invalid={termsMissing || undefined}
                        aria-describedby={termsMissing ? termsErrorId : undefined}
                        className={twMerge(inputCls, 'flex-1', termsMissing && 'border-red-500')}
                      />
                      {canEditEffective && (
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = form.deliveryTerms.trim();
                            if (!trimmed) return;
                            addDeliveryTermOption(trimmed);
                            setForm({ ...form, deliveryTerms: trimmed });
                          }}
                          className="px-3 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 whitespace-nowrap transition-colors"
                        >
                          Shartnomaga qo&apos;shish
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <FieldInput
                  type="text"
                  value={form.deliveryTerms}
                  onChange={(e) => {
                    const value = e.target.value;
                    setForm({ ...form, deliveryTerms: value, customsAddress: customsAddressForTerm(selectedContract, value, form.customsAddress) });
                    if (additionalInfoError && value.trim() && form.vehicleNumber.trim()) {
                      setAdditionalInfoError(null);
                    }
                  }}
                  required
                  aria-invalid={termsMissing || undefined}
                  aria-describedby={termsMissing ? termsErrorId : undefined}
                  className={twMerge(inputCls, termsMissing && 'border-red-500')}
                  placeholder="Условия поставки ni qo'lda kiriting (shartnomada kiritilmagan)"
                />
              )}
              {termsMissing && (
                <p id={termsErrorId} className="mt-1.5 text-xs font-medium text-red-600">
                  Условия поставки to&apos;ldirilmagan. Usiz invoys saqlanmaydi.
                </p>
              )}
            </FieldBlock>

            {/* Место там. очистки */}
            {selectedContract && (() => {
              const customsStr = selectedContract.customsAddress || '';
              const options = [...new Set(customsStr.split('\n').map((s: string) => s.trim()).filter(Boolean))];
              return (
                <FieldBlock
                  label="Место там. очистки:"
                  hint="customsAddress"
                  actions={<EyeToggle visible={isAdditionalInfoVisible('customsAddress')} onToggle={() => toggleAdditionalInfoVisible('customsAddress')} />}
                >
                  {options.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-2.5">
                      {options.map((opt, idx) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setForm({ ...form, customsAddress: opt })}
                          className={`relative flex flex-col items-start gap-1.5 min-h-[84px] p-3 rounded-xl border transition-colors text-left group ${
                            form.customsAddress === opt
                              ? 'bg-[#F4F5FE] border-indigo-600'
                              : 'bg-white border-[#E3E5EE] hover:bg-gray-50'
                          }`}
                          title={opt}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className={`text-[11px] font-bold uppercase tracking-wider ${form.customsAddress === opt ? 'text-indigo-600' : 'text-gray-400 group-hover:text-gray-500'}`}>
                              Manzil {idx + 1}
                            </span>
                            {form.customsAddress === opt && (
                              <Icon icon="solar:check-circle-bold" className="w-4 h-4 text-indigo-500" />
                            )}
                          </div>
                          <span className={`text-[13px] leading-snug line-clamp-3 text-[#151827] ${form.customsAddress === opt ? 'font-medium' : ''}`}>
                            {opt}
                          </span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          if (options.includes(form.customsAddress || '')) {
                            setForm({ ...form, customsAddress: '' });
                          }
                        }}
                        className={`relative flex flex-col items-center justify-center p-3 rounded-xl border transition-colors min-h-[84px] ${
                          !options.includes(form.customsAddress || '')
                            ? 'bg-[#F4F5FE] border-indigo-600 text-[#3F3BC4]'
                            : 'bg-[#F7F8FB] border-dashed border-[#BFC4D8] text-[#5B6178] hover:bg-gray-100'
                        }`}
                      >
                        <Icon icon="solar:pen-new-square-bold-duotone" className={`w-6 h-6 mb-1 ${!options.includes(form.customsAddress || '') ? 'text-indigo-500' : 'opacity-50'}`} />
                        <span className="text-xs font-medium">Boshqa kiritish</span>
                      </button>
                    </div>
                  )}
                  {(!options.includes(form.customsAddress || '') || options.length === 0) && (
                    <FieldInput type="text" value={form.customsAddress ?? ''} onChange={(e) => setForm({ ...form, customsAddress: e.target.value })} placeholder="Место там. очистки (qo'lda kiriting)" className={inputCls} />
                  )}
                </FieldBlock>
              );
            })()}
          </SectionCard>

          {/* ===== Транспорт ===== */}
          <SectionCard icon="solar:bus-bold-duotone" title="Транспорт">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FieldBlock
                compact
                label="Номер автотранспорта:"
                hint="vehicleNumber"
                required
                controlId={vehicleInputId}
                actions={<EyeToggle visible={isAdditionalInfoVisible('vehicleNumber')} onToggle={() => toggleAdditionalInfoVisible('vehicleNumber')} />}
              >
                <VehicleNumberInput
                  id={vehicleInputId}
                  value={form.vehicleNumber}
                  onChange={(raw) => {
                    const value = raw.replace(/[Ѐ-ӿ]/g, '');
                    setVehicleNumberCyrillicWarning(raw !== value);
                    setForm({ ...form, vehicleNumber: value });
                    if (additionalInfoError && form.deliveryTerms.trim() && value.trim()) {
                      setAdditionalInfoError(null);
                    }
                  }}
                  onBlur={() => setVehicleNumberCyrillicWarning(false)}
                  className={twMerge(inputCompactCls, vehicleMissing && 'border-red-500')}
                  invalid={vehicleMissing}
                  describedBy={vehicleMissing ? vehicleErrorId : undefined}
                />
                {vehicleMissing && (
                  <p id={vehicleErrorId} className="mt-1.5 text-xs font-medium text-red-600">
                    Avtomobil raqami to&apos;ldirilmagan. Usiz invoys saqlanmaydi.
                  </p>
                )}
                {vehicleNumberCyrillicWarning ? (
                  <p className="mt-1.5 text-xs text-red-600">
                    Faqat lotin alifbosida yozing — kirill harflari qabul qilinmaydi
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs text-[#6A7088]">Faqat lotin harflarida</p>
                )}
              </FieldBlock>
              <FieldBlock compact label="Bo'sh mashina og'irligi, kg:" hint="vehicleWeight">
                <FieldInput
                  type="number"
                  min={0}
                  step="any"
                  value={form.vehicleWeight ?? ''}
                  onChange={(e) => {
                    const vWeight = e.target.value;
                    setForm({
                      ...form,
                      vehicleWeight: vWeight,
                      notes: updateNotesWithWeights(form.notes, form.palletWeight, vWeight)
                    });
                  }}
                  className={inputCompactCls}
                  placeholder="Masalan: 16400"
                />
              </FieldBlock>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <FieldBlock compact label="Yuk tortuvchi" hint="loaderWeight">
                <FieldInput type="number" min={0} step="any" value={form.loaderWeight} onChange={(e) => setForm({ ...form, loaderWeight: e.target.value })} className={inputCompactCls + ' text-right'} placeholder="кг" />
              </FieldBlock>
              <FieldBlock compact label="Pritsep" hint="trailerWeight">
                <FieldInput type="number" min={0} step="any" value={form.trailerWeight} onChange={(e) => setForm({ ...form, trailerWeight: e.target.value })} className={inputCompactCls + ' text-right'} placeholder="кг" />
              </FieldBlock>
              <FieldBlock compact label="Poddon" hint="palletWeight">
                <FieldInput
                  type="number"
                  min={0}
                  step="any"
                  value={form.palletWeight}
                  onChange={(e) => {
                    const pWeight = e.target.value;
                    setForm({
                      ...form,
                      palletWeight: pWeight,
                      notes: updateNotesWithWeights(form.notes, pWeight, form.vehicleWeight ?? '')
                    });
                  }}
                  className={inputCompactCls + ' text-right'}
                  placeholder="кг"
                />
              </FieldBlock>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <FieldBlock compact label="TIR №:" hint="tirNumber">
                <FieldInput type="text" value={form.tirNumber} onChange={(e) => setForm({ ...form, tirNumber: e.target.value })} className={inputCompactCls} />
              </FieldBlock>
              <FieldBlock compact label="SMR (CMR) №:" hint="smrNumber">
                <FieldInput type="text" value={form.smrNumber} onChange={(e) => setForm({ ...form, smrNumber: e.target.value })} className={inputCompactCls} />
              </FieldBlock>
            </div>
          </SectionCard>

          {/* ===== Поля документа ===== */}
          <SectionCard icon="solar:documents-bold-duotone" title="Поля документа" subtitle="joyini sudrab yoki tugma bilan o'zgartiring">
            {fieldGroups.map((group) => (
              <div
                key={group.id}
                role="group"
                aria-labelledby={`${groupTitleId}-${group.id}`}
                onDragOver={(e) => {
                  if (draggedKey === null) return;
                  e.preventDefault();
                  // Qatorlar orasidagi bo'shliqda oxirgi ko'rsatilgan joy qoladi
                  if (!group.fields.some((f) => f.layoutKey === drop?.key)) setDrop({ key: group.fields[0]?.layoutKey ?? group.id, side: 'before' });
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  dropField(group);
                }}
                className="space-y-1.5"
              >
                <p id={`${groupTitleId}-${group.id}`} className="m-0 pb-1.5 text-[13px] font-semibold text-[#3A4058]">{group.title}</p>
                {group.fields.map((field) => (
                  <div
                    key={field.layoutKey}
                    draggable={canEditEffective}
                    onDragStart={(e) => {
                      setDraggedKey(field.layoutKey);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (draggedKey === null) return;
                      e.preventDefault();
                      e.stopPropagation();
                      const { top, height } = e.currentTarget.getBoundingClientRect();
                      const side = e.clientY < top + height / 2 ? 'before' : 'after';
                      if (drop?.key !== field.layoutKey || drop.side !== side) setDrop({ key: field.layoutKey, side });
                    }}
                    onDragEnd={endDrag}
                    className={`relative flex items-center gap-1.5 min-h-[46px] py-1 pl-1.5 pr-2 rounded-xl border border-[#E3E5EE] bg-white ${
                      draggedKey === field.layoutKey ? 'opacity-40' : ''
                    }`}
                  >
                    {drop?.key === field.layoutKey && draggedKey !== field.layoutKey && (
                      <span aria-hidden="true" className={`absolute inset-x-1 h-0.5 rounded bg-indigo-600 ${drop.side === 'before' ? '-top-1' : '-bottom-1'}`} />
                    )}
                    {canEditEffective && (
                      <div
                        className="cursor-grab active:cursor-grabbing p-1 text-[#7A8098] hover:text-indigo-500 shrink-0"
                        title="Sudrab joyini o'zgartirish"
                      >
                        <Icon icon="solar:menu-dots-bold-duotone" className="w-4 h-4" />
                      </div>
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-1.5">
                      <div className="min-w-0 flex-1">{renderFieldByKey(field)}</div>
                      {placementButtons(field)}
                    </div>
                  </div>
                ))}
                {group.fields.length === 0 && (
                  <p className={`m-0 rounded-xl border border-dashed px-3 py-2.5 text-xs text-[#5B6178] ${drop?.key === group.id ? 'border-indigo-600 bg-indigo-50/40' : 'border-[#BFC4D8]'}`}>
                    Bu yerda maydon yo&apos;q
                  </p>
                )}
              </div>
            ))}
            {canEditEffective && (
              <p className="m-0 text-xs text-[#5B6178]">
                Joylashuv va yashirilgan maydonlar eslab qolinadi: shu shartnomaning keyingi yangi invoyslari ham shunday ochiladi. Eski invoyslar o&apos;zgarmaydi.
              </p>
            )}
          </SectionCard>

          {/* ===== Упаковочный лист ===== */}
          <SectionCard
            icon="solar:box-bold-duotone"
            title="Упаковочный лист"
            subtitle="faqat «Упаковочный лист» tabida ko'rinadi"
          >
            <div className="space-y-1.5">
              {packingCustomFields.length === 0 && (
                <p className="text-xs text-gray-400">Maydon yo&apos;q</p>
              )}
              {packingCustomFields.map((field) => {
                const placed = fields.find((f) => f.key === `packing_${field.id}`);
                return (
                  <div key={field.id} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-1.5">
                    <div className="min-w-0 flex-1">
                      <FieldBlock
                        inline
                        label={`${field.label}:`}
                        actions={
                          <>
                            <EyeToggle
                              visible={isAdditionalInfoVisible(`packing_${field.id}`)}
                              onToggle={() => toggleAdditionalInfoVisible(`packing_${field.id}`)}
                            />
                            <ClearBtn onClick={() => setPackingCustomFields(packingCustomFields.filter(f => f.id !== field.id))} />
                          </>
                        }
                      >
                        <FieldInput
                          type="text"
                          value={field.value}
                          onChange={(e) => setPackingCustomFields(packingCustomFields.map(f => f.id === field.id ? { ...f, value: e.target.value } : f))}
                          className={inputCompactCls}
                        />
                      </FieldBlock>
                    </div>
                    {placed && placementButtons(placed)}
                  </div>
                );
              })}
            </div>
            {canEditEffective && (
              <PackingFieldAdder
                onAdd={(label) => setPackingCustomFields([...packingCustomFields, { id: Date.now().toString(), label, value: '' }])}
              />
            )}
          </SectionCard>

          {/* Yangi maydon tugmasi */}
          {canEditEffective && (
            <button type="button" onClick={onShowAddField} className="mt-6 w-full h-[46px] border-[1.5px] border-dashed border-[#BFC4D8] text-indigo-600 rounded-xl hover:border-indigo-400 hover:bg-indigo-50/40 transition-all text-sm font-semibold flex items-center justify-center gap-2">
              <Icon icon="solar:add-circle-bold-duotone" className="w-5 h-5" />
              <span>Yangi maydon qo&apos;shish</span>
            </button>
          )}
        </div>
      </LockedContext.Provider>
    </Modal>
  );
}

/* Упаковочный лист uchun yangi maydon qo'shish qatori */
function PackingFieldAdder({ onAdd }: { onAdd: (label: string) => void }) {
  const [label, setLabel] = useState('');
  const add = () => {
    const trimmed = label.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setLabel('');
  };
  return (
    <div className="flex items-center gap-2 pt-1">
      <input
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
        aria-label="Yangi maydon nomi"
        placeholder="Masalan: Серийный номер датчика"
        className={inputCompactCls + ' flex-1'}
      />
      <button
        type="button"
        onClick={add}
        disabled={!label.trim()}
        className="px-3 py-1 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-40 transition-colors whitespace-nowrap"
      >
        Qo&apos;shish
      </button>
    </div>
  );
}

/* Bo'lim kartasi — ikonka + sarlavha bilan guruhlash */
function SectionCard({ title, subtitle, children }: { icon?: string; title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5 pt-7 first:pt-5">
      <div className="flex items-baseline justify-between gap-2.5 border-b border-[#ECEEF4] pb-2">
        <h3 className="m-0 text-xs font-semibold uppercase tracking-[0.1em] text-indigo-600">{title}</h3>
        {subtitle && <p className="m-0 text-xs text-[#6A7088]">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

/* Maydon bloki — label tepada (default) yoki inline (label chapda, ixcham) */
function FieldBlock({
  label,
  required,
  actions,
  children,
  inline,
  compact,
  hint,
  controlId,
}: {
  label: string;
  required?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
  inline?: boolean;
  compact?: boolean;
  /** Maydon yonidagi "i" tugmasi uchun yordam kaliti */
  hint?: InvoiceFieldHintKey;
  /** Maydon FieldInput bo'lmasa — uning id si */
  controlId?: string;
}) {
  const labelId = useId();
  const ownId = useId();
  const fieldId = controlId ?? ownId;
  const locked = useContext(LockedContext);
  if (inline) {
    return (
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 sm:flex-nowrap">
        <div className="w-full sm:w-[200px] shrink-0 flex items-center gap-1">
          <label id={labelId} htmlFor={fieldId} className="min-w-0 text-[13px] text-[#5B6178] leading-tight" title={label}>
            {label}
            {required && <span aria-hidden="true" className="text-red-500 ml-0.5">*</span>}
          </label>
          {hint && <InvoiceFieldHint field={hint} />}
        </div>
        <fieldset role="presentation" disabled={locked} className="flex-1 min-w-0"><FieldIdContext.Provider value={fieldId}>{children}</FieldIdContext.Provider></fieldset>
        {actions && (
          <fieldset role="presentation" disabled={locked} className="flex items-center gap-1 shrink-0">
            {actions}
          </fieldset>
        )}
      </div>
    );
  }

  return (
    <div role="group" aria-labelledby={labelId}>
      <div className={`flex items-start justify-between gap-2 ${compact ? 'mb-1.5' : 'mb-2'}`}>
        <div className="flex items-center gap-1 min-w-0">
          <label id={labelId} htmlFor={fieldId} className="font-medium leading-snug min-w-0 text-[13px] text-[#3A4058]">
            {label}
            {required && <span aria-hidden="true" className="text-red-500 ml-0.5">*</span>}
          </label>
          {hint && <InvoiceFieldHint field={hint} />}
        </div>
        {actions && (
          <fieldset role="presentation" disabled={locked} className="flex items-center gap-1 shrink-0">
            {actions}
          </fieldset>
        )}
      </div>
      <fieldset role="presentation" disabled={locked} className="min-w-0"><FieldIdContext.Provider value={fieldId}>{children}</FieldIdContext.Provider></fieldset>
    </div>
  );
}

/* Invoysda ko'rsatish / yashirish tugmasi */
function EyeToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`${visible ? 'text-[#3A4058]' : 'text-[#6A7088]'} hover:text-[#151827] w-7 h-7 inline-flex items-center justify-center rounded-lg hover:bg-gray-100 transition-colors`}
      title={visible ? 'Invoysda yashirish' : "Invoysda ko'rsatish"}
    >
      <Icon icon={visible ? 'solar:eye-bold-duotone' : 'solar:eye-closed-bold-duotone'} className="w-4 h-4" />
    </button>
  );
}

/* Maydonning hujjatdagi joyi: jadval tepasi ↔ osti, katak ↔ butun qator */
function PlacementButtons({ field, onToggleRow, onMove }: { field: LayoutField; onToggleRow: () => void; onMove: () => void }) {
  const cls = 'inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border px-2 text-xs font-medium transition-colors';
  const plain = 'border-[#D5D8E6] bg-white text-[#3A4058] hover:bg-gray-50';
  const isTop = field.placement === 'top';
  const isRow = field.placement === 'row';
  return (
    <div className="flex shrink-0 items-center justify-end gap-1.5">
      {!isTop && (
        <button
          type="button"
          onClick={onToggleRow}
          aria-pressed={isRow}
          aria-label={`${field.label}: butun qator`}
          title={!isRow && isLongValue(field.value)
            ? "Matn uzun: o'zi butun qatorga, kataklar oxiriga chiqadi. Bossangiz, ro'yxatdagi o'rnida chiqadi"
            : "Katak butun qatorni egallaydi"}
          className={twMerge(cls, isRow ? 'border-indigo-600 bg-[#EEF0FB] text-[#3F3BC4]' : plain)}
        >
          <Icon icon="solar:square-transfer-horizontal-linear" className="h-3.5 w-3.5" />
          Butun qator
        </button>
      )}
      <button
        type="button"
        data-move-field={field.layoutKey}
        onClick={onMove}
        aria-label={`${field.label}: ${isTop ? 'pastga' : 'tepaga'}`}
        title={isTop ? "Tovarlar jadvali ostiga, katakka ko'chirish" : "Tovarlar jadvali tepasidagi ro'yxatga ko'chirish"}
        className={twMerge(cls, plain)}
      >
        <Icon icon={isTop ? 'solar:arrow-down-linear' : 'solar:arrow-up-linear'} className="h-3.5 w-3.5" />
        {isTop ? 'Pastga' : 'Tepaga'}
      </button>
    </div>
  );
}

/* O'chirish / tozalash tugmasi */
function ClearBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[#C94F43] hover:text-red-700 w-7 h-7 inline-flex items-center justify-center rounded-lg hover:bg-red-50 transition-colors"
      title="O'chirish"
    >
      <Icon icon="solar:close-circle-bold-duotone" className="w-4 h-4" />
    </button>
  );
}

/* Yordamchi ichki komponent — label tepada + ko'z + o'chirish + input */
function FieldWithVisibility({
  label,
  fieldKey,
  value,
  onChange,
  onClear,
  toggleVisible,
  isVisible,
  placeholder,
  hint,
}: {
  label: string;
  fieldKey: string;
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
  toggleVisible: (key: string) => void;
  isVisible: (key: string) => boolean;
  placeholder?: string;
  hint?: InvoiceFieldHintKey;
}) {
  return (
    <FieldBlock
      inline
      label={label}
      hint={hint}
      actions={
        <>
          <EyeToggle visible={isVisible(fieldKey)} onToggle={() => toggleVisible(fieldKey)} />
          <ClearBtn onClick={onClear} />
        </>
      }
    >
      <FieldInput
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputCompactCls}
        placeholder={placeholder}
      />
    </FieldBlock>
  );
}
