# «Mening yilim» istoriyasi: reja

**Spec:** `docs/superpowers/specs/2026-12-30-year-review-design.md`. Shu sessiyada ketma-ket bajariladi.

**Maqsad:** 2027-01-01 08:00 da har bir xodim o'z yilini istoriya ko'rinishida ko'radi; direktor rahmatni oldindan yozadi.

**Yo'li:** server tayyor sonlarni beradi (saqlanmaydi, har safar hisoblanadi), qaysi istoriya chiqishini frontenddagi
bitta sof funksiya hal qiladi, o'ynatgich esa faqat raqam bo'yicha almashtiradi. Bazaga bitta jadval: `YearReview`.

## Qoidalar

- Migratsiya: `migration.sql` qo'lda, serverda `db execute` → `migrate resolve`. `migrate dev` yo'q.
- Vaqt faqat Toshkent bo'yicha (`utils/tashkent-time.ts`). Xato: `adminRating` 0 bo'lgani sanalmaydi.
- Kuchsiz raqam: < 10 fura, xatosiz < 7 kun, topgan xato < 3, eng zo'r kun < 3, bitta oy ishlagan.
- Ochilmaguncha xodimga 403; rahmatni faqat ADMIN yozadi; maqsadni faqat o'zi, faqat ochilgach.

## E'tibor

1. Yil bo'yi xato qilmagan odam: xatosiz davr birinchi ish kunidan yil oxirigacha.
2. Bitta fura ikki oyda ishlangan: jami bir marta, har oyda bir martadan.
3. 31-dekabr kechasi Toshkentda 1-yanvar bo'lgan yozuv keyingi yilga tushadi.
4. Juda katta son (3 000 qo'ng'iroq) va past ekran (640 px): chizma sig'adi, matn kesilmaydi.
5. Maqsad saqlanmasa: xabar chiqadi, yozilgani yo'qolmaydi.

## Vazifalar

- [ ] **1. Hisob.** `backend/src/services/year-review.ts`, `utils/review-year.ts`; test `__tests__/year-review.test.ts`.
  `reviewYear(now)`, `opensAt(year)`, `isReviewOpen(year, now)`, `getYearReview(user, year, now)`, `getReviewList(year)`, `getGoalProgress(user, year)`.
- [ ] **2. Baza va API.** `YearReview` modeli va migratsiyasi; `routes/year-review.ts`: `GET /`, `GET /:id`, `PUT /:id/thanks`, `PUT /:id/goal`,
  `GET /:id/goal`; `cron.ts` da 1-yanvar 08:00 bildirishnomasi. Test `__tests__/year-review-api.test.ts`.
- [ ] **3. Istoriya.** `frontend/src/components/year/` (`slides.ts` tanlash, `blocks.ts` chizma, `useStory.ts` o'ynatish, `StorySlides.tsx`), `pages/YearStory.tsx`.
- [ ] **4. Direktor va havolalar.** `pages/YearReview.tsx`; Dashboard lentasi, menyudagi doiracha, Profildagi maqsad, Xodimlardagi tugma.
- [ ] **5. Tekshiruv va joylash.** tsc, vitest, build, telefon va past ekranda skrinshot; push, serverda migratsiya, backend, frontend; CI.
