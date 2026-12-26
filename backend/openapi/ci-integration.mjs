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

const result = spawnSync(
  process.execPath,
  [path.join(path.dirname(fileURLToPath(import.meta.url)), 'run-agreements-tests.mjs')],
  { stdio: 'inherit', env: { ...process.env, TOKEN: accessToken, CLIENT_ID: String(clientId), BASE_URL: baseUrl } },
);
process.exit(result.status ?? 1);
