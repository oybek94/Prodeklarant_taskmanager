import React from 'react';
import { Icon } from '@iconify/react';
import type { Branch, Invoice } from './types';

// Ish holati kapsulasi (Invoyslar ro'yxati va mijoz oynasi): nuqta + yorliq (ko'k, sariq, yashil-teal)
const STATUS_PILL = {
  new: { bg: 'bg-[#E8EDFB] dark:bg-[#2B4BB0]/20', text: 'text-[#2B4BB0] dark:text-[#9DB4FF]', dot: 'bg-[#2B4BB0] dark:bg-[#9DB4FF]' },
  run: { bg: 'bg-[#FDF1DC] dark:bg-[#C27A0E]/20', text: 'text-[#8A5300] dark:text-[#F5C26B]', dot: 'bg-[#8A5300] dark:bg-[#F5C26B]' },
  done: { bg: 'bg-[#E3F3F1] dark:bg-[#0B6E6E]/25', text: 'text-[#0B6E6E] dark:text-[#5FD0C8]', dot: 'bg-[#0B6E6E] dark:bg-[#5FD0C8]' },
  none: { bg: 'bg-gray-100 dark:bg-slate-800/50', text: 'text-gray-500 dark:text-slate-400', dot: 'bg-gray-400' },
} as const;

/** `onClick` berilmasa oddiy belgi: butun qatori bosiladigan ro'yxatda ikkinchi tugma bo'lmasin */
export const StatusPill = ({ status, onClick }: { status: string | undefined, onClick?: (e: React.MouseEvent) => void }) => {
  const { text, tone } = (() => {
    if (!status) return { text: '—', tone: 'none' as const };
    switch (status.toUpperCase()) {
      case 'BOSHLANMAGAN': return { text: 'Boshlanmagan', tone: 'new' as const };
      case 'JARAYONDA': return { text: 'Jarayonda', tone: 'run' as const };
      case 'TAYYOR': return { text: 'Tayyor', tone: 'run' as const };
      case 'TEKSHIRILGAN': return { text: 'Tekshirilgan', tone: 'run' as const };
      case 'TOPSHIRILDI': return { text: 'Topshirildi', tone: 'run' as const };
      case 'YAKUNLANDI': return { text: 'Yakunlandi', tone: 'done' as const };
      default: return { text: status, tone: 'none' as const };
    }
  })();
  const c = STATUS_PILL[tone];
  const look = `inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-semibold whitespace-nowrap ${c.bg} ${c.text}`;
  const content = <><span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${c.dot}`}></span>{text}</>;
  if (!onClick) return <span className={`${look} shrink-0`}>{content}</span>;
  return (
    <button type="button" onClick={onClick} title="Jarayonlar (task tafsilotlari)" className={`${look} transition-opacity hover:opacity-80`}>
      {content}
    </button>
  );
};

/** Yakunlanmagan ishdagi xatolar soni va qaysi bosqichlarda ekani; xato bo'lmasa null */
const stageErrors = (task: Invoice['task']): { count: number; stages: string } | null => {
  const count = task?._count?.errors ?? 0;
  if (count === 0 || task?.status === 'YAKUNLANDI') return null;
  return { count, stages: [...new Set((task?.errors ?? []).map(({ stageName }) => stageName))].join(', ') };
};

// Bosqichlar chizig'i: bajarilgan = yashil, navbatdagi = sariq (xatolik bo'lsa qizil), qolgani kulrang.
// Xato rangning o'zi bilan aytilmaydi: soni va bosqichi ostida yoziladi
/** `lead` — chiziq ustida, son bilan bir qatorda turadigan belgi (tor jadvalda holat shu yerga ko'chadi) */
export const StageProgress = ({ task, lead }: { task: Invoice['task']; lead?: React.ReactNode }) => {
  const stages = task?.stages;
  const taskStatus = task?.status;
  const errors = stageErrors(task);
  const total = stages?.length ?? 0;
  if (!stages || total === 0) return lead ? <>{lead}</> : <span className="text-sm text-gray-400">—</span>;
  const done = stages.filter((s) => s.status === 'TAYYOR').length;
  const finished = taskStatus === 'YAKUNLANDI' || done === total;
  const activeIdx = finished ? -1 : done;
  const notStarted = taskStatus === 'BOSHLANMAGAN' && done === 0;
  const activeColor = errors ? 'bg-[#B42318]' : notStarted ? 'bg-[#DDE1E7] dark:bg-slate-600' : 'bg-[#C27A0E]';
  const count = `${finished ? total : done} / ${total}`;
  return (
    <div className="min-w-[130px]">
      {lead && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          {lead}
          <span className="text-xs whitespace-nowrap tabular-nums text-[#5B6472] dark:text-gray-400">{count}<span className="sr-only"> bosqich</span></span>
        </div>
      )}
      <div className="flex gap-[3px]">
        {stages.map((_, i) => (
          <div
            key={i}
            className={`flex-1 h-1.5 rounded-[3px] ${i < done || finished ? 'bg-[#0B6E6E]' : i === activeIdx ? activeColor : 'bg-[#DDE1E7] dark:bg-slate-600'}`}
          />
        ))}
      </div>
      {!lead && <div className="text-xs text-[#5B6472] dark:text-gray-400 mt-1.5">{count} bosqich</div>}
      {errors && (
        <div className="mt-1 flex items-start gap-1 text-xs font-semibold text-[#B42318] dark:text-[#F97066]">
          <Icon icon="solar:danger-triangle-bold-duotone" className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{errors.count} ta xato{errors.stages && `: ${errors.stages}`}</span>
        </div>
      )}
    </div>
  );
};

const FILIAL_CELL_COLORS = [
  'bg-indigo-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 border border-transparent dark:border-blue-800/50',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 border border-transparent dark:border-emerald-800/50',
  'bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400 border border-transparent dark:border-violet-800/50',
];

export const getBranchCellClass = (branchName: string | undefined, branchId: number | undefined, branches: Branch[]): string => {
  if (!branchName) return 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-400 border border-transparent dark:border-slate-700';
  if (branchName === 'Oltiariq') return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400 border border-transparent dark:border-amber-800/50';
  if (branchName === 'Toshkent') return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 border border-transparent dark:border-blue-800/50';
  if (branchName === 'Sirdaryo' || branchName?.includes('irdaryo')) return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 border border-transparent dark:border-emerald-800/50';
  if (branchName === 'Surxondaryo' || branchName?.includes('Surxon')) return 'bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400 border border-transparent dark:border-violet-800/50';
  const sorted = [...(branches || [])].sort((a, b) => a.id - b.id);
  const idx = branchId != null ? sorted.findIndex((b) => b.id === branchId) : -1;
  if (idx >= 0) return FILIAL_CELL_COLORS[idx % FILIAL_CELL_COLORS.length];
  return 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-400 border border-transparent dark:border-slate-700';
};
