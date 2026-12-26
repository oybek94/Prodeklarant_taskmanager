-- Google orqali kirishga ruxsat berilgan manzil. Faqat yangi bo'sh ustun — mavjud ma'lumotga tegmaydi.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "googleEmail" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "User_googleEmail_key" ON "User"("googleEmail");
