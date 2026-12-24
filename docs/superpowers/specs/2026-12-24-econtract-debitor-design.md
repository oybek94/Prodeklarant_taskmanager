# E-Contract debitor qarzi: /debitor (dizayn)

Holat: tasdiqlangan · 2026-12-24

## Maqsad
Hozir mijoz qo'ng'iroq qiladi, xodim contract.customs.uz ga kirib, qaysi shartnomada qancha debitor qarz
borligini aytadi. Endi mijoz buni @pd_client_bot orqali o'zi ko'radi.

**Muvaffaqiyat:** botdagi summa saytdagi bilan bir xil, qo'ng'iroq kerak emas.
**Eng yomon holat:** noto'g'ri yoki eskirgan summani bugungidek ko'rsatish; parolning oshkor bo'lishi.
**Kirmaydi:** avtomatik xabarnoma, E-Contract'ga yozish, kreditor qarz, my.prodeklarant.uz portali.

## Yondashuvlar
1. Shaxsiy chatda, faqat ruxsat berilganlarga: eng yopiq, lekin har odamni ulash kerak.
2. Guruhga matn xabar: eng tez, lekin summa guruh tarixida qoladi.
3. **Mini App sahifasi — foydalanuvchi tanladi.** Ko'rinishi qulay, batafsil ma'lumot sig'adi.
   Guruhning har qanday a'zosi ocha oladi.

## Mijoz profili (Prodeklarant, faqat ADMIN)
Telegram guruh kartasi yonida "E-Contract API" kartasi: korxona nomi, username, parol.
- Bir mijozga bir nechta korxona qo'shiladi, tahrirlanadi, o'chiriladi (o'chirish tasdiq bilan).
- "Saqlash" avval E-Contract'ga kirib ko'radi; login xato bo'lsa sababi aytiladi va saqlanmaydi.
  E-Contract javob bermasa ham saqlanmaydi, "keyinroq urinib ko'ring" deyiladi.
- Parol qayta ko'rsatilmaydi (API uni hech qachon qaytarmaydi); tahrirda bo'sh qolsa eskisi saqlanadi.
- Kartada mijoz E-Contract profiliga yozadigan server IP'si nusxalash tugmasi bilan turadi.

## Bot
- `/debitor` guruh menyusida faqat guruh ulangan va kamida bitta kirish saqlangan bo'lsa ko'rinadi
  (Telegram `chat` scope; bu scope umumiy ro'yxatni almashtiradi, shuning uchun to'liq ro'yxat beriladi).
- Menyu yangilanadi: kirish qo'shilganda/o'chirilganda, guruh ulanganda/uzilganda/superguruhga o'tganda, bot ishga tushganda.
- Kirish yo'q guruhda buyruq qo'lda yozilsa bot javob bermaydi; /help matnida ham chiqmaydi.
- Buyruqqa javob: summasiz qisqa xabar va "Qarzdorlikni ko'rish" tugmasi (Mini App).

## Mini App sahifasi
Forma bilan bir xil havola va kirish tekshiruvi (Telegram imzosi + guruh a'zoligi), startapp'da alohida belgi.
Dizayn mavjud Mini App uslubida (yorug' va tungi).

    Debitor qarzdorlik
    <Korxona>
    24.12.2026 15:41 holatiga      [Yangilash]
    Jami qarz              100 000.00 USD
    Muddati o'tgan              0.00 USD
    <Shartnoma №> · <Xaridor>    60 000.00 USD  >
    <Shartnoma №> · <Xaridor>    40 000.00 USD  >
    Qarzi yo'q: 1 ta shartnoma            >

- Shartnoma bosilganda: yuklangan jami, to'langan jami, oxirgi 10 ta yuklama va to'lov (sana, summa).
- Muddati o'tgan qarz bo'lsa qizil bilan ajratiladi va yuqorida turadi. Qolganlar qarz kamayishi tartibida.
- Valyutalar alohida jamlanadi, hech qachon qo'shilmaydi.

**2026-12-24 o'zgarish (foydalanuvchi qarori):** jami qarz hech qayerda ko'rsatilmaydi — faqat har shartnomaning o'z qarzi;
korxonalar ro'yxatida summa o'rniga qarzi bor shartnomalar soni.

## Bir nechta korxona
- Har korxonaning o'z login-paroli bor (API faqat o'z shartnomalarini beradi); mijoz kartasida ro'yxat bo'lib turadi.
- Korxona nomi va STIR `contract/get` dan (`contractorUzName`, `contractorUzInn`) avtomatik olinadi; shartnomasi yo'q
  bo'lsa nom qo'lda yoziladi. Bir mijozga bir STIR ikki marta qo'shilmaydi.
- Bitta korxona bo'lsa sahifa darhol uning qarzini ochadi. Ikki va undan ko'p bo'lsa avval ro'yxat: har korxonaning
  jami va muddati o'tgan qarzi, valyuta bo'yicha umumiy jami; bosilganda o'sha korxonaning shartnomalari.
- Har korxona mustaqil yangilanadi: bittasi ishlamasa qolganlari ko'rinadi, umumiy jami "to'liq emas" deb belgilanadi.
- Guruh butun mijozga ulangan, shuning uchun a'zolar mijozning barcha korxonalarini ko'radi.

## Hisoblash qoidalari (2026-12-24 haqiqiy API'da tekshirilgan)
- Qarz = `contract/get` dagi `receivableTotal1/2`; eksportda manfiy keladi, absolyut qiymati chiqariladi (musbat namuna hali ko'rilmagan, logga yoziladi).
  Valyuta `currCode1/2`. Jurnaldagi yuklama - to'lov yig'indisi bilan mos.
- `receivableOverdue1/2` ning noldan farqli namunasi hali ko'rilmagan: absolyut qiymati olinadi va
  shunday mijoz chiqqanda sayt bilan solishtiriladi.
- Bankdan bankka o'tgan shartnoma ikki marta keladi: IDN'i boshqa shartnomaning `oldIdn`ida turgani tashlanadi.
- Summalar Decimal, `number` emas.
- **Faqat amaldagi (`cntrStatus` 0) eksport (`cntrType` 01) shartnomalari** tekshiriladi (foydalanuvchi qarori); qolganlari ko'rsatilmaydi.
- `contract/*` so'rovlari bitta IP'dan daqiqasiga 15 ta (barcha mijozga umumiy): fonda 12/daqiqa, shartnoma bo'yicha
  eslab qolinadi, uzilsa davom etadi.
- `contract/list` parametrlarni GET tanasida kutadi: fetch buni yubormaydi, `https.request` ishlatiladi.

## Yangilik va xatolar
- Natija 06:20-20:20 da har soat tekshirilib, 3 soatdan eskisi fonda yangilanadi; sahifa ochilganda ham shu qoida.
  "Yangilash" 10 daqiqadan eskisini qayta oladi. Yig'ish vaqtida "nechta / nechtadan" ko'rinadi.
- E-Contract ishlamasa oxirgi natija sanasi va ogohlantirish bilan; natija umuman bo'lmasa tushunarli xato.
- Bitta shartnoma o'qilmasa butun yangilash muvaffaqiyatsiz hisoblanadi: yarim natija saqlanmaydi, oxirgi to'liq natija ogohlantirish bilan qoladi.
- Parol keyin o'zgargan bo'lsa: mijozga "ulanish uzilgan", kartada xato holati ko'rinadi.

## Xavfsizlik
- Parol AES-256-GCM bilan shifrlanadi, kalit yangi `ECONTRACT_ENC_KEY` (.env). Kalit yo'q bo'lsa saqlash rad etiladi.
- Zaxiralarda faqat shifrlangan matn bo'ladi; kalit alohida saqlanadi. Yo'qolsa parollar qayta kiritiladi.
- Parol va token log, xato matni yoki API javobiga chiqmaydi. Mini App'dagi so'rov faqat o'z guruhining mijozi bo'yicha.

## Baza
Yangi jadval (mijozga bog'langan): korxona nomi, username, shifrlangan parol, oxirgi natija va vaqti, oxirgi xato.
Migratsiya qo'lda yoziladi (`db execute` + `resolve`), zaxiraga qo'shiladi.

## Quruvchiga qoldirilgan
Modul nomlari, natijaning ichki shakli, sahifa CSS'i. Testlar: hisoblash, takrorni tashlash, shifrlash, menyu, ruxsat.
Sinov tugagach serverdagi vaqtinchalik kirish fayllari o'chiriladi.
