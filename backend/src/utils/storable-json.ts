/** PostgreSQL jsonb qabul qilmaydigan belgilar: NUL va juftsiz surrogat (masalan emoji o'rtasidan kesilgan matn) */
const UNSTORABLE = /\u0000|\p{Surrogate}/gu;

export const storableText = (text: string): string => text.replace(UNSTORABLE, '\ufffd');

/** Kalit va qiymatlardagi barcha matnni bazaga yoziladigan ko'rinishga keltiradi; undefined, Date, Decimal — JSON qoidasi bo'yicha */
export const storableJson = (value: unknown): unknown => {
  const clean = (inner: unknown): unknown => {
    if (typeof inner === 'string') return storableText(inner);
    if (Array.isArray(inner)) return inner.map(clean);
    if (typeof inner !== 'object' || inner === null) return inner;
    return Object.fromEntries(Object.entries(inner).map(([key, item]) => [storableText(key), clean(item)]));
  };
  return clean(JSON.parse(JSON.stringify(value ?? null)));
};
