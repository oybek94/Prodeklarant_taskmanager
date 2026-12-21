-- Mijoz talabi: email mavzusiga faqat invoys raqami yoziladi
ALTER TABLE "Client" ADD COLUMN "emailSubjectInvoiceOnly" BOOLEAN NOT NULL DEFAULT false;
