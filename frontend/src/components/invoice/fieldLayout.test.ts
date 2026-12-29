import { describe, expect, it } from 'vitest';
import { DEFAULT_FIELD_LAYOUT, fieldLayoutKey, fieldVisibility, moveField, layoutFields, portableFieldLayout, readFieldLayout, savedFieldLayout, toggleFieldVisibility, type FieldLayout } from './fieldLayout';

const custom = [{ id: '1', label: 'Калибр', value: '65' }, { id: '2', label: 'Квант', value: '4' }];
const packing = [{ id: '9', label: 'Калибр', value: 'x' }];
const hidden = (layout: FieldLayout, own = custom) => ['gln', ...own.map((f) => `custom_${f.id}`), 'packing_9'].filter((key) => !fieldVisibility(layout, own, packing)(key));

describe("Yashirilgan maydonlar", () => {
  it("yorliq bo'yicha yoziladi: boshqa invoysda id boshqa bo'lsa ham yashirin; bir xil nomli boshqa ro'yxatdagisi emas", () => {
    let layout = toggleFieldVisibility(DEFAULT_FIELD_LAYOUT, 'custom_1', custom, packing);
    layout = toggleFieldVisibility(layout, 'gln', custom, packing);
    expect(layout.visible).toEqual({ 'custom:калибр': false, gln: false });
    expect(hidden(layout, [{ id: '777', label: ' калибр ', value: '1' }])).toEqual(['gln', 'custom_777']);
    // Qaytarilsa — saqlanmagan o'zgarish yo'q
    layout = toggleFieldVisibility(toggleFieldVisibility(layout, 'gln', custom, packing), 'custom_1', custom, packing);
    expect(hidden(layout)).toEqual([]);
    expect(fieldLayoutKey(layout)).toBe(fieldLayoutKey(DEFAULT_FIELD_LAYOUT));
  });

  it("eski yozuv (`custom_<id>`) o'z invoysida ishlaydi, bosilganda yorliqqa o'tadi", () => {
    const old = readFieldLayout({ visibleAdditionalInfoFields: { custom_2: false, origin: 'yoq' } });
    expect(hidden(old)).toEqual(['custom_2']);
    expect(toggleFieldVisibility(old, 'custom_2', custom, packing).visible).toEqual({ 'custom:квант': true });
  });

  it("boshqa invoysga ko'chganda id o'rniga yorliq qo'yiladi, egasi topilmagani tashlanadi", () => {
    const old = readFieldLayout({ additionalFieldsOrder: ['custom_2', 'gln', 'custom_55'], visibleAdditionalInfoFields: { custom_1: false, custom_55: false, packing_9: false, gln: false } });
    expect(portableFieldLayout(old, custom, packing)).toEqual({
      order: ['custom:квант', 'gln'], placement: {}, visible: { 'custom:калибр': false, 'packing:калибр': false, gln: false },
    });
  });

  it("joyi o'zgartirilsa yashirilgani yo'qolmaydi; saqlab qayta o'qilsa o'sha", () => {
    const layout: FieldLayout = { ...DEFAULT_FIELD_LAYOUT, visible: { gln: false } };
    const fields = layoutFields({ form: {}, customFields: custom, packingCustomFields: packing, layout });
    const moved = moveField(layout, fields, fields.find((f) => f.key === 'gln')!, 'row', { layoutKey: 'harvestYear', side: 'after' });
    expect(moved).toMatchObject({ placement: { gln: 'row' }, visible: { gln: false } });
    expect(readFieldLayout(savedFieldLayout(moved))).toEqual(moved);
  });
});
