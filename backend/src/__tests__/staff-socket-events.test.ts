import { createServer, type Server as HttpServer } from 'http';
import type { AddressInfo } from 'net';
import { Server } from 'socket.io';
import WebSocket from 'ws';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerStaffSocketEvents, SOCKET_MAX_MESSAGE_BYTES } from '../utils/staff-socket-events';

type Received = [event: string, data: any];

let http: HttpServer;
let io: Server;
let nextUserId = 1;
const uncaught = vi.fn();

/** Socket.IO protokolini to'g'ridan yuboradi — brauzer kutubxonasi noto'g'ri xabarni yubora olmasligi mumkin */
async function connect() {
  const ws = new WebSocket(`ws://127.0.0.1:${(http.address() as AddressInfo).port}/socket.io/?EIO=4&transport=websocket`);
  const received: Received[] = [];
  let closed = false;
  ws.on('close', () => { closed = true; });
  ws.on('error', () => undefined);
  await new Promise<void>((resolve) => {
    ws.on('message', (raw: Buffer) => {
      const text = raw.toString();
      if (text.startsWith('0')) ws.send('40');
      else if (text.startsWith('40')) resolve();
      else if (text.startsWith('42')) received.push(JSON.parse(text.slice(2)));
    });
  });
  return {
    received,
    isClosed: () => closed,
    close: () => ws.close(),
    send: (...packet: unknown[]) => ws.send(`42${JSON.stringify(packet)}`),
    of: (event: string) => received.filter(([name]) => name === event).map(([, data]) => data),
    last: (event: string) => received.filter(([name]) => name === event).map(([, data]) => data).pop(),
  };
}

beforeEach(async () => {
  nextUserId = 1;
  uncaught.mockClear();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  http = createServer();
  io = new Server(http, { maxHttpBufferSize: SOCKET_MAX_MESSAGE_BYTES });
  io.use((socket, next) => {
    const id = nextUserId++;
    socket.data.user = { id, name: `Xodim ${id}`, role: 'DEKLARANT' };
    next();
  });
  io.on('connection', (socket) => registerStaffSocketEvents(io, socket));
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  process.on('uncaughtException', uncaught);
});

afterEach(async () => {
  process.off('uncaughtException', uncaught);
  await io.close();
  vi.restoreAllMocks();
});

describe('xodim socket xabarlari', () => {
  it.each(['page:view', 'invoice:editing', 'invoice:editingDone'])("%s: bo'sh yoki noto'g'ri ma'lumot backendni qulatmaydi", async (event) => {
    const client = await connect();
    client.send(event);
    for (const bad of [null, 5, 'matn', [], {}, { page: 7, invoiceId: '7' }, { page: { a: 1 }, invoiceId: -1 }]) client.send(event, bad);
    client.send('page:view', { page: '/tirik' });

    await vi.waitFor(() => expect(client.last('presence:update')).toMatchObject([{ id: 1, page: '/tirik' }]));
    expect(uncaught).not.toHaveBeenCalled();
    expect(client.isClosed()).toBe(false);
  });

  it("bir invoysni ikki xodim ochsa ogohlantiradi, chiqib ketganini ham bildiradi", async () => {
    const first = await connect();
    const second = await connect();
    first.send('invoice:editing', { invoiceId: 7 });
    await vi.waitFor(() => expect(second.of('invoice:editingBy')).toEqual([{ invoiceId: 7, editor: { id: 1, name: 'Xodim 1' } }]));

    second.send('invoice:editing', { invoiceId: 7 });
    await vi.waitFor(() => expect(second.of('invoice:editingConflict')).toEqual([{ invoiceId: 7, editors: [{ id: 1, name: 'Xodim 1' }] }]));

    second.close();
    await vi.waitFor(() => expect(first.of('invoice:editingLeft')).toEqual([{ invoiceId: 7, editor: { id: 2, name: 'Xodim 2' } }]));
    await vi.waitFor(() => expect(first.last('presence:update')).toHaveLength(1));
  });

  it("to'xtovsiz xabar yuborgan ulanish uziladi, boshqalar ishlayveradi", async () => {
    const spammer = await connect();
    const other = await connect();
    for (let i = 0; i < 400; i++) spammer.send('page:view', { page: `/${i}` });
    await vi.waitFor(() => expect(spammer.isClosed()).toBe(true));
    expect(other.of('presence:update').length).toBeLessThan(60);

    other.send('page:view', { page: '/ish' });
    await vi.waitFor(() => expect(other.last('presence:update')).toMatchObject([{ id: 2, page: '/ish' }]));
  });

  it("juda katta xabar qabul qilinmaydi", async () => {
    const client = await connect();
    client.send('page:view', { page: 'x'.repeat(SOCKET_MAX_MESSAGE_BYTES) });
    await vi.waitFor(() => expect(client.isClosed()).toBe(true));
    expect(uncaught).not.toHaveBeenCalled();
  });
});
