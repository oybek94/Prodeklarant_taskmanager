# Karantin: oferta qoldig'i va ichki sertifikatlarni eslab qolish

Sana: 2026-12-29. Holat: foydalanuvchi tasdiqlagan.

## Maqsad

- Mijoz oferta qoldig'ini xodimdan so'ramasdan, o'z guruhida botdan ko'radi.
- Singlewindow arizasidagi ichki fitosanitariya sertifikati raqami va sanasi qo'lda
  ko'chirilmaydi — kengaytma yozadi.

## Qanday ishlaydi

1. Xodim cabinet.karantin.uz ga kirganda kengaytma korxona (INN, nom), ofertalar
   qoldig'i va avtomobilga oxirgi 3 kunda olingan ichki sertifikatlarni (ko'pi bilan 10 ta) o'qiydi.
   Sahifa ochiq tursa vaqti-vaqti bilan yangilaydi; korxona almashsa darhol qayta o'qiydi.
2. Ma'lumot kengaytma xotirasida turadi va ochiq Prodeklarant sahifasi orqali
   bazaga yoziladi. Prodeklarant yopiq bo'lsa, keyingi ochilishda yuboriladi.
3. Singlewindow "Fito zayavka" to'ldirilganda invoysdagi eksportyor INN i va mashina
   raqamiga mos ENG YANGI sertifikat olinadi: `EXP_L_CERT_NO` = raqam,
   `EXP_L_CERT_DT` = tasdiqlangan sana.
4. pd_client_bot guruhida "Oferta qoldig'i" (`/oferta`) korxonalar bo'yicha qoldiqni
   va u qachongi holat ekanini ko'rsatadi.

## Qoidalar

- Mos sertifikat topilmasa `EXP_L_CERT_NO` ga "Нет", sanaga bugungi kun yoziladi va
  kengaytma ogohlantiradi (foydalanuvchi qarori).
- Sertifikat faqat oxirgi 3 kun (72 soat, tasdiqlangan paytdan) ichida olingan bo'lsa ishlatiladi;
  eskisi o'qilmaydi va serverda ham berilmaydi (foydalanuvchi qarori).
- Rad etilgan arizada sertifikat raqami yo'q — tashlab ketiladi; 10 ta yig'ilguncha
  yoki 3 kundan eski arizagacha keyingi sahifa o'qiladi (ko'pi bilan 3 sahifa).
- Mashina raqami solishtirishda faqat harf va raqam qoladi, kirill/lotin o'xshash
  harflar tenglashtiriladi. Birinchi qism (tyagach) mos kelishi kifoya; tirkama ham
  mos kelgani ustun.
- Botda qoldig'i 0 bo'lgan fumigatsiya ofertalari ko'rsatilmaydi, manfiysi ⚠️ bilan.
- Korxona mijozga INN bo'yicha bog'lanadi: mijoz kartasidagi INN yoki shartnomalaridagi
  sotuvchi / yuk jo'natuvchi INN i. INN bir nechta mijozda uchrasa, faqat o'z kartasida
  shu INN turgan mijozga ko'rsatiladi; bunday mijoz bitta bo'lmasa — hech kimga.
- Eskiroq o'qilgan ma'lumot yangisining ustidan yozilmaydi.

## Yondashuvlar

- **Tanlangan: ochiq Prodeklarant sahifasi orqali.** Kengaytmada kirish kaliti turmaydi
  (ishonchnoma ko'prigi bilan bir xil yo'l). Kamchiligi: Prodeklarant yopiq bo'lsa kechikadi.
- Kengaytmaga alohida kalit: kechikmaydi, lekin har kompyuterda himoyalanadigan yana
  bitta sir paydo bo'ladi.
- Server saytga o'zi kirishi: saytga elektron kalit bilan kiriladi, kalitni serverga
  qo'yib bo'lmaydi.

## Xavfsizlik

- Karantin tokeni faqat sahifaning o'zida, saytning o'z API siga so'rovda ishlatiladi;
  saqlanmaydi, Prodeklarantga yuborilmaydi, logga chiqmaydi.
- Arizadagi shaxsiy ma'lumotlar (telefon, mas'ul shaxs, manzil) olinmaydi.
- Server kirishni Zod bilan tekshiradi, yozish faqat xodimlarga ochiq.

## Doiradan tashqarida

To'lov qilish, oferta olish, eski sertifikatlar tarixi, mijoz portalida ko'rsatish.
