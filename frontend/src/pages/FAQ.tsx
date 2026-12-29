import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';
import { CARD, DANGER, FIELD, ICON_BUTTON, MUTED, PRIMARY, SECONDARY, choice } from '../components/common/ui';
import { useResource } from '../components/common/useResource';
import { AskWindow } from '../components/faq/AskWindow';
import { FaqRow, type FaqAdminActions } from '../components/faq/FaqRow';
import { FaqWindow } from '../components/faq/FaqWindow';
import { groupByTopic, moveQuestion, moveTopic, searchFaq, searchWords, type FaqItem } from '../components/faq/faqText';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../lib/api';
import { confirmAction } from '../lib/confirmAction';
import { apiErrorMessage } from '../utils/apiErrorMessage';

type OpenWindow = { kind: 'ask' | 'add'; question: string } | { kind: 'edit'; item: FaqItem };

const LIST = 'm-0 list-none overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white p-0 dark:border-gray-700 dark:bg-gray-800';

/** Fokus suriladigan qator bilan birga yo'qolmasin; chetga yetib tugma o'chsa, qarama-qarshisiga o'tadi */
const keepFocus = (...ids: string[]) => requestAnimationFrame(() => {
  ids.map((id) => document.getElementById(id) as HTMLButtonElement | null).find((button) => button && !button.disabled)?.focus();
});

/** Yordam: xodim savolga javobni o'zi topadi, topolmasa adminlarga yuboradi. Ochiq savol manzilda turadi (?savol=12) */
export default function FAQ() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const { data, status, reload } = useResource<FaqItem[]>('/faq');
  const [params, setParams] = useSearchParams();
  const linked = Number(params.get('savol')) || null;
  const [openIds, setOpenIds] = useState<ReadonlySet<number>>(() => new Set(linked ? [linked] : []));
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState<string | null>(null);
  const [openWindow, setOpenWindow] = useState<OpenWindow | null>(null);
  const [order, setOrder] = useState<number[] | null>(null);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const scrollTo = useRef(linked);
  const [entryLink] = useState(linked);

  const setLinked = (id: number | null) => setParams(id ? { savol: String(id) } : {}, { replace: true });

  // Bildirishnomadagi savol: admin bossa, forma shu savol bilan ochiladi
  const asked = params.get('yangi');
  useEffect(() => {
    if (asked === null) return;
    if (isAdmin && asked.trim()) setOpenWindow((current) => current ?? { kind: 'add', question: asked });
    setParams({}, { replace: true });
  }, [asked, isAdmin, setParams]);

  useEffect(() => {
    setOrder(null);
    const target = data && scrollTo.current ? document.getElementById(`savol-${scrollTo.current}`) : null;
    if (!target) return;
    scrollTo.current = null;
    target.scrollIntoView?.({ block: 'start' });
  }, [data]);

  const items = useMemo(() => {
    if (!data || !order) return data ?? [];
    const place = new Map(order.map((id, i) => [id, i]));
    return [...data].sort((a, b) => (place.get(a.id) ?? order.length) - (place.get(b.id) ?? order.length));
  }, [data, order]);
  const groups = useMemo(() => groupByTopic(items), [items]);
  const topics = groups.filter((group) => group.key).map((group) => group.label);
  const words = searchWords(search);
  const searching = words.length > 0;
  const chosen = topic === null ? undefined : groups.find((group) => group.key === topic);
  const found = searching ? searchFaq(chosen?.items ?? items, words) : [];
  const foundElsewhere = searching && chosen && found.length === 0 ? searchFaq(items, words).length : 0;

  const toggle = (id: number) => {
    const next = new Set(openIds);
    if (!next.delete(id)) next.add(id);
    setOpenIds(next);
    if (next.has(id)) setLinked(id);
    else if (linked === id) setLinked(null);
  };

  const showSaved = (id: number) => {
    setOpenWindow(null);
    setSearch('');
    setTopic(null);
    setOpenIds(new Set(openIds).add(id));
    setLinked(id);
    scrollTo.current = id;
    reload();
  };

  const remove = async (item: FaqItem) => {
    if (!(await confirmAction({ title: "Savol o'chirilsinmi?", message: `"${item.question}" va uning javobi butunlay o'chadi. Qayta tiklab bo'lmaydi.`, confirmLabel: "O'chirish" }))) return;
    try {
      await apiClient.delete(`/faq/${item.id}`);
      toast.success("Savol o'chirildi");
      if (linked === item.id) setLinked(null);
    } catch (error) {
      toast.error(apiErrorMessage(error, "Savol o'chirilmadi"));
    }
    reload();
  };

  // Tartib darhol ko'rinadi, serverga esa navbat bilan boradi: ketma-ket bosilganda eskisi yangisidan keyin yozilmasin
  const saveOrder = (ids: number[] | null) => {
    if (!ids) return;
    const before = order;
    setOrder(ids);
    saving.current = saving.current.then(() => apiClient.put('/faq/order', { ids })).catch((error: unknown) => {
      toast.error(apiErrorMessage(error, 'Tartib saqlanmadi'));
      setOrder(before);
      reload();
    });
  };

  const row = (item: FaqItem, place?: { isFirst: boolean; isLast: boolean }) => {
    const admin: FaqAdminActions | undefined = isAdmin ? {
      edit: () => setOpenWindow({ kind: 'edit', item }),
      remove: () => void remove(item),
      ...(place && {
        ...place,
        move: (delta) => {
          saveOrder(moveQuestion(groups, item.id, delta));
          const buttons = [`yuqoriga-${item.id}`, `pastga-${item.id}`];
          keepFocus(...(delta < 0 ? buttons : buttons.reverse()));
        },
      }),
    } : undefined;
    return <FaqRow key={item.id} item={item} open={openIds.has(item.id)} words={words} admin={admin} onToggle={() => toggle(item.id)} />;
  };

  const askButton = (question: string, className: string) => (isAdmin
    ? <button type="button" onClick={() => setOpenWindow({ kind: 'add', question })} className={className}>Savol qo'shish</button>
    : <button type="button" onClick={() => setOpenWindow({ kind: 'ask', question })} className={className}>Savol yuborish</button>);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 text-[#151A22] dark:text-gray-100">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Yordam</h1>
        {isAdmin && data && askButton('', PRIMARY)}
      </div>

      {status === 'error' && (
        <div role="alert" className={`flex flex-wrap items-center gap-3 ${CARD}`}>
          <Icon icon="solar:danger-circle-bold-duotone" className={`h-6 w-6 shrink-0 ${DANGER}`} aria-hidden="true" />
          <p className="m-0 min-w-0 flex-1 text-sm">{data ? "Ro'yxat yangilanmadi" : "Savollarni yuklab bo'lmadi"}. Internet aloqasini tekshiring.</p>
          <button type="button" onClick={reload} className={SECONDARY}>Qayta urinish</button>
        </div>
      )}
      {!data && status === 'loading' && (
        <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-16"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>
      )}
      {data?.length === 0 && <Notice text="Hali birorta savol-javob yo'q.">{askButton('', isAdmin ? PRIMARY : SECONDARY)}</Notice>}

      {data && data.length > 0 && (
        <>
          <div className="relative">
            <Icon icon="solar:magnifer-bold-duotone" className={`pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 ${MUTED}`} aria-hidden="true" />
            <input type="search" aria-label="Savollar ichidan qidirish" placeholder="Savol yoki kalit so'z, masalan: tranzit" value={search} onChange={(e) => setSearch(e.target.value)} className={`${FIELD} h-12! pl-11! lg:text-base!`} />
          </div>

          {groups.length > 1 && (
            <div role="group" aria-label="Mavzu bo'yicha" className="hide-scrollbar flex gap-2 overflow-x-auto p-0.5 lg:flex-wrap">
              {[{ key: null, label: 'Hammasi' }, ...groups].map(({ key, label }) => {
                const active = key === null ? !chosen : key === chosen?.key;
                return <button key={key ?? 'hammasi'} type="button" aria-pressed={active} onClick={() => setTopic(key)} className={`shrink-0 whitespace-nowrap ${choice(active)}`}>{label}</button>;
              })}
            </div>
          )}

          {entryLink && entryLink === linked && !data.some(({ id }) => id === linked) && <p role="status" className={`m-0 text-sm ${MUTED}`}>Havoladagi savol topilmadi. U o'chirilgan bo'lishi mumkin.</p>}
          <p role="status" className={searching ? `m-0 text-sm ${MUTED}` : 'sr-only'}>{searching && found.length > 0 && `${found.length} ta savol topildi${chosen ? `: ${chosen.label}` : ''}`}</p>

          {searching ? (
            <section aria-label="Qidiruv natijalari">
              {found.length > 0 ? <ul className={LIST}>{found.map((item) => row(item))}</ul> : (
                <Notice text={`"${search.trim()}" bo'yicha ${chosen ? `"${chosen.label}" mavzusida ` : ''}javob topilmadi.`}>
                  {foundElsewhere > 0 && <button type="button" onClick={() => setTopic(null)} className={PRIMARY}>Hamma mavzularda: {foundElsewhere} ta</button>}
                  {askButton(search.trim(), foundElsewhere > 0 ? SECONDARY : PRIMARY)}
                </Notice>
              )}
            </section>
          ) : (chosen ? [chosen] : groups).map((group) => {
            const at = topics.indexOf(group.label);
            return (
              <section key={group.key} aria-label={group.label}>
                {groups.length > 1 && (
                  <div className="mb-1.5 flex min-h-8 items-center justify-between gap-2 px-1">
                    <h2 className="m-0 min-w-0 text-base font-bold break-words">{group.label}</h2>
                    {isAdmin && !chosen && group.key && topics.length > 1 && (
                      <div className="flex shrink-0">
                        {([[-1, 'yuqoriga', 'solar:alt-arrow-up-linear', at === 0], [1, 'pastga', 'solar:alt-arrow-down-linear', at === topics.length - 1]] as const).map(([delta, where, icon, atEdge]) => (
                          <button
                            key={where}
                            type="button"
                            id={`mavzu-${group.key}-${where}`}
                            disabled={atEdge}
                            title={`Mavzuni ${where} surish`}
                            aria-label={`Mavzuni ${where} surish: ${group.label}`}
                            onClick={() => {
                              saveOrder(moveTopic(groups, group.key, delta));
                              keepFocus(`mavzu-${group.key}-${where}`, `mavzu-${group.key}-${delta < 0 ? 'pastga' : 'yuqoriga'}`);
                            }}
                            className={`${ICON_BUTTON} ${MUTED}`}
                          >
                            <Icon icon={icon} className="h-5 w-5" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <ul className={LIST}>{group.items.map((item, i) => row(item, { isFirst: i === 0, isLast: i === group.items.length - 1 }))}</ul>
              </section>
            );
          })}

          {!isAdmin && !(searching && found.length === 0) && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
              <p className="m-0 text-sm font-medium">Javob topilmadimi?</p>
              {askButton('', SECONDARY)}
            </div>
          )}
        </>
      )}

      {openWindow?.kind === 'ask' && <AskWindow question={openWindow.question} onClose={() => setOpenWindow(null)} />}
      {openWindow && openWindow.kind !== 'ask' && (
        <FaqWindow
          item={openWindow.kind === 'edit' ? openWindow.item : undefined}
          question={openWindow.kind === 'add' ? openWindow.question : undefined}
          topics={topics}
          onClose={() => setOpenWindow(null)}
          onSaved={showSaved}
        />
      )}
    </div>
  );
}

function Notice({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className={`flex flex-col items-center gap-4 py-12! text-center ${CARD}`}>
      <p className="m-0 text-base break-words">{text}</p>
      <div className="flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}
