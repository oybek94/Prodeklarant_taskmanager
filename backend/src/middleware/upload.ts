import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { FORM_FIELD_LIMITS } from './body-limits';
import { documentRejectReason, isActiveContentFile, MAX_DOCUMENT_BYTES, MAX_FILES_PER_UPLOAD, normalizedExtension, uploadRejectedError, ACTIVE_CONTENT_REJECT_MESSAGE } from '../utils/upload-guard';

// Uploads papkasini yaratish
const uploadsDir = path.join(__dirname, '../../uploads');
const imagesDir = path.join(uploadsDir, 'images');
const videosDir = path.join(uploadsDir, 'videos');
const audiosDir = path.join(uploadsDir, 'audios');
const documentsDir = path.join(uploadsDir, 'documents');

[uploadsDir, imagesDir, videosDir, audiosDir, documentsDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Storage konfiguratsiyasi
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let uploadPath = uploadsDir;
    
    if (file.fieldname === 'image') {
      uploadPath = imagesDir;
    } else if (file.fieldname === 'video') {
      uploadPath = videosDir;
    } else if (file.fieldname === 'audio') {
      uploadPath = audiosDir;
    } else if (file.fieldname === 'document' || file.fieldname === 'documents') {
      uploadPath = documentsDir;
    }
    
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    // Multer uses latin1 by default for header parsing which corrupts utf-8 cyrillic characters.
    // We convert it back to utf8 here.
    file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    // Allow Alphanumeric and Cyrillic characters, plus spaces and hyphens
    const name = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9а-яА-ЯёЁ\s_\-]/g, '_');
    cb(null, `${name}-${uniqueSuffix}${ext}`);
  }
});

const MEDIA_EXTENSIONS = new Set(['.mp4', '.mpeg', '.mpg', '.mov', '.avi', '.webm', '.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.weba']);

// File filter
const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedMimes: { [key: string]: string[] } = {
    image: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'],
    video: ['video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo', 'video/webm'],
    audio: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/webm', 'audio/x-m4a', 'audio/mp4', 'audio/aac', 'audio/flac', 'audio/x-wav'],
    conversation: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/webm', 'audio/x-m4a', 'audio/mp4', 'audio/aac', 'audio/flac', 'audio/x-wav', 'audio/amr', 'audio/3gpp', 'video/3gpp']
  };

  const fieldName = file.fieldname as 'image' | 'video' | 'audio' | 'conversation';
  const allowedTypes = allowedMimes[fieldName] || [];

  // Mime to'g'ri bo'lsa ham kengaytma .html/.svg bo'lishi mumkin (kengaytma originalname'dan olinadi)
  if (isActiveContentFile(file.originalname, file.mimetype)) {
    return cb(uploadRejectedError(ACTIVE_CONTENT_REJECT_MESSAGE));
  }
  // Video/audio kengaytmasi originalname'dan olinadi — mime soxta bo'lsa ham dastur (.exe) saqlanmasin
  if ((fieldName === 'video' || fieldName === 'audio') && !MEDIA_EXTENSIONS.has(normalizedExtension(file.originalname))) {
    return cb(uploadRejectedError('Faqat video yoki audio fayl qabul qilinadi'));
  }
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Fayl formati qo'llab-quvvatlanmaydi. Ruxsat etilgan formatlar: ${allowedTypes.join(', ')}`));
  }
};

// Upload middleware
export const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    ...FORM_FIELD_LIMITS,
    fileSize: 500 * 1024 * 1024 // 500MB limit
  }
});

// Rasmlar uchun alohida storage: kengaytma originalname'dan emas, mimetype'dan olinadi
// (aks holda "rasm.html" nomi bilan uploads/images ichiga HTML tushib qolishi mumkin)
const imageExtByMime: { [mime: string]: string } = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp'
};

const imageStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, imagesDir),
  filename: (req, file, cb) => {
    file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = imageExtByMime[file.mimetype] || '.png';
    const name = path.basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9а-яА-ЯёЁ\s_\-]/g, '_');
    cb(null, `${name}-${uniqueSuffix}${ext}`);
  }
});

const imageUpload = multer({
  storage: imageStorage,
  fileFilter: fileFilter,
  limits: {
    ...FORM_FIELD_LIMITS,
    fileSize: 20 * 1024 * 1024 // 20MB - rasm uchun yetarli
  }
});

// Alohida upload middleware'lar
export const uploadImage = imageUpload.single('image');
export const uploadVideo = upload.single('video');
export const uploadAudio = upload.single('audio');

// Shartnoma hujjatlari: turi va hajmi vazifa hujjatlari bilan bir xil
const documentUpload = multer({
  storage,
  limits: { ...FORM_FIELD_LIMITS, fileSize: MAX_DOCUMENT_BYTES, files: MAX_FILES_PER_UPLOAD },
  fileFilter: (_req, file, cb) => {
    const reason = documentRejectReason(Buffer.from(file.originalname, 'latin1').toString('utf8'), file.mimetype);
    if (reason) return cb(uploadRejectedError(reason));
    cb(null, true);
  },
});
export const uploadDocument = documentUpload.single('document');
export const uploadDocuments = documentUpload.array('documents');

