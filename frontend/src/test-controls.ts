/** Testlar uchun: ekran o'quvchi maydon va tugmalarni qanday nomlashini hisoblaydi. */

const visibleText = (node: Element | null): string => {
  if (!node) return '';
  const copy = node.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"], input, select, textarea').forEach((el) => el.remove());
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
};

export const controlName = (el: Element): string => {
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) return labelledBy.split(' ').map((id) => visibleText(document.getElementById(id))).join(' ').trim();
  const label = el.getAttribute('aria-label')?.trim();
  if (label) return label;
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
    // placeholder va title hisobga olinmaydi: birinchisi yozilgach yo'qoladi, ikkinchisi odatda izoh
    return [...(el.labels ?? [])].map(visibleText).join(' ').trim();
  }
  return visibleText(el) || (el.getAttribute('title') ?? '').trim();
};

/** Nomsiz maydon va tugmalar (HTML parchasi bilan: qaysi biri ekani ko'rinsin) */
export const unnamedControls = (root: ParentNode = document): string[] =>
  [...root.querySelectorAll('input:not([type="hidden"]), select, textarea, button, a[href], summary')]
    .filter((el) => !el.closest('[aria-hidden="true"]') && controlName(el) === '')
    .map((el) => el.outerHTML.slice(0, 160));
