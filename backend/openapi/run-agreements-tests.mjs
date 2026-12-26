#!/usr/bin/env node

import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import { PrismaClient } from '@prisma/client';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

// O'qish: TOKEN, CLIENT_ID, BASE_URL (ixtiyoriy) muhit o'zgaruvchilardan
const token = process.env.TOKEN;
const clientId = process.env.CLIENT_ID;
const baseUrl = process.env.BASE_URL || 'http://localhost:3001/api';

// Tekshirish: TOKEN va CLIENT_ID kerak
if (!token || !clientId) {
  console.error('❌ Xato: TOKEN va CLIENT_ID talab qilinadi.');
  console.error('');
  console.error('Ishlatish:');
  console.error('  TOKEN=<accessToken> CLIENT_ID=<mijozId> npm run test:integration:agreements');
  console.error('');
  console.error('Token qanday olish:');
  console.error('  1. Prodeklarant tizimiga login qiling');
  console.error('  2. Brauzer konsolidan talab qo\'ling:');
  console.error('     const token = localStorage.getItem("accessToken"); console.log(token)');
  console.error('  3. Natijani TOKEN sifatida o\'rnating');
  console.error('');
  console.error('CLIENT_ID (mavjud mijoz ID):');
  console.error('  Bazada mavjud boʻlgan "Client" jadvalidagi id qiymatini ishlating');
  console.error('');
  process.exit(1);
}

// Newman bilan testni ishga tushirish
// Eslatma: agreementId va agreementNumber ni o'z ichiga olmang!
// Ular koleksiya testlari tomonidan pm.collectionVariables.set() orqali o'rnatiladi.
// Agar ularni muhit o'zgaruvchilari sifatida e'lon qilsak, Newman'da muhit qiymatlari
// koleksiya qiymatlarini ko'lib chiqadi va bo'sh qiymatlar testni buzadi.
// Newman alohida papkada (openapi/newman, o'z lock fayli bilan) turadi — `npm run newman:install`.
// Muhitdan faqat zarur o'zgaruvchilar beriladi: DATABASE_URL va boshqa kalitlar unga o'tmasin.
// Token buyruq qatorida ko'rinmasin — vaqtinchalik muhit fayli orqali beriladi.
const newmanEnv = Object.fromEntries(
  ['PATH', 'Path', 'HOME', 'USERPROFILE', 'TEMP', 'TMP', 'SystemRoot']
    .filter((name) => process.env[name] !== undefined)
    .map((name) => [name, process.env[name]])
);
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'newman-'));
let testsFailed = true;
try {
  fs.writeFileSync(path.join(tempDir, 'environment.json'), JSON.stringify({
    name: 'service-agreements',
    values: [
      { key: 'baseUrl', value: baseUrl, type: 'string', enabled: true },
      { key: 'token', value: token, type: 'string', enabled: true },
      { key: 'clientId', value: clientId, type: 'string', enabled: true }
    ]
  }), { mode: 0o600 });
  fs.copyFileSync(path.join(__dirname, 'service-agreements-postman-collection.json'), path.join(tempDir, 'collection.json'));

  const result = spawnSync(
    process.execPath,
    [
      path.join(__dirname, 'newman/node_modules/newman/bin/newman.js'),
      'run', 'collection.json', '-e', 'environment.json', '--delay-request', '50', '--reporters', 'cli'
    ],
    { cwd: tempDir, stdio: 'inherit', env: newmanEnv }
  );
  if (result.error) console.error('Newman xatosi:', result.error.message);
  testsFailed = result.status !== 0;
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}

// Tozalash: bu test paketi jonli bazaga qarshi ishga tushgan uchun, test yozuvlarini
// o'chirib tashlash majburiy. Mos keladigan yozuvlarni customerName va customerInn orqali
// aniqlik bilan tanlash (boshqa hech qanday maydonni bermang, faqat ushbu ikkita).
// Tozalash muvaffaqiyat yoki muvaffaqiyatsizlikdan qat'i nazar bajarilishi kerak.
try {
  const deleted = await prisma.serviceAgreement.deleteMany({
    where: {
      AND: [
        { customerName: 'NEWMAN TEST MCHJ' },
        { customerInn: '305999111' }
      ]
    }
  });

  if (deleted.count > 0) {
    console.log(`\n✓ Tozalash: ${deleted.count} ta test yozuvi o'chirildi`);
  } else {
    console.log(`\n⚠ Tozalash: test yozuvlari topilmadi (ehtimol identifikatorlar o'zgargan)`);
  }
} catch (cleanupErr) {
  console.error('\n❌ Tozalash xatosi:', cleanupErr.message);
  testsFailed = true;
} finally {
  await prisma.$disconnect();
}

// Newman-ning chiqish kodini tarqatish (CI uchun muhim)
process.exit(testsFailed ? 1 : 0);
