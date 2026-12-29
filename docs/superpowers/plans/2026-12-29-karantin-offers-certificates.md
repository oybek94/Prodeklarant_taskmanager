# Karantin oferta qoldig'i va ichki sertifikatlar — bajarish rejasi

**Goal:** kengaytma karantin saytidan o'qigan oferta qoldig'i botda, ichki sertifikat raqami Singlewindow arizasida chiqadi.

**Architecture:** `karantin-sync.js` (karantin sahifasi) → `chrome.storage.local` → `prodeklarant-sync.js` (Prodeklarant sahifasi) → `postMessage` → ilova → `POST /api/karantin/snapshot`. O'qish: bot `/oferta` va `GET /api/karantin/certificate`.

**Tech Stack:** Prisma 5, Express, Zod, React, Chrome MV3 (yangi kutubxona yo'q).

**Spec:** `docs/superpowers/specs/2026-12-29-karantin-offers-certificates-design.md`

## Global Constraints

- Pul: `Decimal(12,2)`, kengaytmadan matn ko'rinishida keladi.
- Karantin tokeni saqlanmaydi va Prodeklarantga yuborilmaydi.
- Mos sertifikat bo'lmasa: `EXP_L_CERT_NO` = "Нет", sana = bugun, ogohlantirish.
- Repo ochiq: testlarda soxta INN, nom va mashina raqami.
- Migratsiya jonli bazaga faqat foydalanuvchi ruxsati bilan qo'llanadi.

## Review Focus

- Bitta INN ikki mijozda → begona guruhga chiqmaydi (Task 1 testi).
- Invoysda raqam bo'sh joy yoki kirill harf bilan yozilgan → baribir topiladi (Task 1).
- Eski ma'lumot yangisidan keyin yetib keladi → yozilmaydi (Task 1).
- Birinchi sahifada rad etilgan arizalar ko'p → 10 ta sertifikat keyingi sahifadan to'ldiriladi (Task 3).
- Token muddati tugagan yoki sayt xato qaytargan → oxirgi yaxshi ma'lumot o'chmaydi (Task 3).

### Task 1: Backend

Files: `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261229180000_add_karantin_snapshot/migration.sql`, `backend/src/services/karantin.ts` (sof funksiyalar), `backend/src/services/karantin.service.ts` (baza), `backend/src/routes/karantin.ts`, `backend/src/server.ts`; testlar `backend/src/__tests__/karantin.test.ts`, `karantin-service.test.ts`.

- Jadvallar: `KarantinCompany(tin unique, name, capturedAt, capturedById)`, `KarantinOffer(companyId, number, serviceType, region, balance Decimal(12,2))`, `KarantinCertificate(companyId, number, transportNumber, issuedAt)`.
- `karantin.ts`: `snapshotSchema`, `normalizeTin(v): string`, `plateParts(v): string[]`, `pickCertificate(certs, vehicle)`, `clientsAllowedForTin(tin, clients): number[]`, `formatOfferMessages(companies): string[]`.
- `karantin.service.ts`: `saveSnapshot(input, userId): Promise<boolean>`, `findCertificate(inn, vehicle): Promise<{number, date} | null>`, `getOfferMessages(clientId): Promise<string[]>`.
- Route'lar: `POST /snapshot` → `{ saved }`, `GET /certificate?inn&vehicle` → `{ certificate }`; ADMIN, MANAGER, DEKLARANT, CERTIFICATE_WORKER.

### Task 2: Bot

Files: `client-cargo-bot-commands.ts`, `client-cargo-bot.service.ts`, mavjud menyu testlari.

- `/oferta`, tugma `💰 Oferta qoldig'i`, barcha guruhlarda; ma'lumot yo'q bo'lsa tushuntirish matni.

### Task 3: Kengaytma

Files: `singlewindow-extension/karantin-sync.js`, `prodeklarant-sync.js`, `manifest.json` (2.2), `content.js`, `popup.js`; test `backend/src/__tests__/karantin-extension.test.ts`.

- Yangilash: kirganda, har 5 daqiqada, tab almashganda, korxona almashganda. O'zgarish bo'lmasa 30 daqiqada bir marta yuboriladi (jurnal to'lib ketmasin).
- Yozilgan sertifikat raqami popup'da ko'rsatiladi; 3 kundan eski sertifikat umuman olinmaydi.

### Task 4: Ilova

Files: `frontend/src/components/KarantinSyncBridge.tsx`, `frontend/src/App.tsx`, `useInvoiceExtension.ts`; test `KarantinSyncBridge.test.tsx`.

- Payload'ga `LOCAL_FSS: { number, date } | null` faqat popup so'raganda (`include: ['localFss']`) qo'shiladi, 2 soniya chegarasi bilan.

### Task 5: Tekshirish va joylash

tsc, vitest, frontend build → commit, push, CI → foydalanuvchi ruxsati → migratsiya → deploy → kengaytmani qayta yuklash va jonli sinov.
