/** Lidlar va Mijozlar sahifalaridagi umumiy ko'rinishlar: hamma qismi bitta rang to'plamida */
export const MUTED = 'text-[#5B6472] dark:text-gray-400';
export const LINK = 'text-[#004E98] dark:text-[#A9CEF5]';
export const DANGER = 'text-[#B42318] dark:text-red-400';
// Tor ekranda 16px: undan kichik bo'lsa iPhone maydonga bosilganda sahifani kattalashtirib yuboradi
export const FIELD = 'w-full h-11 px-3 text-base lg:text-sm rounded-xl border border-[#D5D9E0] dark:border-gray-700 bg-white dark:bg-gray-800 text-[#151A22] dark:text-gray-100 placeholder:text-[#5B6472] focus:outline-none focus:ring-2 focus:ring-[#004E98] dark:focus:ring-[#8FBFEA]';
/** Xatosi belgilanadigan forma maydoni va uning yorlig'i */
export const INPUT = `${FIELD} aria-invalid:border-[#B42318] disabled:bg-[#F4F6F9] disabled:text-[#5B6472]`;
export const FIELD_LABEL = 'text-sm font-medium text-[#151A22] dark:text-gray-300';
// Matn rangi alohida: ".dark [class~=dark:text-gray-100]" !important bo'lgani uchun qizil tugma qorong'i rejimda kulrang chiqardi
const BUTTON = 'inline-flex items-center justify-center gap-2 h-11 px-4 text-sm font-semibold rounded-xl border border-[#D5D9E0] dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-[#F4F6F9] dark:hover:bg-gray-700 transition-colors disabled:opacity-50';
export const SECONDARY = `${BUTTON} text-[#151A22] dark:text-gray-100`;
export const DANGER_BUTTON = `${BUTTON} ${DANGER}`;
export const PRIMARY = 'inline-flex items-center justify-center gap-1.5 h-11 px-4 text-sm font-semibold rounded-xl text-white bg-indigo-600 hover:bg-indigo-700 transition-colors disabled:opacity-60';
/** Faqat belgili tugma (qatordagi tahrirlash, o'chirish): aria-label va title shart */
export const ICON_BUTTON = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700 disabled:opacity-50';
export const CARD = 'rounded-2xl border border-[#E3E6EB] dark:border-gray-700 bg-white dark:bg-gray-800 p-4 sm:p-5';
/** Tanlanadigan tugma (bosqich tablari bilan bir xil): tanlangani to'liq bo'yaladi */
export const choice = (active: boolean): string => `inline-flex items-center justify-center gap-2 h-11 px-3.5 rounded-xl text-sm font-semibold border transition-colors ${active
  ? 'border-[#004E98] bg-[#004E98] text-[#FFFFFF] dark:border-[#1D6DBB] dark:bg-[#1D6DBB]'
  : 'border-[#D5D9E0] dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-[#F4F6F9] dark:hover:bg-gray-700'}`;
