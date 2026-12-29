-- cabinet.karantin.uz dan o'qilgan oferta qoldig'i va ichki sertifikatlar (faqat yangi jadvallar)
CREATE TABLE IF NOT EXISTS "KarantinCompany" (
    "id" SERIAL NOT NULL,
    "tin" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "capturedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "KarantinCompany_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "KarantinCompany_tin_key" ON "KarantinCompany"("tin");

CREATE TABLE IF NOT EXISTS "KarantinOffer" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "number" TEXT NOT NULL,
    "serviceType" INTEGER NOT NULL,
    "region" TEXT NOT NULL,
    "balance" DECIMAL(12,2) NOT NULL,
    CONSTRAINT "KarantinOffer_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "KarantinOffer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "KarantinCompany"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "KarantinOffer_companyId_number_key" ON "KarantinOffer"("companyId", "number");

CREATE TABLE IF NOT EXISTS "KarantinCertificate" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "number" TEXT NOT NULL,
    "transportNumber" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "KarantinCertificate_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "KarantinCertificate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "KarantinCompany"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "KarantinCertificate_companyId_number_key" ON "KarantinCertificate"("companyId", "number");
