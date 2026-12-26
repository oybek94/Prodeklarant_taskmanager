/** axios interceptor (React'dan tashqarida) bilan parol oynasi orasidagi ko'prik */
type PromptHandler = (error: string) => Promise<string | null>;

let handler: PromptHandler | null = null;

export const setPasswordPromptHandler = (next: PromptHandler | null): void => {
  handler = next;
};

/** Xodim kiritgan parol; bekor qilinsa yoki oyna yo'q bo'lsa — null */
export const requestPassword = (error: string): Promise<string | null> =>
  handler ? handler(error) : Promise.resolve(null);
