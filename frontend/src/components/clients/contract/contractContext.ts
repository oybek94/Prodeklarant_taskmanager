import { createContext, useContext } from 'react';
import type { ContractFormState, ContractImageKey } from '../contractForm';

export interface ContractFormApi {
  form: ContractFormState;
  change: (update: (prev: ContractFormState) => ContractFormState) => void;
  patch: (values: Partial<ContractFormState>) => void;
  /** Maydon ostida chiqadigan xato (saqlashga urinilgandan keyin) */
  errorOf: (key: string) => string | undefined;
  /** Yozilgan, lekin hali qo'shilmagan email: qadam almashsa ham yo'qolmaydi */
  emailDraft: string;
  setEmailDraft: (value: string) => void;
  /** Hozir yuklanayotganlar: rasm maydoni nomi yoki 'files' */
  uploading: readonly string[];
  uploadImage: (file: File, field: ContractImageKey) => void;
  uploadFiles: (files: File[]) => void;
}

export const ContractFormContext = createContext<ContractFormApi | null>(null);

export const useContractForm = (): ContractFormApi => {
  const api = useContext(ContractFormContext);
  if (!api) throw new Error('ContractFormContext topilmadi');
  return api;
};

/** Xatolar ro'yxatidagi tugma maydonni shu id bilan topadi */
export const fieldId = (key: string): string => `contract-${key}`;
