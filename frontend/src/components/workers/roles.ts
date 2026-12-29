/** Xodim rollari: ro'yxat, forma va profil bitta manbadan */
export const ROLE_META: Record<string, { label: string; chip: string }> = {
  DEKLARANT: { label: 'Deklarant', chip: 'bg-teal-100 text-teal-900 dark:bg-teal-500/15 dark:text-teal-300' },
  SELLER: { label: 'Sotuvchi', chip: 'bg-pink-100 text-pink-900 dark:bg-pink-500/15 dark:text-pink-300' },
  CERTIFICATE_WORKER: { label: 'Sertifikat xodimi', chip: 'bg-sky-100 text-sky-900 dark:bg-sky-500/15 dark:text-sky-300' },
  MANAGER: { label: 'Menejer', chip: 'bg-orange-100 text-orange-900 dark:bg-orange-500/15 dark:text-orange-300' },
  ADMIN: { label: 'Admin', chip: 'bg-purple-100 text-purple-900 dark:bg-purple-500/15 dark:text-purple-300' },
};

export const roleLabel = (role: string): string => ROLE_META[role]?.label ?? role;

export const initials = (name: string): string =>
  name.split(' ').filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
