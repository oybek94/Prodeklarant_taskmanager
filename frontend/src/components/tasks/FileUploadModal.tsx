import toast from 'react-hot-toast';
import React, { useState, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@iconify/react';
import type { TaskStage } from './types';
import { ModalOverlay } from '../common/ModalOverlay';

interface FileUploadModalProps {
  show: boolean;
  stageName: string;
  fileName: string;
  file: File | null;
  uploading: boolean;
  uploadProgress?: number;
  selectedStageForReminder: TaskStage | null;
  onFileNameChange: (name: string) => void;
  onFileChange: (file: File | null) => void;
  onUpload: () => void;
  onSkipValidation: () => void;
  onClose: () => void;
}

const VALID_EXTENSIONS = ['.pdf', '.jpg', '.jpeg'];
const VALID_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/pjpeg'];

export default function FileUploadModal({
  show,
  stageName,
  fileName,
  file,
  uploading,
  uploadProgress = 0,
  selectedStageForReminder,
  onFileNameChange,
  onFileChange,
  onUpload,
  onSkipValidation,
  onClose,
}: FileUploadModalProps) {
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Helpers
  const isCertStage = stageName === 'Sertifikat olib chiqish';
  const isInvoice = stageName === 'Invoys';
  const isST = stageName === 'ST' || (isCertStage && fileName === 'ST');
  const displayTitle = isInvoice ? 'Invoice' : isCertStage ? fileName || 'ST' : stageName;

  const validateFile = (f: File): boolean => {
    const name = f.name.toLowerCase();
    const type = f.type.toLowerCase();
    const hasValidExt = VALID_EXTENSIONS.some(ext => name.endsWith(ext));
    const hasValidMime = VALID_MIME_TYPES.includes(type) || type === '';
    return hasValidExt || hasValidMime;
  };

  const handleFileSelect = (f: File) => {
    if (!validateFile(f)) {
      toast.error('Faqat PDF va JPG fayllar qabul qilinadi');
      return;
    }
    onFileChange(f);
    // Auto-fill name
    const defaultName = isInvoice ? 'Invoice' : isCertStage ? fileName || 'ST' : stageName;
    if (!fileName || fileName === stageName || fileName === defaultName) {
      onFileNameChange(f.name);
    }
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) handleFileSelect(droppedFile);
  }, [fileName]);

  const getFileIcon = () => {
    if (!file) return 'solar:file-send-bold-duotone';
    const name = file.name.toLowerCase();
    if (name.endsWith('.pdf')) return 'solar:document-text-bold-duotone';
    return 'solar:gallery-bold-duotone';
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Solid color based on stage type
  const headerBgClass = isST
    ? 'bg-orange-600'
    : isInvoice
      ? 'bg-blue-600'
      : 'bg-emerald-600';

  const accentColor = isST ? 'orange' : isInvoice ? 'blue' : 'emerald';

  return (
    <AnimatePresence>
      {show && stageName && (
    <ModalOverlay
      onClose={onClose}
      label={`${displayTitle} yuklash`}
      dismissible={!uploading}
      className="z-[110]"
    >
      <motion.div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full mx-4 overflow-hidden max-w-lg"
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Header */}
        <div className={`${headerBgClass} px-6 py-5 text-white`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                <Icon icon="solar:cloud-upload-bold-duotone" className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold">{displayTitle} yuklash</h3>
                <p className="text-white/80 text-xs mt-0.5">
                  {isCertStage ? 'Sertifikat olib chiqish' : stageName} — PDF yoki JPG
                </p>
              </div>
            </div>
            <button aria-label="Yopish" onClick={onClose} className="p-1.5 hover:bg-white/20 rounded-lg transition-colors">
              <Icon icon="solar:close-circle-bold-duotone" className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6">
          {/* Document name / type */}
          <div className="mb-5">
            <label htmlFor="file-upload-modal-1" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
              {isCertStage ? 'Sertifikat turi' : 'Hujjat nomi'}
            </label>
            {isCertStage ? (
              <div className="flex gap-2">
                {['ST', 'Fito'].map((type) => (
                  <button
                    key={type}
                    onClick={() => onFileNameChange(type)}
                    className={`flex-1 px-4 py-3 rounded-xl border-2 font-semibold text-sm transition-all ${
                      fileName === type
                        ? `border-${accentColor}-500 bg-${accentColor}-50 text-${accentColor}-700 shadow-sm`
                        : 'border-gray-200 bg-gray-50 text-gray-500 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <Icon
                        icon={type === 'ST' ? 'solar:shield-check-bold-duotone' : 'solar:leaf-bold-duotone'}
                        className="w-4 h-4"
                      />
                      {type === 'ST' ? 'ST sertifikati' : 'Fito sertifikati'}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <input id="file-upload-modal-1"
                type="text"
                value={fileName}
                onChange={(e) => onFileNameChange(e.target.value)}
                className="w-full px-4 py-2.5 border-2 border-gray-200 dark:border-slate-700 dark:bg-slate-800 rounded-xl focus:ring-0 focus:border-indigo-500 transition-colors outline-none text-sm"
                placeholder={isInvoice ? 'Invoice' : stageName}
              />
            )}
          </div>

          {/* File drop zone */}
          <div className="mb-5">
            <label htmlFor="file-upload-modal-2" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
              Fayl tanlash
            </label>
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`focus-within:ring-2 focus-within:ring-indigo-500 relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                dragActive
                  ? `border-${accentColor}-400 bg-${accentColor}-50`
                  : file
                    ? 'border-green-300 bg-green-50/50'
                    : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'
              }`}
            >
              <input id="file-upload-modal-2"
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf,.jpg,.jpeg,image/jpeg,image/jpg"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileSelect(f);
                }}
                onClick={(e) => e.stopPropagation()}
                aria-label="Fayl tanlash (PDF yoki JPG)"
                className="sr-only"
              />

              {file ? (
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Icon icon={getFileIcon()} className="w-6 h-6 text-green-600" />
                  </div>
                  <div className="text-left flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-800 truncate">{file.name}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{formatFileSize(file.size)}</p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onFileChange(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    type="button"
                    aria-label="Tanlangan faylni olib tashlash"
                    className="p-1.5 hover:bg-red-100 text-gray-400 hover:text-red-500 rounded-lg transition-colors"
                  >
                    <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div>
                  <div className="w-14 h-14 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
                    <Icon icon="solar:cloud-upload-bold-duotone" className="w-7 h-7 text-gray-400" />
                  </div>
                  <p className="text-sm font-medium text-gray-600">
                    Faylni bu yerga tashlang yoki{' '}
                    <span className={`text-${accentColor}-600 font-semibold`}>tanlang</span>
                  </p>
                  <p className="text-xs text-gray-400 mt-1">PDF, JPG formatlar qabul qilinadi</p>
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2.5">
            <div className="flex gap-2.5">
              <button
                onClick={onUpload}
                disabled={!file || uploading}
                className={`flex-1 px-4 py-3 ${headerBgClass} text-white rounded-xl font-semibold text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 flex items-center justify-center gap-2`}
              >
                {uploading ? (
                  <>
                    <Icon icon="solar:refresh-bold-duotone" className="w-4 h-4 animate-spin" />
                    Yuklanmoqda... {uploadProgress > 0 ? `${uploadProgress}%` : ''}
                  </>
                ) : (
                  <>
                    <Icon icon="solar:check-circle-bold-duotone" className="w-4 h-4" />
                    Yuklash va tayyor qilish
                  </>
                )}
              </button>
              <button
                onClick={onClose}
                className="px-5 py-3 bg-gray-100 text-gray-600 rounded-xl font-medium text-sm hover:bg-gray-200 transition-colors"
              >
                Bekor
              </button>
            </div>

            {/* Upload Progress Bar */}
            {uploading && (
              <div className="mt-1">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-gray-600 dark:text-gray-400">Yuklash jarayoni</span>
                  <span className="text-xs font-bold text-gray-700 dark:text-gray-300">{uploadProgress}%</span>
                </div>
                <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${headerBgClass} transition-all duration-300 ease-out`}
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
            {selectedStageForReminder && (
              <button
                onClick={onSkipValidation}
                className="w-full px-4 py-2.5 bg-orange-50 text-orange-600 border border-orange-200 rounded-xl font-medium text-sm hover:bg-orange-100 transition-colors flex items-center justify-center gap-2"
              >
                <Icon icon="solar:skip-next-bold-duotone" className="w-4 h-4" />
                O'tkazib yuborish va tayyor qilish
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </ModalOverlay>
      )}
    </AnimatePresence>
  );
}
