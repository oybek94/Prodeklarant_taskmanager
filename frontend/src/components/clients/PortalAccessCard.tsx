import { useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import { DANGER_BUTTON, LINK, MUTED, SECONDARY } from '../common/ui';
import { CopyIconButton } from '../CopyIconButton';
import ConnectionCard, { SecretBox } from './ConnectionCard';
import { useConnection } from './useConnection';

const PORTAL_URL = 'https://my.prodeklarant.uz';

interface Access { login: string | null; loginValid: boolean; hasPassword: boolean }
interface Issued { login: string; password: string }

/** Mijozga my.prodeklarant.uz kirishini berish (faqat ADMIN). Parol faqat yaratilgan paytda ko'rinadi. */
export default function PortalAccessCard({ clientId }: { clientId: number }) {
  const url = `/clients/${clientId}/portal-access`;
  const { data: access, state, busy, run, retry } = useConnection<Access>(url);
  const [issued, setIssued] = useState<Issued | null>(null);

  const create = async () => {
    if (access?.hasPassword && !(await confirmAction({
      title: 'Yangi parol yaratilsinmi?',
      message: "Eski parol darhol ishlamay qoladi, mijoz hozir kirgan bo'lsa tizimdan chiqib ketadi.",
      confirmLabel: 'Yangi parol yaratish',
    }))) return;
    await run(async () => setIssued((await apiClient.post<Issued>(url)).data), "Parol yaratib bo'lmadi");
  };

  const revoke = async () => {
    if (!(await confirmAction({ title: "Portalga kirish o'chirilsinmi?", message: 'Mijoz kabinetiga kira olmay qoladi. Keyin yangi parol bersa bo\'ladi.', confirmLabel: "Kirishni o'chirish" }))) return;
    if (await run(() => apiClient.delete(url), "Kirish o'chirilmadi", "Portalga kirish o'chirildi")) setIssued(null);
  };

  const copyMessage = () => {
    if (!issued) return;
    void navigator.clipboard.writeText(`Prodeklarant shaxsiy kabineti: ${PORTAL_URL}\nLogin: ${issued.login}\nParol: ${issued.password}`);
    toast.success('Xabar nusxalandi');
  };

  return (
    <ConnectionCard
      title="Mijoz portali"
      icon="solar:key-bold-duotone"
      state={state}
      onRetry={retry}
      status={<>{access?.hasPassword ? 'Kirish yoqilgan' : 'Kirish berilmagan'}: <a href={PORTAL_URL} target="_blank" rel="noopener noreferrer" className={`hover:underline ${LINK}`}>my.prodeklarant.uz</a></>}
      actions={(
        <>
          <button type="button" disabled={busy || !access?.loginValid} onClick={create} className={SECONDARY}>{access?.hasPassword ? 'Yangi parol yaratish' : 'Parol yaratish'}</button>
          {access?.hasPassword && <button type="button" disabled={busy} onClick={revoke} className={DANGER_BUTTON}>Kirishni o'chirish</button>}
        </>
      )}
    >
      {access && !access.loginValid && <p className="m-0 mt-3 text-sm">Login mijozning telefon raqami bo'ladi. Avval «Tahrirlash» orqali telefon raqamini to'ldiring.</p>}
      {issued && (
        <SecretBox message="Parol yaratildi. Uni faqat hozir ko'rasiz, mijozga yuboring.">
          <dl className="m-0 grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-2">
            <dt className={MUTED}>Login</dt>
            <dd className="m-0 font-mono font-semibold break-all">{issued.login}</dd>
            <dd className="m-0"><CopyIconButton textToCopy={issued.login} toastMessage="Login nusxalandi" /></dd>
            <dt className={MUTED}>Parol</dt>
            <dd className="m-0 font-mono text-base font-semibold tracking-wide break-all">{issued.password}</dd>
            <dd className="m-0"><CopyIconButton textToCopy={issued.password} toastMessage="Parol nusxalandi" /></dd>
          </dl>
          <button type="button" onClick={copyMessage} className={`${SECONDARY} mt-3`}>
            <Icon icon="solar:copy-bold-duotone" className="h-4 w-4" aria-hidden="true" />
            Xabarni nusxalash (Telegram/SMS uchun)
          </button>
        </SecretBox>
      )}
    </ConnectionCard>
  );
}
