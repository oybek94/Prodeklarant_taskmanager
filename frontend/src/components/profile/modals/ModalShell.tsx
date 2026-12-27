import React from 'react';
import { ModalOverlay } from '../../common/ModalOverlay';

export default function ModalShell({ children, label, onClose }: { children: React.ReactNode; label: string; onClose: () => void }) {
  return (
    <ModalOverlay onClose={onClose} label={label}>
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 max-w-lg w-full mx-4 border border-gray-200 dark:border-gray-700"
        style={{ animation: 'modalFadeIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </ModalOverlay>
  );
}
