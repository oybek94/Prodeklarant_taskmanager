import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { staffBranchRoom } from './branch-rooms';

/** Xodim brauzeridan keladigan xabarlar juda kichik — kattasi ulanishni uzadi */
export const SOCKET_MAX_MESSAGE_BYTES = 16 * 1024;

// Oddiy ishda sahifa almashtirish sekundiga 1-2 xabar beradi. Ortiqchasi tashlanadi,
// to'xtovsiz yuborayotgan ulanish esa uziladi (har xabar hamma xodimga tarqatiladi).
const BURST = 30;
const REFILL_PER_SECOND = 5;
const MAX_DROPPED = 200;

const pageViewSchema = z.object({ page: z.string().max(300) });
const invoiceEditingSchema = z.object({ invoiceId: z.number().int().positive() });

/**
 * Xodim socketining barcha hodisalari. Socket.IO ishlovchidagi xatoni ushlamaydi: u
 * `uncaughtException` ga aylanib butun backendni o'chirardi. Shuning uchun har bir ishlovchi
 * `safely` ichida, kelgan ma'lumot esa Zod bilan tekshiriladi (noto'g'risi e'tiborsiz qoldiriladi).
 */
export function registerStaffSocketEvents(io: Server, socket: Socket): void {
  const user = socket.data.user;
  void socket.join(staffBranchRoom(user));

  const safely = (event: string, handler: () => void): void => {
    try {
      handler();
    } catch (error) {
      console.error(`[Socket] "${event}" xatosi (user ${user?.id}):`, error);
    }
  };

  const leaveInvoice = (): void => {
    const invoiceId = socket.data.editingInvoiceId;
    socket.data.editingInvoiceId = undefined;
    if (invoiceId) {
      socket.broadcast.emit('invoice:editingLeft', { invoiceId, editor: { id: user.id, name: user.name } });
    }
  };

  let tokens = BURST;
  let refilledAt = Date.now();
  let dropped = 0;
  socket.use((_packet, next) => {
    const now = Date.now();
    tokens = Math.min(BURST, tokens + ((now - refilledAt) / 1000) * REFILL_PER_SECOND);
    refilledAt = now;
    if (tokens >= 1) {
      tokens -= 1;
      dropped = 0;
      return next();
    }
    dropped += 1;
    if (dropped === MAX_DROPPED) {
      console.warn(`[Socket] Juda ko'p xabar, ulanish uzildi (user ${user?.id})`);
      socket.disconnect(true);
    }
  });

  socket.on('page:view', (data: unknown) => safely('page:view', () => {
    const parsed = pageViewSchema.safeParse(data);
    if (!parsed.success) return;
    socket.data.currentPage = parsed.data.page;
    broadcastPresence(io);
  }));

  // Invoice tahrirlash boshlanishi
  socket.on('invoice:editing', (data: unknown) => safely('invoice:editing', () => {
    const parsed = invoiceEditingSchema.safeParse(data);
    if (!parsed.success) return;
    const { invoiceId } = parsed.data;
    socket.data.editingInvoiceId = invoiceId;

    // Tekshirish: boshqa kim shu invoysni tahrirlayapti?
    const editors: { id: number; name: string }[] = [];
    for (const [, s] of io.sockets.sockets) {
      if (s.id !== socket.id && s.data.editingInvoiceId === invoiceId && s.data.user) {
        editors.push({ id: s.data.user.id, name: s.data.user.name });
      }
    }
    if (editors.length > 0) socket.emit('invoice:editingConflict', { invoiceId, editors });
    socket.broadcast.emit('invoice:editingBy', { invoiceId, editor: { id: user.id, name: user.name } });
  }));

  socket.on('invoice:editingDone', () => safely('invoice:editingDone', leaveInvoice));

  socket.on('disconnect', () => safely('disconnect', () => {
    console.log(`🔌 Socket disconnected: ${user.name} (id: ${user.id})`);
    leaveInvoice();
    broadcastPresence(io);
  }));

  safely('connection', () => broadcastPresence(io));
}

/** Online foydalanuvchilar ro'yxatini barcha ulanganlarga yuborish */
function broadcastPresence(io: Server): void {
  const onlineUsers: { id: number; name: string; role: string; page?: string }[] = [];
  const seen = new Set<number>();
  for (const [, socket] of io.sockets.sockets) {
    const u = socket.data.user;
    if (!u || seen.has(u.id)) continue;
    seen.add(u.id);
    onlineUsers.push({ id: u.id, name: u.name, role: u.role, page: socket.data.currentPage || undefined });
  }
  io.emit('presence:update', onlineUsers);
}
