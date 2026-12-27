// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { controlName, unnamedControls } from '../../test-controls';
import BXMModal from '../tasks/BxmModal';
import { AddFieldModal } from './AddFieldModal';
import { CargoImportModal } from './CargoImportModal';
import { FssRegionModal } from './FssRegionModal';
import { PdfFontSizeModal } from './PdfFontSizeModal';
import type { CargoPreviewRow } from './useCargoImport';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
const render = (node: React.ReactNode) => act(async () => root.render(node));
const noop = () => {};

const cargo = (rows: CargoPreviewRow[]) => h(CargoImportModal, {
  text: '', setText: noop, loading: false, rows, selectedKeys: new Set(rows.map((r) => r.key)), toggleKey: noop, toggleAll: noop,
  edits: Object.fromEntries(rows.map((r) => [r.key, 'xato'])), editValue: noop, revertValue: noop, hasInvalidEdits: false, analyze: noop, applyCargo: noop, onClose: noop,
});
const row = (key: string, label: string, input?: string) => ({ key, label, newValue: '1', currentValue: '', input }) as unknown as CargoPreviewRow;

describe('invoys oynalarida nomsiz maydon va tugma yo‘q', () => {
  it("Matndan to'ldirish: matn maydoni va topilgan har bir qiymat", async () => {
    await render(cargo([]));
    expect(unnamedControls()).toEqual([]);
    await render(cargo([row('n', 'Netto', 'number'), row('v', 'Valyuta', 'currency'), row('i', 'Izoh', 'multiline'), row('s', 'Sana', 'date')]));
    expect(unnamedControls()).toEqual([]);
    const number = document.querySelector('input[inputmode="decimal"]')!;
    expect(controlName(number)).toBe('Netto');
    // Noto'g'ri qiymat faqat rang bilan emas, sababi bilan bog'langan
    expect(number.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(number.getAttribute('aria-describedby')!)?.textContent).toBeTruthy();
  });

  it('BXM, tuman, PDF shrifti, yangi maydon', async () => {
    await render(h(BXMModal, { show: true, bxmMultiplier: '1', setBxmMultiplier: noop, afterHoursDeclaration: false, setAfterHoursDeclaration: noop, formatBxmAmountInSum: () => '1', onConfirm: noop, onClose: noop }));
    expect(unnamedControls()).toEqual([]);
    await render(h(FssRegionModal, { regionCodes: [], regionCodesLoading: false, regionSearch: '', setRegionSearch: noop, currentRegionName: '', currentRegionInternalCode: '', onSelect: noop, onClose: noop, onReload: noop }));
    expect(unnamedControls()).toEqual([]);
    await render(h(PdfFontSizeModal, { pdfFontSizes: {}, setPdfFontSizes: noop, canEdit: true, onClose: noop }));
    expect(unnamedControls()).toEqual([]);
    await render(h(AddFieldModal, { newFieldLabel: '', setNewFieldLabel: noop, onClose: noop, onAdd: noop }));
    expect(unnamedControls()).toEqual([]);
  });
});
