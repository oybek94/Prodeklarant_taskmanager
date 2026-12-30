import React from 'react';
import { View } from '@react-pdf/renderer';
import { Text } from './PdfText';
import { sectionFont } from './pdfFontSizes';
import { scaleFont } from './pdfScale';
import { cellWidth, goodsInfoRows, type LayoutField } from '../fieldLayout';
import { createPdfI18n, translateField, type PdfI18n } from './pdfI18n';

interface PdfGoodsInfoProps {
  /** Jadval ostida chiqadigan maydonlar (`documentFields().cells`) */
  fields: LayoutField[];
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
export const PdfGoodsInfo: React.FC<PdfGoodsInfoProps> = ({ fields, scale = 1, fontSize, i18n = createPdfI18n() }) => {
  const sc = (v: number) => Math.round(v * scale);
  if (fields.length === 0) return null;
  const cells = fields.map((field) => ({ ...field, ...translateField(i18n, field) }));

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
                width: cellWidth(cell, row),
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
