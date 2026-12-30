import React from 'react';
import { View } from '@react-pdf/renderer';
import { Text } from './PdfText';
import { sectionFont, sectionTitleFont } from './pdfFontSizes';
import { createPdfI18n, translateField, type PdfI18n } from './pdfI18n';
import type { LayoutField } from '../fieldLayout';

interface PdfAdditionalInfoProps {
  /** Jadval tepasida chiqadigan maydonlar (`documentFields().top`) */
  fields: LayoutField[];
  scale?: number;
  /** Qo'lda belgilangan shrift (pt); berilmasa masshtabdan hisoblanadi */
  fontSize?: number;
  /** Hujjat tili (qarang: `pdfI18n.ts`); berilmasa ruscha */
  i18n?: PdfI18n;
}

/** Nomlar ustunining eni, shriftga nisbatan (9pt da 126pt): uzun nom (GLN) bo'lsa kengroq, u 3 qatorga bo'linib ketmasin */
const labelWidthEm = (labels: string[]): number => (labels.some((label) => label.length > 26) ? 18 : 14);

/**
 * Tovarlar jadvali tepasidagi ro'yxat: nomlar chapda, qiymatlar bitta chiziqdan boshlanadi, qatorlar
 * orasida ingichka chiziq. Pastdagi kataklar — `PdfGoodsInfo`.
 */
export const PdfAdditionalInfo: React.FC<PdfAdditionalInfoProps> = ({ fields, scale = 1, fontSize, i18n = createPdfI18n() }) => {
  const sc = (v: number) => Math.round(v * scale);
  if (fields.length === 0) return null;
  const font = sectionFont(fontSize, 9, scale);
  // Matn `renderFittedInvoicePdf` da bir joyda normallashtiriladi (pdfFit.tsx)
  const rows = fields.map((field) => ({ key: field.key, ...translateField(i18n, field) }));
  const labelWidth = font * labelWidthEm(rows.map((row) => row.label));

  return (
    <View style={{ marginTop: sc(6), paddingBottom: sc(4) }}>
      <Text style={{ fontSize: sectionTitleFont(fontSize, 10, scale), fontWeight: 'bold', marginBottom: sc(4), color: '#1f2937' }}>
        {i18n.L.additionalInfoTitle}
      </Text>

      {rows.map(({ key, label, value }) => (
        <View
          key={key}
          wrap={false}
          style={{ flexDirection: 'row', paddingVertical: sc(2), borderTopWidth: 0.75, borderTopColor: '#d1d5db', fontSize: font, lineHeight: 1.4 }}
        >
          <Text style={{ width: labelWidth, paddingRight: sc(8), color: '#4b5563' }}>{label}</Text>
          <Text style={{ flex: 1, fontWeight: 'bold' }}>{value}</Text>
        </View>
      ))}
    </View>
  );
};
