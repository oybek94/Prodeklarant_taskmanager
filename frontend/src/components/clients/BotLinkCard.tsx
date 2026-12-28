import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import { DANGER_BUTTON, SECONDARY } from '../common/ui';
import { CopyIconButton } from '../CopyIconButton';
import ConnectionCard, { SecretBox } from './ConnectionCard';
import { useConnection } from './useConnection';

interface BotLinkStatus { linked: boolean; code: string | null; codeExpiresAt: string | null }

const formatExpiry = (iso: string): string =>
  new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Mijozning Telegram guruhini yuk ma'lumotlari botiga ulash (faqat ADMIN). Kod bir martalik, 24 soat amal qiladi. */
export default function BotLinkCard({ clientId }: { clientId: number }) {
  const url = `/clients/${clientId}/bot-link`;
  const { data: status, state, busy, run, retry } = useConnection<BotLinkStatus>(url);

  const disconnect = async () => {
    if (!(await confirmAction({ title: 'Telegram guruh uzilsinmi?', message: "Mijoz guruhdan yuk ma'lumotlarini kirita olmay qoladi.", confirmLabel: 'Guruhni uzish' }))) return;
    await run(() => apiClient.delete(url), 'Guruh uzilmadi', 'Guruh uzildi');
  };

  return (
    <ConnectionCard
      title="Telegram guruh (yuk ma'lumotlari boti)"
      icon="solar:chat-round-dots-bold-duotone"
      state={state}
      onRetry={retry}
      status={status?.linked ? 'Guruh ulangan' : 'Guruh ulanmagan'}
      actions={(
        <>
          <button type="button" disabled={busy} onClick={() => run(() => apiClient.post(url), "Kod yaratib bo'lmadi")} className={SECONDARY}>
            {status?.code ? 'Yangi kod yaratish' : status?.linked ? 'Boshqa guruhga ulash (kod)' : 'Ulash kodini olish'}
          </button>
          {status?.linked && <button type="button" disabled={busy} onClick={disconnect} className={DANGER_BUTTON}>Guruhni uzish</button>}
        </>
      )}
    >
      {status?.code && status.codeExpiresAt && (
        <SecretBox message={`Botni mijozning guruhiga qo'shing va guruhga quyidagini yozing. Kod bir marta ishlaydi, ${formatExpiry(status.codeExpiresAt)} gacha amal qiladi.`}>
          <div className="flex items-center gap-2">
            <code className="font-mono text-base font-semibold tracking-wide break-all">/ulash {status.code}</code>
            <CopyIconButton textToCopy={`/ulash ${status.code}`} toastMessage="Buyruq nusxalandi" />
          </div>
        </SecretBox>
      )}
    </ConnectionCard>
  );
}
