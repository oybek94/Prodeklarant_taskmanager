# Invoys: qo'shimcha ma'lumotlar joylashuvini xodim belgilaydi

**Maqsad.** Har bir maydon qayerda (tovarlar jadvali tepasida ro'yxat / ostida katak) va qanday (oddiy katak / butun qator) chiqishini xodim o'zi tanlaydi. Tanlov shartnoma bo'yicha eslab qolinadi. Foydalanuvchi 2026-12-29 da tasdiqlagan.

**Yondashuvlar**
- Shartnoma bo'yicha (TANLANDI): bir marta sozlanadi, shu shartnomaning yangi invoyslari ham shunday ochiladi.
- Faqat shu invoys: har safar qaytadan sozlash kerak.
- Hamma uchun bitta: xaridor talabiga moslab bo'lmaydi.

**Qanday ishlaydi**
- «Qo'shimcha ma'lumotlar» oynasi → «Поля документа»: ikki guruh, sudrash yoki «Pastga» / «Tepaga» / «Butun qator» tugmalari.
- Условия поставки, Номер автотранспорта, Место там. очистки va «Упаковочный лист» maydonlari ham ko'chadi. Rekvizitlar, Примечания va imzolar joyida.
- `additionalInfo.fieldPlacement`: `{ kalit: 'top' | 'cell' | 'row' }`, faqat ko'chirilganlari. Tartib: `additionalFieldsOrder`. Kalit: asosiy maydon nomi yoki `custom:<yorliq>` / `packing:<yorliq>` (id har invoysda boshqa).
- Yozilmagan maydon standart joyida: Урожай va xodim maydonlari pastda, qolgani tepada. Eski invoyslar o'zgarmaydi.
- Eslab qolish: joylashuv o'zgarganda server invoysga `fieldLayoutAt` qo'yadi; yangi invoys shu shartnomaning eng oxirgi belgilangan joylashuvini oladi (sahifada ham, bot yaratganda ham). Prisma sxemasi o'zgarmaydi.
- Sahifa, ruscha/inglizcha PDF va bot PDF'i bitta `fieldLayout.ts` dan oladi.
- Yashirish («ko'z») ham shartnoma bo'yicha eslanadi (foydalanuvchi so'ragan, 2026-12-29): `visibleAdditionalInfoFields`, xodim maydoni kaliti yorliq bo'yicha. Eski `custom_<id>` yozuvi o'z invoysida ishlayveradi, boshqa invoysga ko'chganda yorliqqa aylantiriladi (`portableFieldLayout`).
- Shartnomada hali belgilanmagan bo'lsa yangi invoys oxirgi invoysdagi holatni oladi (bot ham shunday); nusxa olinganda esa asl invoysning ko'rinishi qoladi.
- Uzun qiymat majburan alohida qatorga tushmaydi (foydalanuvchi: "yonma yon joylashtirib bo'lmayapti", 2026-12-30): har 40 belgiga bitta katak eni, qatorda 4 katak o'rni; 120 belgidan uzuni butun qator. Tartib xodim qo'ygandek qoladi.
