import 'dotenv/config';

// JWT secret'lar majburiy — agar o'rnatilmagan bo'lsa, server ishga tushmaydi
const jwtSecret = process.env.JWT_SECRET;
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
  console.error('❌ XATO: JWT_SECRET .env faylida o\'rnatilmagan yoki juda qisqa (min 32 belgi)!');
  console.error('   Yangi secret yaratish uchun: node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
  process.exit(1);
}

if (!jwtRefreshSecret || jwtRefreshSecret.length < 32) {
  console.error('❌ XATO: JWT_REFRESH_SECRET .env faylida o\'rnatilmagan yoki juda qisqa (min 32 belgi)!');
  process.exit(1);
}

export const config = {
  port: Number(process.env.PORT || 3001),
  jwtSecret,
  jwtRefreshSecret,
  // Google orqali kirish (OAuth 2.0 / OpenID Connect). Kalitlar yo'q bo'lsa o'chiq turadi
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID ?? '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'https://app.prodeklarant.uz/api/auth/google/callback',
  },
  // Telefon + parol bilan kirish production'da YOPIQ (faqat Google). Google ishlamay qolsa: serverda
  // .env ga PASSWORD_LOGIN_ENABLED=true yozib, backend qayta ishga tushiriladi. Lokal dev'da ochiq.
  passwordLoginEnabled: process.env.PASSWORD_LOGIN_ENABLED === 'true' || process.env.NODE_ENV !== 'production',
  tokenTtl: '1h',    // access token qisqa; 401 da frontend refresh orqali yangilaydi
  refreshTtl: '30d', // faqat mijoz portali; xodim sessiyasi — staffSessionIdleMs
  // Xodim shu muddat tizimdan foydalanmasa qayta kirishi kerak (har yangilanishda uzayadi)
  staffSessionIdleMs: 2 * 24 * 60 * 60 * 1000,
  // Stream token TTL in seconds (default 120s)
  streamTokenTtlSec: Number(process.env.STREAM_TOKEN_TTL_SEC || 120),
};

