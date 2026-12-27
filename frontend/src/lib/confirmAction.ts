/** Tasdiqlash oynasi: brauzerning confirm() o'rniga. Oynani App'dagi ConfirmHost chizadi. */
export interface ConfirmRequest {
  /** Savolning o'zi: "Shartnoma o'chirilsinmi?" */
  title: string;
  /** Oqibati: nima yo'qoladi, nima saqlanib qoladi */
  message?: string;
  /** Tugmada amalning nomi turadi ("O'chirish"), "OK" emas */
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  /** Tanlov yo'q, faqat o'qib davom etish kerak bo'lgan natija */
  hideCancel?: boolean;
}

type ConfirmHandler = (request: ConfirmRequest) => Promise<boolean>;

let handler: ConfirmHandler | null = null;

export const setConfirmHandler = (next: ConfirmHandler | null): void => {
  handler = next;
};

/** Foydalanuvchi rozi bo'lsa true. Oyna o'rnatilmagan bo'lsa — false: amal so'ralmasdan bajarilmaydi. */
export const confirmAction = (request: ConfirmRequest): Promise<boolean> =>
  handler ? handler(request) : Promise.resolve(false);
