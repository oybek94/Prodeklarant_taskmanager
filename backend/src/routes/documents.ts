import { aiLimitError, runAsAiUser } from '../services/ai-budget';
import express from 'express';
import { prisma } from '../prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { taskBranchParam } from '../middleware/branch-access';
import multer from 'multer';
import { FORM_FIELD_LIMITS } from '../middleware/body-limits';
import path from 'path';
import fs from 'fs';
import archiver from 'archiver';
import { documentRejectReason, MAX_DOCUMENT_BYTES, MAX_FILES_PER_UPLOAD, safeDocumentName, uploadRejectedError } from '../utils/upload-guard';
import { z } from 'zod';
import { socketEmitter } from '../services/socketEmitter';
import { setAuditDetail } from '../middleware/audit';
import { allowDownload } from '../services/download-guard';
import { deleteDocument, DocumentDeleteError } from '../services/document-delete.service';

const deleteDocumentParamsSchema = z.object({
  // Faqat kanonik musbat butun son — "12abc" yoki "1e3" kabi qiymatlar rad etiladi
  id: z.string().regex(/^[1-9]\d*$/).transform(Number),
  source: z.enum(['task', 'archive']).default('task'),
});

const router = express.Router();

// Yuklangan hujjatlarni (ro'yxat, ZIP, arxiv) har bir xodim ochishi mumkin — fayl o'zi ham
// /api/secure-uploads orqali token bilan hammaga ochiq, shuning uchun o'qishda filial
// tekshiruvi yo'q. Filial chegarasi faqat o'zgartiradigan so'rovlarga (yuklash, arxivlash) qoladi.
router.param('taskId', (req, res, next, value) =>
  req.method === 'GET' || req.method === 'HEAD' ? next() : taskBranchParam(req, res, next, value)
);

// Uploads papkasini yaratish
const uploadsDir = path.join(__dirname, '../../uploads');
const documentsDir = path.join(uploadsDir, 'documents');
const archiveDir = path.join(uploadsDir, 'archive');

[documentsDir, archiveDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Helper function to decode multer's latin1 strings to utf8
const decodeText = (text: string) => {
  if (!text) return text;
  try {
    return Buffer.from(text, 'latin1').toString('utf8');
  } catch {
    return text;
  }
};

// Multer konfiguratsiyasi
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, documentsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const originalNameDecoded = decodeText(file.originalname);
    const ext = path.extname(originalNameDecoded);
    let name = path.basename(originalNameDecoded, ext)
      .replace(/[^a-zA-Z0-9\u0400-\u04FF]/g, '_') // Kirill va lotin harflarini saqlaydi
      .replace(/_+/g, '_') // Bir nechta underscore'ni bittaga qisqartiradi
      .replace(/^_+|_+$/g, ''); // Boshida va oxirida underscore'larni olib tashlaydi
    
    // Agar name bo'sh bo'lsa yoki faqat underscore'lardan iborat bo'lsa
    if (!name || name.length === 0) {
      name = 'file';
    }
    
    cb(null, `${name}-${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    ...FORM_FIELD_LIMITS,
    fileSize: MAX_DOCUMENT_BYTES,
    files: MAX_FILES_PER_UPLOAD,
  },
  fileFilter: (req, file, cb) => {
    const reason = documentRejectReason(decodeText(file.originalname), file.mimetype);
    if (reason) return cb(uploadRejectedError(reason));
    cb(null, true);
  },
});

// Task hujjatlarini olish
router.get('/task/:taskId', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const taskId = parseInt(req.params.taskId);
    
    // documentType field hali migration qo'llanmagan bo'lishi mumkin, shuning uchun select qilamiz
    const documents = await prisma.taskDocument.findMany({
      where: { taskId },
      select: {
        id: true,
        taskId: true,
        name: true,
        fileUrl: true,
        fileType: true,
        fileSize: true,
        description: true,
        uploadedById: true,
        createdAt: true,
        uploadedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        // documentType faqat mavjud bo'lsa qo'shiladi
      },
      orderBy: { createdAt: 'desc' },
    });
    
    // documentType'ni alohida qo'shamiz (agar mavjud bo'lsa)
    const documentsWithType = documents.map((doc: any) => ({
      ...doc,
      documentType: (doc as any).documentType || null,
    }));

    res.json(documents);
  } catch (error) {
    console.error('Error fetching task documents:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Task hujjatini yuklash (bir nechta fayl)
router.post('/task/:taskId', requireAuth(), upload.array('files'), async (req: AuthRequest, res) => {
  try {
    const taskId = parseInt(req.params.taskId);
    
    if (!req.files || (req.files as Express.Multer.File[]).length === 0) {
      return res.status(400).json({ error: 'Fayl yuborilmadi' });
    }

    const files = req.files as Express.Multer.File[];
    const namesStr = req.body.names || '[]';
    const descriptionsStr = req.body.descriptions || '[]';
    const names = namesStr !== '[]' ? JSON.parse(namesStr) : [];
    const descriptions = descriptionsStr !== '[]' ? JSON.parse(descriptionsStr) : [];

    // Task mavjudligini tekshirish
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        client: { select: { name: true } },
        branch: { select: { name: true } },
      },
    });

    if (!task) {
      // Fayllarni o'chirish
      files.forEach(file => {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
      return res.status(404).json({ error: 'Task topilmadi' });
    }

    // Avval documentType ustunining mavjudligini tekshiramiz
    let hasDocumentTypeColumn = false;
    try {
      await prisma.taskDocument.findFirst({
        select: { documentType: true },
      });
      hasDocumentTypeColumn = true;
    } catch (checkError: any) {
      hasDocumentTypeColumn = false;
    }

    // User ma'lumotlarini bir marta olib olamiz
    const uploader = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, name: true, email: true },
    });

    const documents: any[] = [];
    // Yuklashdan keyin fonda matn ajratish + invoys bilan solishtirish uchun navbat
    const verificationQueue: Array<{ documentId: number; filePath: string; extension: string }> = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const fileUrl = `/uploads/documents/${file.filename}`;
      const originalNameDecoded = decodeText(file.originalname);
      const fileType = file.mimetype || path.extname(originalNameDecoded).slice(1);
      const name = safeDocumentName(String(names[i] || originalNameDecoded), originalNameDecoded);
      const description = descriptions[i] || null;

      // Hujjat turini nomidan aniqlash (foydalanuvchi bu oqimda turni tanlamaydi)
      const { inferDocumentType, isVerifiableType } = await import(
        '../services/document-verification.service'
      );
      const inferredType = inferDocumentType(name, originalNameDecoded);

      let document: any;

      if (hasDocumentTypeColumn) {
        document = await prisma.taskDocument.create({
          data: {
            taskId,
            name,
            fileUrl,
            fileType,
            fileSize: file.size,
            description,
            uploadedById: req.user!.id,
            ...(inferredType ? { documentType: inferredType } : {}),
          },
          include: {
            uploadedBy: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        });

        const extension = path.extname(originalNameDecoded).toLowerCase();
        if (
          isVerifiableType(inferredType) &&
          ['.pdf', '.jpg', '.jpeg'].includes(extension)
        ) {
          verificationQueue.push({ documentId: document.id, filePath: file.path, extension });
        }
      } else {
        const insertedRows = await prisma.$queryRaw<any[]>`
          INSERT INTO "TaskDocument" ("taskId", "name", "fileUrl", "fileType", "fileSize", "description", "uploadedById", "createdAt")
          VALUES (${taskId}, ${name}, ${fileUrl}, ${fileType}, ${file.size}, ${description}, ${req.user!.id}, NOW())
          RETURNING id, "taskId", "name", "fileUrl", "fileType", "fileSize", "description", "uploadedById", "createdAt"
        `;
        document = insertedRows[0];
        document.uploadedBy = uploader;
      }

      documents.push(document);
    }
    
    socketEmitter.broadcast('taskDocument:created', { taskId: taskId });

    res.json(documents);

    // Javobdan keyin fonda: matn ajratish → bazadagi invoys bilan solishtirish.
    // Xatolar yutiladi — yuklash natijasiga ta'sir qilmaydi.
    if (verificationQueue.length > 0) {
      void runAsAiUser(req, async () => {
        try {
          const { DocumentService } = await import('../services/document.service');
          const { DocumentVerificationService } = await import(
            '../services/document-verification.service'
          );
          const documentService = new DocumentService(prisma);
          const verificationService = new DocumentVerificationService(prisma);
          for (const item of verificationQueue) {
            // Chegara tugasa hujjat saqlanib qoladi, faqat avtomatik tekshiruv bajarilmaydi
            if (aiLimitError(req)) break;
            try {
              if (item.extension === '.pdf') {
                await documentService.processPdfDocument(item.documentId, item.filePath);
              } else {
                await documentService.processImageDocument(item.documentId, item.filePath);
              }
              await verificationService.verifyDocumentAgainstInvoice(item.documentId);
            } catch (err) {
              console.error(`[DocVerify] Hujjat ${item.documentId} qayta ishlashda xato:`, err);
            }
          }
        } catch (err) {
          console.error('[DocVerify] Fon qayta ishlash xatosi:', err);
        }
      });
    }
  } catch (error) {
    console.error('Error uploading documents:', error);
    if (req.files) {
      (req.files as Express.Multer.File[]).forEach(file => {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Arxiv task'iga hujjat qo'shish - faqat arxivga o'tgan task'lar uchun
router.post('/archive/task/:taskId', requireAuth('ADMIN'), upload.array('files'), async (req: AuthRequest, res) => {
  try {
    const taskId = parseInt(req.params.taskId);
    
    if (!req.files || (req.files as Express.Multer.File[]).length === 0) {
      return res.status(400).json({ error: 'Fayl yuborilmadi' });
    }

    const files = req.files as Express.Multer.File[];
    const namesStr = req.body.names || '[]';
    const descriptionsStr = req.body.descriptions || '[]';
    const names = namesStr !== '[]' ? JSON.parse(namesStr) : [];
    const descriptions = descriptionsStr !== '[]' ? JSON.parse(descriptionsStr) : [];

    // Task mavjudligini tekshirish
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        client: { select: { name: true } },
        branch: { select: { name: true } },
        documents: true, // TaskDocument'larni tekshirish uchun
      },
    });

    if (!task) {
      // Fayllarni o'chirish
      files.forEach(file => {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
      return res.status(404).json({ error: 'Task topilmadi' });
    }

    // Arxivga o'tishdan oldin TaskDocument'da hujjatlar bo'lishi kerak
    // Bu endpoint faqat allaqachon arxivga o'tgan task'larga qo'shimcha hujjat qo'shish uchun
    const existingArchiveDocs = await prisma.archiveDocument.count({
      where: { taskId }
    });

    if (existingArchiveDocs === 0) {
      // Agar arxivga o'tmagan bo'lsa, avval /archive-task/:taskId endpoint'ini chaqirish kerak
      // Fayllarni o'chirish
      files.forEach(file => {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
      return res.status(400).json({ 
        error: 'Task hali arxivga o\'tmagan. Avval hujjatlarni yuklang va /archive-task/:taskId endpoint\'ini chaqiring.' 
      });
    }

    const documents: any[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const fileUrl = `/uploads/documents/${file.filename}`;
      const originalNameDecoded = decodeText(file.originalname);
      const fileType = file.mimetype || path.extname(originalNameDecoded).slice(1);
      const name = safeDocumentName(String(names[i] || originalNameDecoded), originalNameDecoded);
      const description = descriptions[i] || null;

      const document = await prisma.archiveDocument.create({
        data: {
          taskId: task.id,
          taskTitle: task.title,
          clientName: task.client.name,
          branchName: task.branch.name,
          name,
          fileUrl,
          fileType,
          fileSize: file.size,
          description,
          uploadedById: req.user!.id,
        },
        include: {
          uploadedBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      documents.push(document);
    }

    res.json(documents);
  } catch (error) {
    console.error('Error uploading archive documents:', error);
    if (req.files) {
      (req.files as Express.Multer.File[]).forEach(file => {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Hujjatni o'chirish. Standart — vazifa hujjati; arxiv hujjati faqat `?source=archive` bilan
// (ikki jadvalning ID lari mustaqil — avval topilmagan vazifa hujjati o'rniga arxivdagisi o'chardi).
router.delete('/:id', requireAuth(), async (req: AuthRequest, res) => {
  const parsed = deleteDocumentParamsSchema.safeParse({ id: req.params.id, source: req.query.source });
  if (!parsed.success) {
    return res.status(400).json({ error: "Noto'g'ri so'rov" });
  }

  try {
    const { taskId, name } = await deleteDocument(parsed.data.id, parsed.data.source);
    setAuditDetail(res, { taskId, name, source: parsed.data.source ?? 'task' });
    socketEmitter.broadcast('taskDocument:deleted', { taskId });
    res.json({ success: true });
  } catch (error) {
    if (error instanceof DocumentDeleteError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(`[DELETE /documents/${parsed.data.id}] Error deleting document:`, error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Arxiv task'ining hujjatlarini olish (barcha foydalanuvchilar uchun)
router.get('/archive/task/:taskId', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const taskId = parseInt(req.params.taskId);
    
    const documents = await prisma.archiveDocument.findMany({
      where: { taskId },
      include: {
        uploadedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { archivedAt: 'desc' },
    });

    res.json(documents);
  } catch (error) {
    console.error('Error fetching archive task documents:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Arxiv hujjatlarini olish
router.get('/archive', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const { taskId, clientName, branchName, search } = req.query;

    const where: any = {};
    
    if (taskId) {
      where.taskId = parseInt(taskId as string);
    }
    if (clientName) {
      where.clientName = { contains: clientName as string, mode: 'insensitive' };
    }
    if (branchName) {
      where.branchName = { contains: branchName as string, mode: 'insensitive' };
    }
    if (search) {
      where.OR = [
        { name: { contains: search as string, mode: 'insensitive' } },
        { taskTitle: { contains: search as string, mode: 'insensitive' } },
        { clientName: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    const documents = await prisma.archiveDocument.findMany({
      where,
      include: {
        uploadedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { archivedAt: 'desc' },
      take: 500,
    });

    res.json(documents);
  } catch (error) {
    console.error('Error fetching archive documents:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Task yakunlanganda hujjatlarni arxivga ko'chirish
router.post('/archive-task/:taskId', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const taskId = parseInt(req.params.taskId);

    const task = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        client: { select: { name: true } },
        branch: { select: { name: true } },
        documents: true,
      },
    });

    if (!task) {
      return res.status(404).json({ error: 'Task topilmadi' });
    }

    const incompleteStages = await prisma.taskStage.count({
      where: { taskId, status: { not: 'TAYYOR' } },
    });
    if (incompleteStages > 0) {
      return res.status(400).json({ error: 'Task barcha jarayonlari yakunlanmagan' });
    }

    // Check if documents exist before archiving - STRICT VALIDATION
    if (!task.documents || task.documents.length === 0) {
      return res.status(400).json({ 
        error: 'Arxivga o\'tishdan oldin kamida bitta hujjat yuklanishi kerak. Iltimos, avval hujjatlarni yuklang.' 
      });
    }

    // Qo'shimcha tekshiruv: hujjatlar haqiqatan ham mavjudligini tekshirish
    const documentCount = await prisma.taskDocument.count({
      where: { taskId }
    });

    if (documentCount === 0) {
      return res.status(400).json({ 
        error: 'Arxivga o\'tishdan oldin kamida bitta hujjat yuklanishi kerak. Hujjatlar topilmadi.' 
      });
    }

    // Hujjatlarni arxivga ko'chirish
    const archivedDocuments = await prisma.$transaction(
      task.documents.map((doc: any) =>
        prisma.archiveDocument.create({
          data: {
            taskId: task.id,
            taskTitle: task.title,
            clientName: task.client.name,
            branchName: task.branch.name,
            name: doc.name,
            fileUrl: doc.fileUrl,
            fileType: doc.fileType,
            fileSize: doc.fileSize,
            description: doc.description,
            uploadedById: doc.uploadedById,
            originalTaskDocumentId: doc.id,
          },
        })
      )
    );

    res.json({ 
      success: true, 
      archivedCount: archivedDocuments.length,
      documents: archivedDocuments,
    });
  } catch (error) {
    console.error('Error archiving task documents:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Task'ning barcha hujjatlarini ZIP qilib yuklab olish
router.get('/task/:taskId/download-all', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const taskId = parseInt(req.params.taskId);

    // Task ma'lumotlarini olish
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        client: { select: { name: true } },
        branch: { select: { name: true } },
      },
    });

    if (!task) {
      return res.status(404).json({ error: 'Task topilmadi' });
    }

    // Hujjatlarni olish
    // Ba'zi holatlarda YAKUNLANDI bo'lsa ham hujjatlar TaskDocument'da qolgan bo'lishi mumkin.
    const [archiveDocs, taskDocs] = await Promise.all([
      prisma.archiveDocument.findMany({ where: { taskId } }),
      prisma.taskDocument.findMany({ where: { taskId } }),
    ]);

    const documents = archiveDocs.length > 0 ? archiveDocs : taskDocs;

    if (documents.length === 0) {
      return res.status(404).json({ error: 'Hujjatlar topilmadi' });
    }

    // Task nomini tozalash (maxsus belgilarni olib tashlash)
    const cleanTaskTitle = task.title
      .replace(/[^a-zA-Z0-9\u0400-\u04FF\s]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '') || 'task';

    const zipFileName = `${cleanTaskTitle}.zip`;

    const resolveFilePaths = (fileUrl?: string | null, fallbackName?: string | null) => {
      const candidates: string[] = [];
      if (fileUrl) {
        let pathname = fileUrl;
        if (/^https?:\/\//i.test(fileUrl)) {
          try {
            pathname = new URL(fileUrl).pathname;
          } catch {
            pathname = fileUrl;
          }
        }
        if (pathname.startsWith('/uploads/')) {
          pathname = pathname.replace(/^\/uploads\//, '');
        } else {
          pathname = pathname.replace(/^\/+/, '');
        }
        candidates.push(path.join(uploadsDir, pathname));
      }

      const baseName = fileUrl ? path.basename(fileUrl) : fallbackName ? path.basename(fallbackName) : '';
      if (baseName) {
        candidates.push(path.join(documentsDir, baseName));
        candidates.push(path.join(archiveDir, baseName));
      }

      return candidates;
    };

    const entries = documents.flatMap((doc) => {
      const filePath = resolveFilePaths(doc.fileUrl, doc.name).find((candidate) => fs.existsSync(candidate));
      return filePath ? [{ doc, filePath }] : [];
    });
    // ZIP ichidagi har bir hujjat alohida yuklab olingan hisoblanadi
    if (!allowDownload(req, res, uploadsDir, entries.map((entry) => entry.filePath))) return;

    // ZIP fayl yaratish
    res.attachment(zipFileName);
    res.contentType('application/zip');

    const archive = archiver('zip', {
      zlib: { level: 9 }, // Maksimal siqish
    });

    archive.on('error', (err) => {
      console.error('Archive error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'ZIP yaratishda xatolik' });
      }
    });

    archive.pipe(res);

    // Har bir hujjatni ZIP'ga qo'shish
    for (const { doc, filePath } of entries) {
      // Fayl nomini tozalash — kengaytma alohida qo'shiladi, shuning uchun
      // nomdan olib tashlanadi (aks holda "hujjat.PDF.PDF" bo'lib qoladi)
      const nameExt = path.extname(doc.name);
      const baseName = nameExt ? doc.name.slice(0, -nameExt.length) : doc.name;
      const cleanFileName = baseName
        .replace(/[^a-zA-Z0-9\u0400-\u04FF\s.-]/g, '_')
        .replace(/\s+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '') || 'file';

      archive.file(filePath, { name: `${cleanFileName}${nameExt || path.extname(filePath)}` });
    }

    await archive.finalize();
  } catch (error) {
    console.error('Error creating ZIP:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
});

export default router;

