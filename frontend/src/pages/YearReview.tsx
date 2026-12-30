import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { ResourceBody } from '../components/common/ResourceCard';
import { CARD, FIELD, LINK, MUTED, PRIMARY, SECONDARY } from '../components/common/ui';
import { useResource } from '../components/common/useResource';
import { roleLabel } from '../components/workers/roles';
import { highlights, openedText, type YearReview as Review } from '../components/year/slides';
import apiClient from '../lib/api';
import { confirmAction } from '../lib/confirmAction';
import { formatCount } from '../lib/formatCount';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { useLeaveGuard } from '../utils/useLeaveGuard';

interface Worker { id: number; name: string; role: string; unit: Review['unit']; total: number; thanks: string | null; goal: number | null }
interface Opening { openedAt: string | null; star: string | null }
interface ReviewList extends Opening { year: number; canStart: boolean; workers: Worker[] }

const MAX_THANKS = 500;
const CELL = 'px-4 py-3 align-middle';
const totalText = ({ total, unit }: Worker): string => `${formatCount(total)} ${unit === 'CALL' ? "qo'ng'iroq" : 'fura'}`;

/** Direktor aniq bir ishni eslab yozishi uchun */
function Reminder({ workerId }: { workerId: number }) {
  const resource = useResource<Review>(`/year-review/${workerId}`);
  return (
    <div className="rounded-xl bg-[#EAF2FA] px-4 py-3.5 text-[15px] leading-6 dark:bg-[#1D3A57]">
      <h3 className="m-0 text-[15px] font-semibold">Nimasini eslash mumkin</h3>
      <ResourceBody title="Yutuqlari" resource={resource}>
        {(review) => {
          const facts = highlights(review);
          return facts.length > 0
            ? <ul className="m-0 mt-1 list-none p-0">{facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
            : <p className="m-0 mt-1">Bu yil raqamlari kam, istoriyasida rahmatingiz asosiy o'rinda turadi.</p>;
        }}
      </ResourceBody>
    </div>
  );
}

interface EditorProps { worker: Worker; draft: string; onDraft: (text: string) => void; onSaved: (thanks: string | null) => void }

function Editor({ worker, draft, onDraft, onSaved }: EditorProps) {
  const [saving, setSaving] = useState(false);
  const dirty = draft.trim() !== (worker.thanks ?? '');
  const save = async () => {
    setSaving(true);
    try {
      const { data } = await apiClient.put<{ thanks: string | null }>(`/year-review/${worker.id}/thanks`, { thanks: draft });
      onSaved(data.thanks);
      toast.success(data.thanks ? `${worker.name}: rahmat saqlandi` : `${worker.name}: rahmat olib tashlandi`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Rahmat saqlanmadi'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <h2 className="m-0 text-[22px] leading-7 font-bold tracking-tight [overflow-wrap:anywhere]">{worker.name}ga rahmat</h2>
      <Reminder key={worker.id} workerId={worker.id} />
      <div className="flex flex-col gap-2">
        <label htmlFor="thanks" className="text-[15px] font-semibold">Bir-ikki jumla, o'z so'zingiz bilan</label>
        <textarea id="thanks" maxLength={MAX_THANKS} value={draft} onChange={(e) => onDraft(e.target.value)} aria-describedby="thanks-count" className={`${FIELD} h-auto min-h-36 resize-y py-3 leading-6 lg:text-base`} />
        <p id="thanks-count" className={`m-0 text-sm tabular-nums ${MUTED}`}>{draft.length} / {MAX_THANKS} belgi</p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" disabled={!dirty || saving} onClick={() => void save()} className={`${PRIMARY} flex-1 basis-32`}>{saving ? 'Saqlanmoqda…' : dirty ? 'Saqlash' : worker.thanks ? 'Saqlangan' : 'Saqlash'}</button>
        {/* Saqlanmagan matn istoriyada ko'rinmasdi */}
        {!dirty && <Link to={`/yilim/${worker.id}`} className={`${SECONDARY} flex-1 basis-44 no-underline`}><Icon icon="solar:play-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />Istoriyasini ko'rish</Link>}
      </div>
    </>
  );
}

/** Medallar va istoriya faqat shu tugma bilan chiqadi: direktor hamma yig'ilganda bosadi */
function StartPanel({ list, missing, dirty, reload }: { list: ReviewList; missing: number; dirty: boolean; reload: () => void }) {
  const { year, openedAt, star, canStart } = list;
  const [starting, setStarting] = useState(false);
  const start = async () => {
    const warnings = [missing > 0 && `${missing} xodimga rahmat yozilmagan.`, dirty && 'Yozgan rahmatingiz hali saqlanmagan.'].filter(Boolean).join(' ');
    const sure = await confirmAction({
      title: 'Yil yakuni hozir boshlansinmi?',
      message: `${warnings && `${warnings} `}Dekabr, 4-chorak va yil medallari mukofot puli bilan beriladi, istoriya hamma xodimga ochiladi. Bundan keyingi ish yil deklarantini o'zgartirmaydi. Buni qaytarib bo'lmaydi.`,
      confirmLabel: 'Boshlash',
      tone: 'primary',
    });
    if (!sure) return;
    setStarting(true);
    try {
      const { data } = await apiClient.post<Opening>('/year-review/start');
      toast.success(data.star ? `Boshlandi. Yil deklaranti: ${data.star}` : 'Boshlandi');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Yil yakuni boshlanmadi'));
    } finally {
      setStarting(false);
      reload();
    }
  };
  return (
    <section aria-label="Boshlash" className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl bg-[#062B52] px-6 py-5 text-[#FFFFFF]">
      <div className="min-w-0 flex-1 basis-80">
        <h2 className="m-0 text-[22px] leading-7 font-bold tracking-tight [overflow-wrap:anywhere]">{!openedAt ? "Hamma yig'ilganda boshlang" : star ? `Yil deklaranti: ${star}` : 'Yil yakuni boshlangan'}</h2>
        <p className="m-0 mt-1 max-w-3xl text-[#DCE9F7]">{openedAt
          ? `${openedText(openedAt)} da boshlangan. Istoriya xodimlarga ochiq, yangi yozgan rahmatingiz darrov ko'rinadi.`
          : "Yil deklaranti aniqlanib, uning ekranida parda chiqadi. Hamma xodimga «Mening yilim» istoriyasi ochiladi. Siz bosmaguncha hech narsa chiqmaydi."}</p>
      </div>
      {!openedAt && (!canStart
        ? <p className="m-0 font-semibold">25-dekabrdan boshlash mumkin</p>
        : <button type="button" disabled={starting} onClick={() => void start()} className="flex h-14 flex-none cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FFCB57] px-8 text-lg font-bold text-[#062B52] transition-colors hover:bg-[#FFD980] disabled:cursor-default disabled:opacity-60 max-sm:w-full"><Icon icon="solar:play-bold-duotone" className="h-6 w-6" aria-hidden="true" />{starting ? 'Boshlanmoqda…' : 'Boshlash'}</button>)}
    </section>
  );
}

function Content({ list, reload }: { list: ReviewList; reload: () => void }) {
  const { workers, year } = list;
  const open = list.openedAt !== null;
  const [chosenId, setChosenId] = useState<number | null>(null);
  /** Boshqa xodimga o'tilsa ham yozilgani yo'qolmaydi */
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const editorRef = useRef<HTMLElement>(null);
  const chosen = workers.find(({ id }) => id === chosenId) ?? workers.find(({ thanks }) => !thanks) ?? workers[0];
  const isDirty = ({ id, thanks }: Worker): boolean => drafts[id] !== undefined && drafts[id].trim() !== (thanks ?? '');
  const dirty = workers.some(isDirty);
  useLeaveGuard(dirty, 'Yozilgan rahmat saqlanmagan');
  const written = workers.filter(({ thanks }) => thanks).length;

  // Telefonda yozish joyi jadval ostida: tanlangach unga suriladi
  useEffect(() => { if (chosenId !== null) editorRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }); }, [chosenId]);

  if (!chosen) return <p className={`m-0 py-10 text-center ${MUTED}`}>Faol xodim yo'q</p>;
  return (
    <div className="mt-2 flex flex-col gap-6">
      <StartPanel list={list} missing={workers.length - written} dirty={dirty} reload={reload} />
      <div className="flex w-80 max-w-full flex-col gap-2">
        <p id="written" className="m-0 font-semibold tabular-nums">{workers.length} xodimdan {written} tasiga rahmat yozildi</p>
        <progress aria-labelledby="written" max={workers.length} value={written} className="year-goal h-2 w-full" />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.75fr)_minmax(340px,1fr)]">
        <div className="overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white dark:border-gray-700 dark:bg-gray-800">
          <table className="w-full border-collapse text-[15px]">
            <thead className={`border-b border-[#E3E6EB] text-left text-sm dark:border-gray-700 ${MUTED}`}>
              <tr>
                <th scope="col" className={`${CELL} font-semibold`}>Xodim</th>
                <th scope="col" className={`${CELL} font-semibold max-md:hidden`}>{year}-yilda</th>
                <th scope="col" className={`${CELL} font-semibold`}>Rahmat</th>
                <th scope="col" className={`${CELL} font-semibold max-md:hidden`}>{year + 1} maqsadi</th>
                <th scope="col" className={CELL}><span className="sr-only">Amal</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E6EB] dark:divide-gray-700">
              {workers.map((worker) => {
                const active = worker.id === chosen.id;
                return (
                  <tr key={worker.id} className={active ? 'bg-[#EAF2FA] dark:bg-[#1D3A57]' : ''}>
                    <th scope="row" className={`${CELL} text-left font-normal`}>
                      <span className="block font-semibold [overflow-wrap:anywhere]">{worker.name}</span>
                      <span className={`block text-sm ${MUTED}`}>{roleLabel(worker.role)}<span className="md:hidden">, {totalText(worker)}</span></span>
                    </th>
                    <td className={`${CELL} whitespace-nowrap tabular-nums max-md:hidden`}>{totalText(worker)}</td>
                    <td className={CELL}>
                      {isDirty(worker) ? <span className="font-medium">Saqlanmagan</span>
                        : worker.thanks ? <span className={`inline-flex items-center gap-1.5 font-semibold ${LINK}`}><Icon icon="solar:check-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />Yozilgan</span>
                          : <span className={MUTED}>Yozilmagan</span>}
                    </td>
                    <td className={`${CELL} tabular-nums max-md:hidden`}>{worker.goal === null ? <span className={MUTED}>—</span> : `${formatCount(worker.goal)} ${worker.unit === 'CALL' ? 'mijoz' : 'fura'}`}</td>
                    <td className={`${CELL} text-right`}>
                      <button type="button" aria-pressed={active} aria-label={`${worker.thanks ? 'Tahrirlash' : 'Yozish'}: ${worker.name}`} onClick={() => setChosenId(worker.id)} className={SECONDARY}>{worker.thanks ? 'Tahrirlash' : 'Yozish'}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!open && <p className={`m-0 border-0 border-t border-solid border-[#E3E6EB] px-4 py-3 text-sm dark:border-gray-700 ${MUTED}`}>Maqsad xodim istoriyani oxirigacha ko'rib, uni tanlagach chiqadi.</p>}
        </div>
        <section ref={editorRef} aria-label="Rahmat yozish" className={`${CARD} flex flex-col gap-4 xl:sticky xl:top-4`}>
          <Editor
            key={chosen.id}
            worker={chosen}
            draft={drafts[chosen.id] ?? chosen.thanks ?? ''}
            onDraft={(text) => { setChosenId(chosen.id); setDrafts((prev) => ({ ...prev, [chosen.id]: text })); }}
            onSaved={(thanks) => { setChosenId(chosen.id); setDrafts((prev) => ({ ...prev, [chosen.id]: thanks ?? '' })); reload(); }}
          />
        </section>
      </div>
    </div>
  );
}

/** Direktor: yil yakuni istoriyasiga rahmat yozish va xodimlar maqsadini ko'rish */
export default function YearReview() {
  const resource = useResource<ReviewList>('/year-review');
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 text-[#151A22] dark:text-gray-100">
      <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Yil yakuni{resource.data && `, ${resource.data.year}`}</h1>
      <ResourceBody title="Yil yakuni" resource={resource}>{(list) => <Content list={list} reload={resource.reload} />}</ResourceBody>
    </div>
  );
}
