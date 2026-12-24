# E-Contract debitor qarzi (/debitor) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** mijoz guruhida `/debitor` orqali E-Contract'dagi debitor qarzini Mini App'da ko'rish.
**Architecture:** login-parol `ClientEcontractAccount` da shifrlangan; backend E-Contract'dan natijani fonda yig'ib
jadvalga saqlaydi; Mini App saqlanganini darhol ko'rsatadi va yangilanishini kutadi. Bot menyusi guruh bo'yicha (`chat` scope).
**Tech Stack:** Express, Prisma, Zod, React, vitest. Yangi kutubxona yo'q.
**Spec:** `docs/superpowers/specs/2026-12-24-econtract-debitor-design.md`

## Global Constraints
- Pul: `Prisma.Decimal`, API javobida satr; `any` yo'q. Parol/token log yoki javobga chiqmaydi.
- Env: `ECONTRACT_ENC_KEY` (64 hex), `ECONTRACT_CLIENT_IP`. Repo ochiq: mijoz nomi, summasi, kirish ma'lumoti yozilmaydi.
- Kesh 10 daqiqa, majburiy yangilash 60 s da bir marta, E-Contract'ga parallel so'rov ko'pi bilan 3.

## Review Focus
1. Bankka o'tgan shartnoma ikki marta kelsa qarz ikki baravar bo'lmasin (Task 1).
2. Bitta shartnoma o'qilmasa kamaytirilgan jami saqlanmasin (Task 2).
3. Yig'ish paytida parol almashtirilsa eski korxona natijasi yozilmasin (Task 2).
4. Boshqa mijozning hisobi yoki IDN'i so'ralsa 404 (Task 3).
5. Parol xato bo'lsa har ochilishda qayta-qayta login qilinmasin (Task 2).

### Task 1: Sof qismlar
**Files:** `backend/src/utils/secret-box.ts`, `backend/src/services/econtract-debt.ts`, testlari
**Produces:** `encryptSecret(plain)`, `decryptSecret(box)`, `isSecretBoxReady()`; `buildSnapshot(contracts): EcontractSnapshot`,
`totalsByCurrency(debts)`, `buildContractDetail(journal, currencies)`
- [ ] Test, so'ng kod: takrorni tashlash, manfiy qarz, valyuta bo'yicha jami, tartib, oxirgi 10 yozuv, buzilgan shifr rad

### Task 2: API mijozi va xizmat
**Files:** `prisma/schema.prisma`, migratsiya, `backend/src/services/econtract-api.ts`, `econtract.service.ts`, testlari
**Produces:** `EcontractError.code: 'AUTH'|'UNAVAILABLE'`; `listAccounts`, `saveAccount`, `deleteAccount`, `hasAccounts`,
`getDebitorView(clientId, force)`, `getContractDetail(clientId, accountId, idn)`
- [ ] Test, so'ng kod: Review Focus 2, 3, 5

### Task 3: Yo'llar va bot
**Files:** `routes/clients.ts`, `routes/tg-cargo.ts`, `client-cargo-bot-commands.ts`, `client-cargo-bot.service.ts`,
`client-cargo-bot-link.service.ts`, `client-cargo-draft.ts` (`_debitor` belgisi), `utils/json-secrets.ts`
- [ ] Test, so'ng kod: menyu bor/yo'q, Review Focus 4, parol javobda yo'q

### Task 4: Frontend
**Files:** `components/clients/EcontractCard.tsx`, `pages/TgMiniApp.tsx`, `pages/tgShell.ts`, `pages/TgDebitor.tsx/.css`, `App.tsx`
- [ ] Karta, ro'yxat, korxona, shartnoma tafsiloti; yorug'/tungi rejim brauzerda ko'riladi

### Task 5: Tekshiruv va deploy
- [ ] Lokal nusxa bazada migratsiya, to'liq testlar, tsc, build; push; prod: env kaliti, DDL, build, restart, haqiqiy API bilan yozuvsiz sinov
