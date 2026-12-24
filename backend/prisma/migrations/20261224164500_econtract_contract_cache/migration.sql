-- E-Contract: shartnomalar bo'yicha oxirgi javoblar (daqiqasiga 15 so'rov chegarasi)
ALTER TABLE "ClientEcontractAccount" ADD COLUMN IF NOT EXISTS "contractCache" JSONB;
