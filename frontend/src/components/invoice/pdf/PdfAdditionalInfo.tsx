import React from 'react';
import { Text, View } from '@react-pdf/renderer';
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

/** Tovarlar jadvali tepasidagi ro'yxat; pastdagi kataklar — `PdfGoodsInfo` */
export const PdfAdditionalInfo: React.FC<PdfAdditionalInfoProps> = ({ fields, scale = 1, fontSize, i18n = createPdfI18n() }) => {
  const sc = (v: number) => Math.round(v * scale);
  if (fields.length === 0) return null;

  return (
    <View style={{ marginTop: sc(6), paddingBottom: sc(4) }}>
      <Text style={{ fontSize: sectionTitleFont(fontSize, 10, scale), fontWeight: 'bold', marginBottom: sc(2), color: '#1f2937' }}>
        {i18n.L.additionalInfoTitle}
      </Text>

      {fields.map((field) => {
        // Matn `renderFittedInvoicePdf` da bir joyda normallashtiriladi (pdfFit.tsx)
        const { label, value } = translateField(i18n, field);
        return (
          <Text
            key={field.key}
            style={{ fontSize: sectionFont(fontSize, 9, scale), marginBottom: sc(3), lineHeight: 1.4, color: '#000000', paddingLeft: sc(8) }}
          >
            <Text style={{ fontWeight: 'bold' }}>{label}: </Text>
            {value}
          </Text>
        );
      })}
    </View>
  );
};
