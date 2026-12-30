# «Mening yilim»: har bir xodimning shaxsiy yil yakuni

Sana: 2026-12-30. Holati: tasdiq kutilmoqda.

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

1. **Rahmat** — direktor yozgan 1–2 jumla. Yozilmagan bo'lsa blok chiqmaydi.
2. **Yutuqlar** — furalar, jarayonlar, medallar; eng zo'r oy va kun; eng uzun xatosiz davr; topgan xatolari.
3. **Birgalikda** — kompaniya bo'yicha 2026-yilgi furalar soni.
4. **2027-yil maqsadi** — xodim o'zi tanlaydi. Taklif: 2026-yil natijasi + 10%, yaxlitlangan; raqamni
   o'zgartirsa bo'ladi. Keyin Profilda «120 / 450 fura» ko'rinishida turadi. Pulga bog'liq emas.

Sotuvchida fura o'rniga: qo'ng'iroqlar (`LeadActivity.type = 'call'`), ishlagan lidlari, mijozga aylangan
lidlari (hozir `CLOSED_WON`, 2026-yilda yozuvi bor). Maqsadi ham mijozlar sonida.

## Hisob qoidalari

- Davr: 2026-01-01 – 2026-12-31, Toshkent vaqti. Xodimning birinchi yozuvi keyinroq bo'lsa, «... dan beri» yoziladi.
- Fura = xodim kamida bitta bosqichini yopgan vazifa (medallardagi ta'rif). Bosqich: `TAYYOR`, `completedAt` bo'yicha.
- Xato: medallardagi kabi `adminRating` 0 bo'lgani sanalmaydi. Topgan xatosi: faqat `adminRating > 0`, o'zinikidan boshqa.
- Xatosiz davr: birinchi ish kuni – 31-dekabr ichida ikki xato orasidagi eng ko'p kun.
- Kuchsiz raqam yashiriladi: xatosiz davr < 7 kun, topgan xato < 3, eng zo'r kun < 3 fura, medal 0.
  10 tadan kam furada faqat rahmat, birgalikdagi natija va maqsad qoladi.
- Medal davri bo'yicha sanaladi (`medalEarnedAt`), shuning uchun 1-yanvar kechasi berilgani ham kiradi.

## Direktor nimani ko'radi

Shu manzilda ADMIN ga faol xodimlar ro'yxati (ADMIN lardan tashqari): kimga rahmat yozilgan, kim maqsad qo'ygan.
Har birini ochib, xodim ko'radigan sahifani oldindan ko'radi va rahmatni yozadi (500 belgigacha).

## Ochilishi

- Xodimga 2027-01-01 08:00 da ochiladi (medallar 00:20 da tugaydi); undan oldin server faqat ADMIN ga beradi.
- Shu paytda bildirishnoma (cron), 31-yanvargacha Dashboard tepasida havola. Bildirishnoma ketmay qolsa ham havola turadi.
- Xodim faqat o'zinikini, ADMIN hammanikini ko'radi (`requireSelfOrAdmin`).

## Texnik

- Yangi jadval `YearReview`: `userId`, `year`, `thanks?`, `goal?`, vaqtlar; `@@unique([userId, year])`. Faqat qo'shiladi,
  mavjud jadvallar o'zgarmaydi. Migratsiya CLAUDE.md dagi tartibda. Raqamlar saqlanmaydi, har safar hisoblanadi.
- Hisob `backend/src/services/year-review.ts` da, testlari bilan; kirish ma'lumoti Zod bilan tekshiriladi.
- Sahifa `lazy()`, mavjud `ui.ts`, Solar ikonkalari, tungi rejim, telefon; `prefers-reduced-motion` da animatsiyasiz.

## Qilinmaydi

PDF yoki rasm yuklash, Telegramga yuborish, filiallar solishtiruvi, yangi pul mukofoti.
