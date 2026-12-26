import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // API marshruta logikasi testlari src/routes/ da, hisob-kitob yordamchilari
    // src/services/ da joylashgan — vitest ularni topishi uchun ikkalasini qo'shamiz.
    include: [
      'src/__tests__/**/*.test.ts',
      'src/routes/**/*.test.ts',
      'src/services/**/*.test.ts',
    ],
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    // Testlar .env ga tayanmasin: lokal .env jonli bazaga ulangan. dotenv mavjud qiymatni
    // almashtirmaydi, shuning uchun tasodifiy so'rov ham hech qayerga yetib bormaydi.
    env: {
      DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test',
      JWT_SECRET: 'faqat-testlar-uchun-soxta-kalit-access-0000',
      JWT_REFRESH_SECRET: 'faqat-testlar-uchun-soxta-kalit-refresh-0000',
    },
  },
});
