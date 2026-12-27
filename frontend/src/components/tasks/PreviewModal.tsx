import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { Icon } from '@iconify/react';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface PreviewModalProps {
  previewDocument: { url: string; type: string; name: string } | null;
  onClose: () => void;
}

const PreviewModal: React.FC<PreviewModalProps> = ({ previewDocument, onClose }) => {
  return (
    <AnimatePresence>
      {previewDocument && (
        <Modal
          title={previewDocument.name}
          size="full"
          className="z-[120] bg-black/75"
          onClose={onClose}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={onClose}>Yopish</Button>
              {/* Fayl allaqachon brauzerda (blob): qayta so'ralmaydi, asl nomi bilan saqlanadi */}
              <a
                href={previewDocument.url}
                download={previewDocument.name}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700"
              >
                <Icon icon="solar:download-minimalistic-bold-duotone" className="h-4 w-4" aria-hidden="true" />
                Yuklab olish
              </a>
            </>
          }
        >
          <div className="flex min-h-[400px] items-center justify-center">
            {previewDocument.type?.includes('image') ? (
              <img
                src={previewDocument.url}
                alt={previewDocument.name}
                className="max-h-[70vh] max-w-full object-contain"
              />
            ) : previewDocument.type?.includes('pdf') ? (
              <iframe
                src={previewDocument.url}
                className="h-[70vh] w-full border-0"
                title={previewDocument.name}
              />
            ) : previewDocument.type?.includes('video') ? (
              <video src={previewDocument.url} controls className="max-h-[70vh] max-w-full">
                Sizning brauzeringiz video elementini qo&apos;llab-quvvatlamaydi.
              </video>
            ) : previewDocument.type?.includes('audio') ? (
              <audio src={previewDocument.url} controls className="w-full">
                Sizning brauzeringiz audio elementini qo&apos;llab-quvvatlamaydi.
              </audio>
            ) : (
              <p className="text-center text-gray-600">Bu fayl turini dasturda ko&apos;rib bo&apos;lmaydi. Uni yuklab olib oching.</p>
            )}
          </div>
        </Modal>
      )}
    </AnimatePresence>
  );
};

export default PreviewModal;
