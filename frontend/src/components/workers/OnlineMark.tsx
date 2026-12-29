/** Rangning o'zi yetarli emas: yonida so'zi ham turadi */
export function OnlineMark({ online }: { online: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-emerald-600 dark:bg-emerald-400' : 'border-2 border-[#5B6472] dark:border-gray-400'}`} />
      {online ? 'Onlayn' : 'Oflayn'}
    </span>
  );
}
