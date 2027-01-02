import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import type { Socket } from 'socket.io-client';
import type { Invoice } from '../components/invoices/types';
import { playNotificationSound } from '../utils/sound';

/** Serverdan keladigan hodisa: kim (actorId + ism) va qaysi invoys */
interface PeerEvent {
  taskId?: number;
  actorId?: number;
  invoiceNumber?: string;
  clientName?: string;
}
type StageEvent = PeerEvent & { stage?: { name?: string; status?: string }; updatedBy?: string };
type SavedEvent = PeerEvent & { isNew?: boolean; savedBy?: string };
type DeletedEvent = PeerEvent & { deletedBy?: string };
type UpdatedEvent = PeerEvent & { updatedBy?: string };

interface Options {
  socket: Pick<Socket, 'on' | 'off'> | null;
  userId: number | undefined;
  /** Ekrandagi qatorlar: hodisada invoys raqami bo'lmasa shulardan topiladi */
  invoices: Invoice[];
  refresh: () => void;
}

/**
 * Hamkasblar o'zgarishi: ro'yxat har doim yangilanadi. Xabar faqat kim va qaysi invoys ekani ma'lum
 * bo'lsa chiqadi, ovoz esa faqat e'tibor kerak bo'lganda: bosqich tayyor bo'ldi yoki yangi invoys keldi.
 */
export const useInvoiceSocket = ({ socket, userId, invoices, refresh }: Options) => {
  const latest = useRef({ userId, invoices, refresh });
  useEffect(() => { latest.current = { userId, invoices, refresh }; });

  useEffect(() => {
    if (!socket) return;

    /** Serverning `broadcastExcept` i hammaga yuboradi (boshqa tablar ham yangilansin), o'z ishi shu yerda ajratiladi */
    const announce = (event: PeerEvent, name: string | undefined, action: string, sound = false) => {
      latest.current.refresh();
      if (event.actorId !== undefined && event.actorId === latest.current.userId) return;
      const row = latest.current.invoices.find(({ taskId }) => taskId === event.taskId);
      const number = event.invoiceNumber ?? row?.invoiceNumber;
      if (!number) return;
      const client = event.clientName ?? row?.client?.name;
      if (sound) playNotificationSound();
      toast(`${name ?? 'Hamkasbingiz'} ${action} · №${number}${client ? `, ${client}` : ''}`);
    };

    const onStage = (event: StageEvent) => {
      const ready = event.stage?.status === 'TAYYOR';
      announce(event, event.updatedBy, `«${event.stage?.name ?? 'Jarayon'}» bosqichini ${ready ? 'tayyor qildi' : 'qaytardi'}`, ready);
    };
    const onSaved = (event: SavedEvent) => announce(event, event.savedBy, event.isNew ? 'yangi invoys ochdi' : 'invoysni saqladi', event.isNew);
    const onInvoiceDeleted = (event: DeletedEvent) => announce(event, event.deletedBy, "invoysni o'chirdi");
    const onTaskDeleted = (event: DeletedEvent) => announce(event, event.deletedBy, "vazifani o'chirdi");
    const onTaskUpdated = (event: UpdatedEvent) => announce(event, event.updatedBy, "vazifa ma'lumotlarini o'zgartirdi");
    // Yangi vazifaning invoysi ham alohida xabar qilinadi ("yangi invoys ochdi"): ikki marta aytilmaydi
    const onSilent = () => latest.current.refresh();

    const handlers = {
      'task:created': onSilent,
      'task:errorUpdated': onSilent,
      'task:updated': onTaskUpdated,
      'task:deleted': onTaskDeleted,
      'task:stageUpdated': onStage,
      'invoice:saved': onSaved,
      'invoice:deleted': onInvoiceDeleted,
    };
    Object.entries(handlers).forEach(([name, handler]) => socket.on(name, handler));
    return () => Object.entries(handlers).forEach(([name, handler]) => { socket.off(name, handler); });
  }, [socket]);
};
