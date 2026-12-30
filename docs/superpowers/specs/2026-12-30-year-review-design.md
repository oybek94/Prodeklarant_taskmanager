# «Mening yilim»: har bir xodimning shaxsiy yil yakuni

Sana: 2026-12-30. Holati: tasdiqlangan (dizayni bilan: claude.ai/artifact/1DW4mcvEVzDe6q3zaSMvFo).

## Maqsad

Yil oxirida har bir xodim o'z mehnatini ko'rsin va sahifadan uchta fikr bilan chiqsin: «meni qadrlashadi»
(direktorning rahmati), «men ko'p ish qildim» (yutuqlar), «2027-yilda nima qilishimni bilaman» (maqsad).
Uchalasi ham bo'lishini foydalanuvchi aytgan; quyidagi tafsilotlar taklif.

**Bo'lmasligi kerak:** xodimlarni solishtirish, o'rin raqami, jarima va qilingan xatolar soni, ish haqi summasi,
direktor nomidan avtomatik yozilgan matn.

## Yo'llar

1. **Tizim ichida alohida sahifa (tanlangan).** Maqsadni shu yerda qo'yish mumkin, raqamlar doim bazadan,
   telefonda ham ochiladi. Kamchiligi: xodim tizimga kirishi kerak, lekin u baribir har kuni kiradi.
2. Telegram orqali rasm yoki PDF. Ulashish oson, lekin maqsad qo'yib bo'lmaydi, har xodimning chat raqami
   kerak, raqam tuzatilsa qayta yuboriladi.
3. Profildagi yangi blok. Eng arzon, lekin pul va jarimalar yonida yo'qolib ketadi, bayram hissi bo'lmaydi.

## Xodim nimani ko'radi (`/yilim`)

Instagram istoriyasi: har bir ma'lumot butun ekranda. Uzun sahifa varianti rad etilgan. O'ngni bossa keyingisi,
chapni bossa oldingisi, bosib tursa to'xtaydi; bosmasa 6 soniyada o'tadi (rahmat 8). Tizimda «harakatni
kamaytirish» yoqilgan bo'lsa o'zi o'tmaydi. Kompyuterda o'rtada, yonida o'q tugmalari; klaviaturada ← → va Escape.

1. Kirish («Boshlash») 2. Rahmat 3. Furalar, har biri bitta konteyner 4. Eng zo'r oy 5. Eng zo'r kun
6. Xatosiz davr 7. Topgan xatolari 8. Medallar 9. Butun jamoa 10. 2027-yil maqsadi.

Ko'rsatkichi yo'q yoki kuchsiz istoriya chiqmaydi. Maqsad: 2026-yil sur'ati + 10%, 10 ga yaxlitlangan; yil
o'rtasida kelgan xodimda to'liq yilga hisoblanadi. Keyin Profilda «120 / 450 fura» bo'lib turadi, pulga bog'liq emas.

Sotuvchida fura o'rniga qo'ng'iroqlar (`LeadActivity.type = 'call'`), 6–7 o'rniga mijozga aylangan lidlar (hozir
`CLOSED_WON`, shu yilda yozuvi bor). Maqsadi ham mijozlar sonida.

## Hisob qoidalari

- Davr: 2026-01-01 – 2026-12-31, Toshkent vaqti. Xodimning birinchi yozuvi keyinroq bo'lsa, «... dan beri» yoziladi.
- Fura = xodim kamida bitta bosqichini yopgan vazifa (medallardagi ta'rif). Bosqich: `TAYYOR`, `completedAt` bo'yicha.
- Xato: medallardagi kabi `adminRating` 0 bo'lgani sanalmaydi. Topgan xatosi: faqat `adminRating > 0`, o'zinikidan boshqa.
- Xatosiz davr: birinchi ish kuni – 31-dekabr ichida ikki xato orasidagi eng ko'p kun.
- Kuchsiz raqam yashiriladi: xatosiz davr < 7 kun, topgan xato < 3, eng zo'r kun < 3 fura, medal 0.
  10 tadan kam furada faqat rahmat, birgalikdagi natija va maqsad qoladi.
- Medal davri bo'yicha sanaladi (`medalEarnedAt`), shuning uchun 1-yanvar kechasi berilgani ham kiradi.

## Direktor nimani ko'radi

`/yil-yakuni` da ADMIN ga faol xodimlar ro'yxati (ADMIN lardan tashqari): kimga rahmat yozilgan, kim maqsad qo'ygan.
Har birining istoriyasini oldindan ko'radi (`/yilim/:id`) va rahmatni yozadi (500 belgigacha).

## Ochilishi

- **O'zgardi (2026-12-30):** vaqt bo'yicha ochilmaydi. Direktor hamma yig'ilganda /yil-yakuni dagi «Boshlash»ni
  bosadi (25-dekabrdan): dekabr, 4-chorak va yil medallari beriladi, istoriya ochiladi, ochiq ekranlarda darhol xabar
  chiqadi. Yil medali cron'dan olib tashlangan. Quyidagi 08:00 va cron eski reja.
- Xodimga 2027-01-01 08:00 da ochiladi (medallar 00:20 da tugaydi); undan oldin server faqat ADMIN ga beradi.
- Shu paytda bildirishnoma (cron), 31-yanvargacha Dashboard tepasida havola va hamma sahifada
  qo'ng'iroqcha yonida «2026» doirachasi: ko'pchilik Dashboard'dan emas, Invoyslar yoki CRM dan boshlaydi.
- Xodim faqat o'zinikini, ADMIN hammanikini ko'radi (`requireSelfOrAdmin`).

## Texnik

- Yangi jadval `YearReview`: `userId`, `year`, `thanks?`, `goal?`, vaqtlar; `@@unique([userId, year])`. Faqat qo'shiladi,
  mavjud jadvallar o'zgarmaydi. Migratsiya CLAUDE.md dagi tartibda. Raqamlar saqlanmaydi, har safar hisoblanadi.
- Hisob `backend/src/services/year-review.ts` da, testlari bilan; kirish ma'lumoti Zod bilan tekshiriladi.
- Sahifa `lazy()`, mavjud `ui.ts`, Solar ikonkalari, tungi rejim, telefon; `prefers-reduced-motion` da animatsiyasiz.

## Qilinmaydi

PDF yoki rasm yuklash, Telegramga yuborish, filiallar solishtiruvi, yangi pul mukofoti.
