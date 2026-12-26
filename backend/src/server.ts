import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import { corsOrigin } from './config/cors';
import rateLimit from 'express-rate-limit';
import { prisma } from './prisma';
import authRouter from './routes/auth';
import clientsRouter from './routes/clients';
import portalRouter from './routes/portal';
import tgCargoRouter from './routes/tg-cargo';
import tasksRouter from './routes/tasks';
import transactionsRouter from './routes/transactions';
import kpiRouter from './routes/kpi';
import usersRouter from './routes/users';
import { usersAccessGuard } from './middleware/users-access';
import dashboardRouter from './routes/dashboard';
import dashboardNotesRouter from './routes/dashboard-notes';
import fumigationRemindersRouter from './routes/fumigation-reminders';
import workersRouter from './routes/workers';
import workerPaymentsRouter from './routes/worker-payments';
import branchesRouter from './routes/branches';
import statePaymentsRouter from './routes/state-payments';
import bxmRouter from './routes/bxm';
import trainingRouter from './routes/training';
import examsRouter from './routes/exams';
import lessonsRouter from './routes/lessons';
import analyticsRouter from './routes/analytics';
import uploadRouter from './routes/upload';
import documentsRouter from './routes/documents';
import invoicesRouter from './routes/invoices';
import companySettingsRouter from './routes/company-settings';
import certifierFeeConfigRouter from './routes/certifier-fee-config';
import yearlyGoalConfigRouter from './routes/yearly-goal-config';
import regionCodesRouter from './routes/region-codes';
import packagingTypesRouter from './routes/packaging-types';
import serviceAgreementsRouter from './routes/service-agreements';
import tnvedProductsRouter from './routes/tnved-products';
import contractsRouter from './routes/contracts';
import taskStatusRouter from './routes/task-status';
import taskDocumentsRouter from './routes/task-documents';
import driverCodeRouter from './routes/driver-code';
import taskAiChecksRouter from './routes/task-ai-checks';
import sendTaskEmailRouter from './routes/send-task-email';
import aiRouter from './routes/ai';
import reportsRouter from './routes/reports';
import qrRouter from './routes/qr';
import stickerRouter from './routes/sticker';
import { requireAuth, authenticateApi } from './middleware/auth';
import { auditLog } from './middleware/audit';
import { requestTiming } from './middleware/request-timing';
import { sanitizeErrorResponses, GENERIC_ERROR_MESSAGE } from './middleware/sanitize-errors';
import { blockPrivateUploads, serveSecureUpload } from './middleware/secure-uploads';
import { parseRequestBody } from './middleware/body-limits';
import { createRateLimiters } from './middleware/rate-limits';
import OpenAIClient from './ai/openai.client';
import path from 'path';
import { initializeExchangeRateScheduler } from './services/exchange-rate-scheduler';
import { initializeProcessScheduler } from './services/process-scheduler';
import { initCronJobs } from './cron';
import processRouter from './routes/process';
import notificationsRouter from './routes/notifications';
import leadsRouter from './routes/leads';
import systemRouter from './routes/system';
import recommendedPricesRouter from './routes/recommended-prices';
import exchangeRateRouter from './routes/exchange-rate';
import faqRouter from './routes/faq';
import medalsRouter from './routes/medals';
import sellerKpiRouter from './routes/seller-kpi';
import publicSiteStatsRouter from './routes/public-site-stats';
import { initLeadReminderBot } from './services/lead-reminder-bot.service';
import { initClientCargoBot } from './services/client-cargo-bot.service';
import { stripSecretsReplacer } from './utils/json-secrets';

const app = express();
// Nginx reverse proxy orqasida ishlaymiz (1 ta hop). Busiz req.ip har doim 127.0.0.1
// bo'lib qoladi va rate limit hamma foydalanuvchilar uchun bitta chelakka tushadi.
// `true` emas, aynan `1` — mijoz X-Forwarded-For'ni soxtalashtira olmasligi uchun.
app.set('trust proxy', 1);
// Parol hashlari hech qaysi res.json javobiga chiqmaydi (qarang: utils/json-secrets.ts)
app.set('json replacer', stripSecretsReplacer);
const httpServer = createServer(app);
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3001;

// Sekin so'rovlarni o'lchash — barcha boshqa middleware'lardan oldin turishi shart
app.use(requestTiming());

// Production'da 5xx javoblardagi ichki tafsilotlar (Prisma, stack, SQL, yo'llar) mijozga ketmasin
app.use(sanitizeErrorResponses());

// Ichki tizim — qidiruv tizimlari indeksiga tushmasligi shart.
// Header meta-teg'dan kuchliroq: JSON/PDF/rasm kabi HTML bo'lmagan
// javoblarga ham amal qiladi va bot JS'ni render qilishini kutmaydi.
app.use((_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noimageindex');
  next();
});

// Xavfsizlik sarlavhalari (helmet). API faqat JSON/fayl qaytaradi, shuning uchun
// standart CSP (default-src 'self') hech narsani buzmaydi va yuklangan fayl
// (masalan .html) /api/secure-uploads orqali ochilsa ham inline skriptni to'sadi.
// CORP same-site: dev'da Vite (localhost:5173) localhost:3001 dan rasm oladi.
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'same-site' },
}));

// CORS: faqat ruxsat etilgan originlar (qarang config/cors.ts). Auth — Bearer token; cookie
// faqat /api/auth da (refresh token). Production'da frontend bir xil origin'da, credentials
// kerak emas; dev'da Vite (5173) → 3001 boshqa origin, shuning uchun faqat o'sha yerda yoqiladi.
app.use(cors({ origin: corsOrigin, credentials: process.env.NODE_ENV !== 'production' }));
// So'rov tanasi bu yerda EMAS, pastda — rate-limit va autentifikatsiyadan keyin
// o'qiladi (middleware/body-limits.ts): token'siz so'rov katta tanani xotiraga o'qittira olmasin.

// Static file serving - himoyalangan
// /uploads faqat autentifikatsiya bilan ochiladi; yo'l himoyasi (traversal, yopiq
// papkalar — masalan eski DB zaxiralari) middleware/secure-uploads.ts da.
const uploadsRootDir = path.resolve(path.join(__dirname, '../uploads'));
app.use('/uploads', requireAuth(), blockPrivateUploads(uploadsRootDir), express.static(uploadsRootDir));
// /api/uploads eski static endi o'chirildi - /api/secure-uploads ishlatiladi

// Himoyalangan fayl yuklash endpoint - JWT token talab qiladi
app.get('/api/secure-uploads/*path', requireAuth(), serveSecureUpload(uploadsRootDir));


// Rate limiting — brute force va DDoS dan himoya (chegaralar va kalitlar: middleware/rate-limits.ts)
const { apiIpBackstop, apiLimiter, loginLimiter } = createRateLimiters();

// QR orqali ochiq hujjat tekshiruvi (token'siz): bitta IP dan daqiqasiga 30 so'rov.
// `/q` umumiy apiLimiter ostida emas edi — tokenlarni saralab ko'rishga cheklov yo'q edi.
// NODE_ENV ga bog'liq emas.
const qrLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { error: "Juda ko'p so'rov. Bir daqiqadan keyin qayta urinib ko'ring." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Ochiq endpoint — API xaritasini (endpoint ro'yxatini) oshkor qilmaydi
app.get('/', (_req, res) => {
  res.json({ message: 'Prodeklarant API' });
});

app.get('/health', async (_req, res) => {
  try {
    // Quick health check without database query to avoid timeout
    // Immediately respond to avoid blocking
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      server: 'running'
    });
  } catch (err) {
    res.status(500).json({ status: 'error', error: String(err) });
  }
});

// Separate endpoint for database health check
app.get(['/health/db', '/api/health/db'], async (_req, res) => {
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Database query timeout')), 5000))
    ]);
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', error: String(err) });
  }
});

// Rate limiting qo'llash
app.use('/api/auth/login', loginLimiter);         // Login uchun qat'iy limit
app.use('/api/portal/auth/login', loginLimiter);  // Mijoz portali login
app.use('/api', apiIpBackstop);                   // IP bo'yicha keng zaxira chegara (token tekshiruvidan oldin)
// Sukut bo'yicha yopiq: /api ostida token talab qilinadi (ochiq yo'llar — middleware/auth.ts PUBLIC_API)
app.use('/api', authenticateApi);
app.use('/api', apiLimiter);                      // Xodim/mijoz o'z hisobi bo'yicha; token'siz — IP bo'yicha
// Tana hajmi chegarasi: token'siz so'rovga kichik, xodimga kattaroq (req.user ga qarab)
app.use(parseRequestBody());

app.use('/api/auth', authRouter);
app.use('/api/portal', portalRouter);
app.use('/api/tg-cargo', tgCargoRouter); // Telegram Mini App: o'zi initData imzosini tekshiradi
// AI endpoints (protected, requires authentication)
app.use('/api/ai', requireAuth(), aiRouter);
app.use('/api/clients', clientsRouter);
app.use('/api/tasks', requireAuth(), auditLog('ACCESS', 'TASK'), tasksRouter);
app.use('/api/tasks', requireAuth(), taskStatusRouter);
app.use('/api/tasks', requireAuth(), taskDocumentsRouter);
app.use('/api/tasks', requireAuth(), driverCodeRouter);
app.use('/api/tasks', requireAuth(), taskAiChecksRouter);
app.use('/api/send-task-email', requireAuth(), sendTaskEmailRouter);
app.use('/api/transactions', requireAuth(), auditLog('ACCESS', 'TRANSACTION'), transactionsRouter);
app.use('/api/kpi', requireAuth(), kpiRouter);
// Butun router ADMIN ostida; yagona istisno — `GET /?selectList=true` (tanlov ro'yxati: id, ism, rol),
// u har qanday xodimga ochiq. Yangi yo'l qo'shilsa sukut bo'yicha ADMIN talab qilinadi.
app.use('/api/users', usersAccessGuard, auditLog('ACCESS', 'USER'), usersRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/dashboard-notes', dashboardNotesRouter);
app.use('/api/fumigation-reminders', fumigationRemindersRouter);
app.use('/api/workers', workersRouter);
app.use('/api/worker-payments', workerPaymentsRouter);
app.use('/api/branches', requireAuth(), branchesRouter);
app.use('/api/state-payments', requireAuth('ADMIN'), statePaymentsRouter);
app.use('/api/bxm', bxmRouter);
app.use('/api/training', trainingRouter);
app.use('/api/exams', examsRouter);
app.use('/api/lessons', requireAuth(), lessonsRouter);
app.use('/api/analytics', requireAuth('ADMIN'), analyticsRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/documents', documentsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/invoices', requireAuth(), invoicesRouter);
app.use('/api/company-settings', companySettingsRouter);
app.use('/api/certifier-fee-config', certifierFeeConfigRouter);
app.use('/api/yearly-goal-config', yearlyGoalConfigRouter);
app.use('/api/region-codes', regionCodesRouter);
app.use('/api/packaging-types', requireAuth(), packagingTypesRouter);
app.use('/api/service-agreements', requireAuth(), serviceAgreementsRouter);
app.use('/api/tnved-products', requireAuth(), tnvedProductsRouter);
app.use('/api/contracts', requireAuth(), contractsRouter);
// Public QR verification endpoint (no authentication required)
app.use('/q', qrLimiter, qrRouter);
app.use('/api/q', qrLimiter, qrRouter);
// Sticker PDF generation endpoint (requires authentication)
app.use('/api/sticker', stickerRouter);
app.use('/api/process', requireAuth(), processRouter);
app.use('/api/notifications', requireAuth(), notificationsRouter);
app.use('/api/leads', requireAuth(), leadsRouter);
app.use('/api/system', requireAuth('ADMIN'), systemRouter);
app.use('/api/recommended-prices', recommendedPricesRouter);
app.use('/api/exchange-rate', exchangeRateRouter);
app.use('/api/faq', faqRouter);
app.use('/api/medals', medalsRouter);
app.use('/api/seller-kpi', requireAuth(), sellerKpiRouter);
// Landing uchun jamlangan statistika: JWT emas, SITE_STATS_KEY sarlavhasi (middleware/auth.ts PUBLIC_API_EXACT)
app.use('/api/public/site-stats', publicSiteStatsRouter);

// Global error handler
// Bu yerga faqat kutilmagan (throw qilingan) xatolar tushadi — 5xx matni production'da
// hech qachon mijozga ketmaydi; 4xx (masalan body-parser 400/413) xabari qoladi.
app.use((err: Error & { status?: number; statusCode?: number }, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Global error handler:', err);
  const status = err.status ?? err.statusCode ?? 500;
  const isProduction = process.env.NODE_ENV === 'production';
  res.status(status).json({
    error: status >= 500 && isProduction ? GENERIC_ERROR_MESSAGE : err.message || 'Internal server error',
    ...(!isProduction && { stack: err.stack }),
  });
});

// Validate environment variables on startup
function validateEnvironment() {
  const requiredVars: string[] = [];
  const warnings: string[] = [];

  // Check OpenAI API key (required for AI features)
  if (!OpenAIClient.isConfigured()) {
    warnings.push('⚠️  OPENAI_API_KEY is not set. AI features will not work.');
  } else {
    console.log('✅ OPENAI_API_KEY is configured');
  }

  // Check database URL
  if (!process.env.DATABASE_URL) {
    requiredVars.push('DATABASE_URL');
  }

  // Display warnings
  if (warnings.length > 0) {
    warnings.forEach((warning) => console.warn(warning));
  }

  // Fail fast if critical vars are missing
  if (requiredVars.length > 0) {
    console.error(`❌ Missing required environment variables: ${requiredVars.join(', ')}`);
    console.error('Please set them in your .env file');
    process.exit(1);
  }
}

// Validate environment before starting server
validateEnvironment();

// Initialize background workers (only on primary PM2 instance to avoid conflicts).
// INSTANCE_ROLE=standby — zaxira server: API ishlaydi, lekin cron/bot/scheduler'lar o'chiq
// (ikkala serverda parallel ishlasa dublikat xabar/hisob-kitob va Telegram 409 bo'lmasligi uchun).
const isStandby = process.env.INSTANCE_ROLE === 'standby';
if (isStandby) {
  console.log('INSTANCE_ROLE=standby — background jobs (cron, schedulers, bots) skipped.');
} else if (!process.env.NODE_APP_INSTANCE || process.env.NODE_APP_INSTANCE === '0') {
  initializeExchangeRateScheduler();
  initializeProcessScheduler();
  initCronJobs();
  initLeadReminderBot();
  initClientCargoBot();
} else {
  console.log(`Worker instance ${process.env.NODE_APP_INSTANCE} started. Background jobs skipped.`);
}

// ===== Socket.io =====
import { verifyAccessToken } from './utils/jwt';
import { isStaffSessionValid, onAllStaffSessionsClosed, onDeviceSessionClosed, onStaffSessionRevoked } from './utils/staff-session';

const io = new SocketIOServer(httpServer, {
  cors: { origin: corsOrigin },
  transports: ['websocket', 'polling'],
});

// JWT autentifikatsiya — faqat ruxsat berilgan foydalanuvchilar ulanishi mumkin
io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Authentication token required'));
  try {
    const payload = verifyAccessToken(token);
    // Mijoz tokeni (sub = Client.id) `user:<id>` xonasida shu ID'li xodimning
    // bildirishnomalarini olardi — socket faqat xodimlar uchun
    if (payload.role === 'CLIENT' || payload.role === 'PORTAL') return next(new Error('Forbidden'));
    // Bekor qilingan (parol/rol o'zgargan yoki bloklangan) xodim socketga ulana olmaydi
    if (!(await isStaffSessionValid(payload.sub, payload.tv, payload.sid))) return next(new Error('Invalid or expired token'));
    socket.data.sid = payload.sid;
    socket.data.user = { id: payload.sub, role: payload.role, name: payload.name, branchId: payload.branchId };
    next();
  } catch {
    next(new Error('Invalid or expired token'));
  }
});

// Parol/rol/filial o'zgargan yoki bloklangan xodimning ochiq socketlari darhol uziladi
// (ulanish tokeni faqat handshake'da tekshiriladi, shuning uchun aks holda ochiq qolardi)
onStaffSessionRevoked((userId) => {
  io.in(`user:${userId}`).disconnectSockets(true);
});
onDeviceSessionClosed((sid) => {
  io.in(`session:${sid}`).disconnectSockets(true);
});
onAllStaffSessionsClosed(() => {
  io.disconnectSockets(true);
});

io.on('connection', (socket) => {
  const user = socket.data.user;
  socket.join(`user:${user.id}`);
  socket.join(`session:${socket.data.sid}`);
  console.log(`🔌 Socket connected: ${user.name} (id: ${user.id})`);

  // Presence: foydalanuvchi ulanganda online ro'yxatiga qo'shish
  broadcastPresence();

  // Sahifa o'zgarganida
  socket.on('page:view', (data: { page: string }) => {
    socket.data.currentPage = data.page;
    broadcastPresence();
  });

  // Invoice tahrirlash boshlanishi
  socket.on('invoice:editing', (data: { invoiceId: number }) => {
    const { invoiceId } = data;
    socket.data.editingInvoiceId = invoiceId;

    // Tekshirish: boshqa kim shu invoysni tahrirlayapti?
    const editors: { id: number; name: string }[] = [];
    for (const [, s] of io.sockets.sockets) {
      if (s.id !== socket.id && s.data.editingInvoiceId === invoiceId && s.data.user) {
        editors.push({ id: s.data.user.id, name: s.data.user.name });
      }
    }
    // Agar boshqa kimdir tahrirlayotgan bo'lsa — foydalanuvchiga xabar
    if (editors.length > 0) {
      socket.emit('invoice:editingConflict', { invoiceId, editors });
    }
    // Boshqa foydalanuvchilarga xabar berish
    socket.broadcast.emit('invoice:editingBy', {
      invoiceId,
      editor: { id: user.id, name: user.name },
    });
  });

  // Invoice tahrirlashdan chiqish
  socket.on('invoice:editingDone', () => {
    const invoiceId = socket.data.editingInvoiceId;
    socket.data.editingInvoiceId = undefined;
    if (invoiceId) {
      socket.broadcast.emit('invoice:editingLeft', {
        invoiceId,
        editor: { id: user.id, name: user.name },
      });
    }
  });

  socket.on('disconnect', () => {
    console.log(`🔌 Socket disconnected: ${user.name} (id: ${user.id})`);
    // Invoice editing cleanup
    const invoiceId = socket.data.editingInvoiceId;
    if (invoiceId) {
      socket.broadcast.emit('invoice:editingLeft', {
        invoiceId,
        editor: { id: user.id, name: user.name },
      });
    }
    broadcastPresence();
  });
});

/** Online foydalanuvchilar ro'yxatini barcha ulanganlarga yuborish */
function broadcastPresence() {
  const onlineUsers: { id: number; name: string; role: string; page?: string }[] = [];
  const seen = new Set<number>();
  for (const [, socket] of io.sockets.sockets) {
    const u = socket.data.user;
    if (!u || seen.has(u.id)) continue;
    seen.add(u.id);
    onlineUsers.push({
      id: u.id,
      name: u.name,
      role: u.role,
      page: socket.data.currentPage || undefined,
    });
  }
  io.emit('presence:update', onlineUsers);
}

export { io };

// Server'ni ishga tushirish
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ API listening on http://localhost:${PORT}`);
  console.log(`✅ Socket.io ready`);
  console.log(`✅ Server ishga tushdi!`);

  // Database ulanishini tekshirish (async, server ishga tushgandan keyin)
  // Add timeout to avoid blocking server startup
  Promise.race([
    prisma.$connect(),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Database connection timeout')), 10000))
  ])
    .then(() => {
      console.log('✅ Database ulanishi muvaffaqiyatli!');
    })
    .catch((err: any) => {
      console.error('⚠️  Database ulanishi muammosi:', err.message);
      console.log('⚠️  Server ishlayapti, lekin database ulanishi sekin yoki mavjud emas. Remote database\'ga ulanish muammosi bo\'lishi mumkin.');
    });
});

// Xatoliklarni tutish
process.on('unhandledRejection', (error) => {
  console.error('❌ Unhandled Rejection:', error);
});

process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  // Ushlanmagan xatodan keyin jarayon holati noma'lum — davom etish xavfli.
  // Chiqamiz, pm2 toza holatda qayta ishga tushiradi.
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM signal received: closing HTTP server');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT signal received: closing HTTP server');
  await prisma.$disconnect();
  process.exit(0);
});


