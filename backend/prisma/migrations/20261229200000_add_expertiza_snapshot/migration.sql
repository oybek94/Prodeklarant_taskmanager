-- app.expertiza.uz dan o'qilgan shartnomalar balansi (faqat yangi jadvallar)
CREATE TABLE IF NOT EXISTS "ExpertizaCompany" (
    "id" SERIAL NOT NULL,
    "tin" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "capturedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExpertizaCompany_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExpertizaCompany_tin_key" ON "ExpertizaCompany"("tin");

CREATE TABLE IF NOT EXISTS "ExpertizaContract" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "siteId" INTEGER NOT NULL,
    "number" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "endDate" DATE,
    "balance" DECIMAL(12,2),
    CONSTRAINT "ExpertizaContract_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ExpertizaContract_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "ExpertizaCompany"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExpertizaContract_companyId_siteId_key" ON "ExpertizaContract"("companyId", "siteId");
