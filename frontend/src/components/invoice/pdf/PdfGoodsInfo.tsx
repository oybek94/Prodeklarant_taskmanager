import React from 'react';
import { Text, View } from '@react-pdf/renderer';
import { sectionFont } from './pdfFontSizes';
import { scaleFont } from './pdfScale';
import { goodsFieldOrder, goodsInfoRows } from './pdfGoodsFields';
import { createPdfI18n, type PdfI18n } from './pdfI18n';

interface PdfGoodsInfoProps {
  form: { harvestYear?: string };
  customFields: { id: string; label: string; value: string }[];
  isAdditionalInfoVisible: (key: string) => boolean;
  additionalFieldsOrder?: string[];
  scale?: number;
  /** Qo'lda belgilangan shrift (pt); berilmasa masshtabdan hisoblanadi */
  fontSize?: number;
  /** Hujjat tili (qarang: `pdfI18n.ts`); berilmasa ruscha */
  i18n?: PdfI18n;
}

const BORDER = '#9ca3af';

/**
 * Tovarlar jadvali ostidagi kataklar: Урожай, Калибр, Квант...
 *
 * O'lchamlar qo'shnilaridan olingan: nomi — "Сумма прописью" kabi (7pt), qiymati
 * — hujjat matni kabi (9pt), ramka — Примечания ramkasi kabi.
 */
export const PdfGoodsInfo: React.FC<PdfGoodsInfoProps> = ({
  form, customFields, isAdditionalInfoVisible, additionalFieldsOrder, scale = 1, fontSize, i18n,
}) => {
  const sc = (v: number) => Math.round(v * scale);
  const { L, t } = i18n ?? createPdfI18n();

  const cells = goodsFieldOrder(customFields, additionalFieldsOrder)
    .filter((key) => isAdditionalInfoVisible(key))
    .map((key) => {
      const field = customFields.find((f) => `custom_${f.id}` === key);
      return field
        ? { key, label: t(`custom_label_${field.id}`, field.label), value: field.value ? t(`custom_value_${field.id}`, String(field.value)) : '' }
        : { key, label: L.harvestYear, value: form.harvestYear ? t('harvestYear', String(form.harvestYear)) : '' };
    })
    .filter((cell) => cell.value);
  if (cells.length === 0) return null;

  const valueFont = sectionFont(fontSize, 9, scale);
  const labelFont = Math.min(valueFont, scaleFont(7, scale));

  return (
    <View style={{ marginTop: sc(4), borderWidth: 1, borderColor: BORDER, borderRadius: 4 }} wrap={false}>
      {goodsInfoRows(cells).map((row, rowIndex) => (
        <View key={row[0].key} style={{ flexDirection: 'row', borderTopWidth: rowIndex > 0 ? 1 : 0, borderTopColor: BORDER }}>
          {row.map((cell, index) => (
            <View
              key={cell.key}
              style={{
                flex: 1,
                paddingVertical: sc(4),
                paddingHorizontal: sc(8),
                borderLeftWidth: index > 0 ? 1 : 0,
                borderLeftColor: BORDER,
              }}
            >
              <Text style={{ fontSize: labelFont, color: '#4b5563', marginBottom: sc(1) }}>{cell.label}</Text>
              <Text style={{ fontSize: valueFont, fontWeight: 'bold' }}>{cell.value}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
};
