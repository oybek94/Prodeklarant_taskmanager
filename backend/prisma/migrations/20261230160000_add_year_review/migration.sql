-- Yil yakuni istoriyasi: direktorning rahmati va xodimning keyingi yil maqsadi (faqat yangi jadval)
CREATE TABLE IF NOT EXISTS "YearReview" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "thanks" TEXT,
    "goal" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "YearReview_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "YearReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "YearReview_userId_year_key" ON "YearReview"("userId", "year");
