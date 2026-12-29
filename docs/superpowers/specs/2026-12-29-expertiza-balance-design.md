# Ekspertiza: shartnoma balansi `/oferta` javobida

Sana: 2026-12-29. Karantin qoldig'i ishining davomi
(`2026-12-29-karantin-offers-certificates-design.md`) — yo'li va xavfsizlik qoidalari bir xil.

## Qanday ishlaydi

1. Xodim app.expertiza.uz ga kirganda kengaytma (`expertiza-sync.js`) korxonaning INN i, nomi va
   HAMMA amaldagi shartnomalari balansini o'qiydi. Sayt "Shartnoma balansi"ni faqat arizada
   tanlangan bitta shartnoma uchun ko'rsatadi, so'rov esa hammasi uchun bir xil.
2. Holat ochiq Prodeklarant sahifasi orqali `POST /api/expertiza/snapshot` ga boradi.
3. Guruhda `/oferta`: har korxona bo'yicha avval karantin ofertalari, keyin ekspertiza
   shartnomalari (filial, raqam, balans, qachongi holat).

## Saytdagi so'rovlar (`https://api.expertiza.uz/api/v1`, Bearer — `localStorage.token`)

- `/companies/me` — `id`, `tin`, `name`
- `/contracts?filter[company_id]=&filter[status]=success` — sahifalab (`last_page`)
- `/contracts/{uuid}/balance` — `data.balance`, manfiysi qarz
- `/directions/1/branches` — filial nomlari (`include=branch` shartnomalarda ishlamaydi)

`/contracts/sync-branch` chaqirilmaydi: u saytdagi ma'lumotni o'zgartirishi mumkin.

## Qoidalar

- 10 daqiqada bir va tab almashganda (kamida 1 daqiqa oraliq) yangilanadi; balanslar birma-bir so'raladi.
- Sayt bitta balansni bera olmasa (ikki urinish) — "balans o'qilmadi"; tarmoq uzilsa yoki kirish
  tugasa hech narsa yozilmaydi, avvalgi holat o'z vaqti bilan qoladi.
- Manfiy balans ⚠️ bilan, muddati o'tgan shartnoma "muddati tugagan" deb chiqadi.
- Qaysi guruhga ko'rinishi karantin bilan bir xil (INN bo'yicha, `clientsAllowedForTin`).
