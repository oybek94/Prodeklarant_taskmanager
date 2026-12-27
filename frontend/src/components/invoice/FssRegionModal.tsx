import { useEffect, useMemo, useRef } from 'react';
import { Icon } from '@iconify/react';
import type { RegionCode } from './types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface FssRegionModalProps {
  regionCodes: RegionCode[];
  regionCodesLoading: boolean;
  regionSearch: string;
  setRegionSearch: (v: string) => void;
  currentRegionName: string;
  currentRegionInternalCode: string;
  onSelect: (region: RegionCode) => void;
  onClose: () => void;
  onReload: () => void;
}

/**
 * Tuman tanlash oynasi (FSS — fitosanitar sertifikat kodi shu tumandan olinadi).
 */
export function FssRegionModal({
  regionCodes,
  regionCodesLoading,
  regionSearch,
  setRegionSearch,
  currentRegionName,
  currentRegionInternalCode,
  onSelect,
  onClose,
  onReload,
}: FssRegionModalProps) {
  const filteredRegionCodes = useMemo(() => {
    if (!regionSearch.trim()) return regionCodes;
    const q = regionSearch.toLowerCase();
    return regionCodes.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.internalCode.toLowerCase().includes(q) ||
        r.externalCode.toLowerCase().includes(q)
    );
  }, [regionCodes, regionSearch]);

  const isCurrent = (region: RegionCode) =>
    region.name === currentRegionName && (!currentRegionInternalCode || region.internalCode === currentRegionInternalCode);
  const currentRef = useRef<HTMLButtonElement>(null);
  // Ro'yxat uzun: hozirgi tuman ochilishi bilan ko'rinib tursin
  useEffect(() => {
    if (!regionCodesLoading) currentRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [regionCodesLoading]);

  return (
    <Modal
      title="Tumanni tanlang"
      size="md"
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onReload}>Qayta yuklash</Button>
          <Button type="button" variant="secondary" onClick={onClose}>Bekor qilish</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <label htmlFor="fss-region-modal-1" className="mb-1 block text-sm font-medium text-gray-700">
            Qidirish
          </label>
          <input id="fss-region-modal-1"
            type="text"
            autoFocus
            value={regionSearch}
            onChange={(e) => setRegionSearch(e.target.value)}
            placeholder="Tuman nomi yoki kodi"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="text-sm text-gray-600">
          Tanlangan: {currentRegionName || '—'}
          {currentRegionInternalCode ? ` (${currentRegionInternalCode})` : ''}
        </div>

        <div className="max-h-[45vh] overflow-y-auto rounded-lg border border-gray-200">
          {regionCodesLoading ? (
            <div className="p-4 text-sm text-gray-500">Yuklanmoqda...</div>
          ) : filteredRegionCodes.length === 0 ? (
            <div className="p-4 text-sm text-gray-500">Natija topilmadi</div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredRegionCodes.map((region) => {
                const current = isCurrent(region);
                return (
                  <button
                    key={region.id}
                    ref={current ? currentRef : undefined}
                    type="button"
                    onClick={() => onSelect(region)}
                    aria-current={current || undefined}
                    className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors ${
                      current ? 'bg-indigo-50 dark:bg-indigo-500/15' : 'hover:bg-gray-50'
                    }`}
                  >
                    <span className={`flex items-center gap-1.5 text-sm text-gray-800 ${current ? 'font-semibold' : 'font-medium'}`}>
                      {current && <Icon icon="solar:check-circle-bold-duotone" className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />}
                      {region.name}
                    </span>
                    <span className="whitespace-nowrap text-xs text-gray-600">
                      {region.internalCode} / {region.externalCode}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
