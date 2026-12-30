-- Direktor yil yakunini boshlagan payt (faqat yangi jadval)
CREATE TABLE IF NOT EXISTS "YearReviewOpening" (
    "year" INTEGER NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "YearReviewOpening_pkey" PRIMARY KEY ("year")
);
