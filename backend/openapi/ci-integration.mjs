#!/usr/bin/env node

// CI uchun: bo'sh bazaga sinov xodimi va mijozini yozadi, tizimga kiradi va shartnomalar testini ishga tushiradi.
// Lokal .env jonli bazaga ulangan bo'lishi mumkin — shuning uchun faqat CI'da va faqat localhost bazasida ishlaydi.
import { spawnSync } from 'child_process';
import { randomBytes } from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const databaseUrl = process.env.DATABASE_URL;
if (process.env.GITHUB_ACTIONS !== 'true' || !databaseUrl || new URL(databaseUrl).hostname !== 'localhost') {
  console.error("❌ Bu skript faqat GitHub Actions'dagi vaqtinchalik bazada ishlaydi.");
  process.exit(1);
}

const { PrismaClient } = await import('@prisma/client');
const { default: bcrypt } = await import('bcryptjs');

const baseUrl = 'http://localhost:3001/api';
const phone = '+998900000001';
const password = randomBytes(16).toString('hex');

const login = (body) => fetch(`${baseUrl}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const expectStatus = (name, response, status) => {
  if (response.status !== status) throw new Error(`${name}: ${status} kutilgan edi, ${response.status} keldi`);
  console.log(`✓ ${name}: ${status}`);
};

const prisma = new PrismaClient();
let clientId;
try {
  await prisma.user.create({
    data: { name: 'CI Admin', email: 'ci@local.test', phone, role: 'ADMIN', passwordHash: await bcrypt.hash(password, 10) },
  });
  clientId = (await prisma.client.create({ data: { name: 'CI MIJOZ' } })).id;
} finally {
  await prisma.$disconnect();
}

expectStatus('tokensiz so\'rov rad etiladi', await fetch(`${baseUrl}/service-agreements`), 401);
expectStatus('noto\'g\'ri parol rad etiladi', await login({ phone, password: 'xato' }), 401);
const loggedIn = await login({ phone, password });
expectStatus('kirish', loggedIn, 200);
const { accessToken } = await loggedIn.json();

// Tranzaksiyalar: jamilar haqiqiy bazada hisoblanadi (kun, filtr, oy)
const api = async (name, url, body, method = body ? 'POST' : 'GET') => {
  const response = await fetch(`${baseUrl}${url}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  expectStatus(name, response, method === 'POST' ? 201 : 200);
  return response.json();
};
const expectJson = (name, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${name}: ${JSON.stringify(expected)} kutilgan edi, ${JSON.stringify(actual)} keldi`);
  console.log(`✓ ${name}`);
};
// Toshkent kuni: oy almashadigan kechada ham joriy oyga tushadi
const date = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
const payment = { currency: 'UZS', paymentMethod: 'CASH', date };
await api('kirim yozish', '/transactions', { ...payment, type: 'INCOME', amount: 1500.5, clientId });
await api('chiqim yozish', '/transactions', { ...payment, type: 'EXPENSE', amount: 200, expenseCategory: 'Ofis' });
const all = await api("tranzaksiyalar ro'yxati", '/transactions');
const sums = { income: 1500.5, expense: 200, salary: 0, skipped: 0 };
expectJson("oxirgi qo'shilgani tepada", all.data.map(({ type }) => type), ['EXPENSE', 'INCOME']);
expectJson('jami va kun jami', [all.totals, all.days], [sums, { [date]: sums }]);
const found = await api("mijoz nomi bo'yicha qidiruv", `/transactions?search=ci%20mijoz&startDate=${date}&endDate=${date}`);
expectJson('qidiruv jami', [found.total, found.totals.income, found.totals.expense], [1, 1500.5, 0]);
expectJson('kategoriyalar', await api('chiqim kategoriyalari', '/transactions/expense-categories'), ['Ofis']);
expectJson('sof foyda', (await api('oylik hisob', '/transactions/stats/monthly')).accounting.net, { current: 1300.5, previous: 0, change: null });

// Sozlamalar: yangi narxlar haqiqiy bazada
await api("BXM qo'shish", '/bxm', { amountUzs: 450000, amountUsd: 37, effectiveFrom: new Date(Date.now() - 1000).toISOString() });
expectJson('joriy BXM', Number((await api('BXM', '/bxm/current')).amountUzs), 450000);
await api("davlat to'lovi qo'shish", '/state-payments', { st1Payment: 1, fitoPayment: 2, fumigationPayment: 3, internalCertPayment: 4 });
expectJson("davlat to'lovi vazifalari", (await api("davlat to'lovlari", '/state-payments')).map(({ st1Payment, taskCount }) => [st1Payment, taskCount]), [[1, 0]]);
await api("hudud kodi qo'shish", '/region-codes', { name: 'CI', internalCode: '1', externalCode: '2' });
const branch = await api("filial qo'shish", '/branches', { name: 'CI filial', regionText: 'CI viloyati' });
await api('sertifikatchi tarifi', '/certifier-fee-config', { branchId: branch.id, st1Rate: 10 });
expectJson('filial tarifi', (await api('sertifikatchi tariflari', '/certifier-fee-config')).filter((item) => item.branch.id === branch.id).map(({ current, previous }) => [current.st1Rate, previous]), [[10, null]]);
// Yordam: tahrirlash savolning o'rnini o'zgartirmasin, tartib saqlansin, xodim savoli adminga yetib borsin
const faqIds = [];
for (const question of ['CI birinchi', 'CI ikkinchi']) faqIds.push((await api("savol qo'shish", '/faq', { question, answer: 'Javob', topic: '' })).id);
await api('savollar tartibi', '/faq/order', { ids: [...faqIds].reverse() }, 'PUT');
await api('savolni tahrirlash', `/faq/${faqIds[0]}`, { question: 'CI birinchi', answer: 'Yangi javob' }, 'PUT');
expectJson('savollar', (await api('savollar', '/faq')).map(({ id, answer, topic }) => [id, answer, topic]), [[faqIds[1], 'Javob', null], [faqIds[0], 'Yangi javob', null]]);
expectJson('savol yuborish', await api('savol yuborish', '/faq/questions', { question: 'Invoys raqami qayerda?' }), { sent: true });
// Profil: qolgan haq, davr ko'rsatkichlari va ro'yxatlar bo'sh bazada ham ochiladi
const { id: me } = await api('profil', '/auth/me');
const { currency, left, payments } = await api('qolgan haq', `/workers/${me}/balance`);
expectJson('yangi xodimda qarz yo\'q', [currency, left, payments], ['UZS', 0, []]);
expectJson('xodimlar ro\'yxatidagi haq', (await api('xodimlar', '/workers')).filter(({ id }) => id === me).map((w) => [w.left, w.salaryCurrency]), [[0, 'UZS']]);
const { tasks, stages, rows, days, errors } = await api('davrdagi ish', `/workers/${me}/work?period=week`);
expectJson('ish hali yo\'q', [tasks, stages, rows, days, errors], [0, 0, [], [], []]);
for (const list of ['earnings?period=year', 'stages', 'activity']) expectJson(`ro'yxat: ${list}`, await api(list, `/workers/${me}/${list}`), []);
expectJson('yillik maqsad', (await api('yillik maqsad', '/yearly-goal-config')).length, 1);

// Yil yakuni: fura, jarayon, qo'ng'iroq va yangi mijoz haqiqiy bazada sanaladi
const { year: storyYear, canStart, openedAt } = await api('yil yakuni', '/year-review');
const [worker, seller] = await (async () => {
  const db = new PrismaClient();
  try {
    const at = new Date(Date.UTC(storyYear, 5, 10, 6));
    const createUser = (name, role) => db.user.create({ data: { name, email: `${role.toLowerCase()}@local.test`, role, passwordHash: '-' } });
    const users = [await createUser('CI Deklarant', 'DEKLARANT'), await createUser('CI Sotuvchi', 'SELLER')];
    for (let i = 0; i < 12; i += 1) {
      await db.task.create({ data: { title: `CI ${i}`, clientId, branchId: branch.id, createdById: me, stages: { create: [1, 2].map((stageOrder) => ({ name: `B${stageOrder}`, stageOrder, status: 'TAYYOR', completedAt: at, assignedToId: users[0].id })) } } });
    }
    const lead = await db.lead.create({ data: { companyName: 'CI LID', stage: 'CLOSED_WON', assignedToId: users[1].id } });
    await db.leadActivity.createMany({ data: [...Array(11).fill('call'), 'stage_change'].map((type) => ({ leadId: lead.id, userId: users[1].id, type, createdAt: at })) });
    return users;
  } finally {
    await db.$disconnect();
  }
})();
const story = async ({ id }) => { const { total, details, bestDay, wonClients, team } = await api('istoriya', `/year-review/${id}`); return [total, details, bestDay?.count, wonClients, team]; };
expectJson('deklarant istoriyasi', await story(worker), [12, 24, 12, null, 12]);
expectJson('sotuvchi istoriyasi', await story(seller), [11, 1, 11, 1, 12]);
expectJson('rahmat saqlanadi', (await api('rahmat yozish', `/year-review/${worker.id}/thanks`, { thanks: ' Rahmat! ' }, 'PUT')).thanks, 'Rahmat!');
expectJson("yil yakuni ro'yxati", (await api("yil yakuni ro'yxati", '/year-review')).workers.map(({ name, total, thanks }) => [name, total, thanks]), [['CI Deklarant', 12, 'Rahmat!'], ['CI Sotuvchi', 11, null]]);
expectJson("maqsad hali yo'q", await api('maqsad', `/year-review/${worker.id}/goal`), null);
// Boshlash tugmasi: yil deklaranti haqiqiy bazada bir marta tanlanadi va istoriya ochiladi. 1–24-dekabrda hali bosib bo'lmaydi
expectJson('yil yakuni hali yopiq', [openedAt, await api('holati', '/year-review/status')], [null, { year: storyYear, open: false }]);
if (canStart) {
  expectJson('yil deklaranti', (await api('boshlash', '/year-review/start', undefined, 'POST')).star, 'CI Deklarant');
  expectJson('istoriya ochildi', await api('holati', '/year-review/status'), { year: storyYear, open: true });
  expectJson('medali istoriyasida', (await api('istoriya', `/year-review/${worker.id}`)).medals.map(({ type, period }) => [type, period]), [['YEAR_STAR', String(storyYear)]]);
  const again = await fetch(`${baseUrl}/year-review/start`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } });
  expectStatus('ikkinchi marta boshlanmaydi', again, 400);
}

const result = spawnSync(
  process.execPath,
  [path.join(path.dirname(fileURLToPath(import.meta.url)), 'run-agreements-tests.mjs')],
  { stdio: 'inherit', env: { ...process.env, TOKEN: accessToken, CLIENT_ID: String(clientId), BASE_URL: baseUrl } },
);
process.exit(result.status ?? 1);
