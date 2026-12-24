-- E-Contract API kirishi (mijoz korxonalari bo'yicha) — botdagi /debitor
CREATE TABLE IF NOT EXISTS "ClientEcontractAccount" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "companyName" TEXT NOT NULL,
    "companyInn" TEXT,
    "username" TEXT NOT NULL,
    "passwordEnc" TEXT NOT NULL,
    "snapshot" JSONB,
    "snapshotAt" TIMESTAMP(3),
    "lastError" TEXT,
    "lastAttemptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClientEcontractAccount_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClientEcontractAccount_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ClientEcontractAccount_clientId_username_key" ON "ClientEcontractAccount"("clientId", "username");
CREATE UNIQUE INDEX IF NOT EXISTS "ClientEcontractAccount_clientId_companyInn_key" ON "ClientEcontractAccount"("clientId", "companyInn");
