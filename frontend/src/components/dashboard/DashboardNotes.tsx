import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Icon } from '@iconify/react';
import api from '../../lib/api';
import { useSocket } from '../../contexts/SocketContext';
import { useAuth } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { confirmAction } from '../../lib/confirmAction';
import { CardEmpty, CardError, CardLoading, DashboardCard } from './DashboardCard';

interface User {
  id: number;
  name: string;
}

interface Note {
  id: number;
  content: string;
  isCompleted: boolean;
  completedAt: string | null;
  createdBy: { id: number; name: string };
  assignedTo: { id: number; name: string } | null;
  completedBy: { id: number; name: string } | null;
  xpReward: number | null;
  bountyReward: number | null;
  createdAt: string;
}

const firstName = (name: string): string => name.split(' ')[0];

const DashboardNotes: React.FC = () => {
  const [notes, setNotes] = useState<Note[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  // Qaysi ro'yxat ekranda (faol yoki arxiv): almashganda boshqasining yozuvlari ko'rinib turmasin
  const [loadedList, setLoadedList] = useState<'active' | 'archive' | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [content, setContent] = useState('');
  const [assignedToId, setAssignedToId] = useState<string>('');
  const [xpReward, setXpReward] = useState<string>('');
  const [bountyReward, setBountyReward] = useState<string>('');
  const [showArchive, setShowArchive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const socket = useSocket();
  const { user } = useAuth();
  // Mukofot (XP, pul) bajargan xodimning hisobiga qo'shiladi — uni faqat admin belgilaydi
  const canSetReward = user?.role === 'ADMIN';

  // Ro'yxat ekranda turganda jim yangilanadi: aylanma chiqib, o'qiyotgan joyingiz yo'qolmasin
  const lastRequest = useRef(0);
  const fetchData = useCallback(async () => {
    const request = ++lastRequest.current;
    try {
      setLoadError(false);
      const notesRes = await api.get(showArchive ? '/dashboard-notes/archive' : '/dashboard-notes');
      // Faol/arxiv tez almashtirilsa, kech kelgan eski javob yangisini bosib ketmasin
      if (request !== lastRequest.current) return;
      setNotes(notesRes.data);
      setLoadedList(showArchive ? 'archive' : 'active');
    } catch (error) {
      console.error('Failed to fetch dashboard notes:', error);
      if (request === lastRequest.current) setLoadError(true);
    }
  }, [showArchive]);

  // Xodimlar ro'yxati (topshiriq biriktirish uchun) — bir marta; oldin har eslatma
  // yangilanishida qayta yuklanardi. /users emas — admin tekshiruvini chetlab o'tish uchun
  useEffect(() => {
    api.get('/workers')
      .then((usersRes) => {
        if (usersRes.data?.users) {
          setUsers(usersRes.data.users);
        } else if (Array.isArray(usersRes.data)) {
          setUsers(usersRes.data);
        }
      })
      .catch((error) => console.error('Failed to fetch workers:', error));
  }, []);

  useEffect(() => {
    fetchData();

    if (socket) {
      const handleUpdate = () => fetchData();
      socket.on('dashboardNote:updated', handleUpdate);

      return () => {
        socket.off('dashboardNote:updated', handleUpdate);
      };
    }
  }, [fetchData, socket]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    try {
      setSubmitting(true);
      await api.post('/dashboard-notes', {
        content,
        assignedToId: assignedToId ? Number(assignedToId) : null,
        xpReward: canSetReward && xpReward ? Number(xpReward) : null,
        bountyReward: canSetReward && bountyReward ? Number(bountyReward) : null,
      });
      setContent('');
      setAssignedToId('');
      setXpReward('');
      setBountyReward('');
      if (!showArchive) {
        fetchData(); // refresh
      } else {
        setShowArchive(false); // Switch to active notes if added from archive view
      }
    } catch (err) {
      console.error('Failed to add note', err);
      toast.error(apiErrorMessage(err, "Vazifani qo'shib bo'lmadi"));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (id: number, currentStatus: boolean) => {
    // Optimistic UI update
    setNotes(prev => prev.map(n => n.id === id ? { ...n, isCompleted: !currentStatus } : n));
    try {
      await api.put(`/dashboard-notes/${id}/toggle`, { isCompleted: !currentStatus });
      fetchData(); // sync with server
    } catch (err) {
      console.error('Failed to toggle note', err);
      // Revert on error
      fetchData();
      toast.error(apiErrorMessage(err, "Vazifa holatini o'zgartirib bo'lmadi"));
    }
  };

  const handleDeleteNote = async (id: number) => {
    if (!(await confirmAction({ title: "Vazifa o'chirilsinmi?", message: 'Uni qayta tiklab bo\'lmaydi.', confirmLabel: "O'chirish" }))) return;
    try {
      await api.delete(`/dashboard-notes/${id}`);
      setNotes(prev => prev.filter(n => n.id !== id));
    } catch (err) {
      console.error('Failed to delete note', err);
      toast.error(apiErrorMessage(err, "Vazifani o'chirib bo'lmadi"));
    }
  };

  const handleSaveEdit = async (id: number) => {
    if (!editingContent.trim()) {
      setEditingNoteId(null);
      return;
    }
    try {
      await api.put(`/dashboard-notes/${id}`, { content: editingContent });
      setNotes(prev => prev.map(n => n.id === id ? { ...n, content: editingContent } : n));
      setEditingNoteId(null);
    } catch (err) {
      console.error('Failed to edit note', err);
      toast.error(apiErrorMessage(err, "Vazifani tahrirlab bo'lmadi"));
    }
  };

  // Server ham shunday tekshiradi (canModifyNote): ishlamaydigan tugma ko'rsatilmaydi
  const canModify = (note: Note) => user?.role === 'ADMIN' || note.createdBy.id === user?.id;
  const loaded = loadedList === (showArchive ? 'archive' : 'active');
  const activeCount = notes.filter(n => !n.isCompleted).length;
  const doneCount = notes.length - activeCount;

  const smallFieldClass =
    'min-h-[36px] rounded-[10px] border px-2 text-xs font-semibold outline-none transition-colors';

  return (
    <DashboardCard
      title="Qilinishi kerak bo'lgan ishlar"
      subtitle={loaded && (showArchive ? `Arxiv · ${notes.length} ta` : `${activeCount} ta faol · ${doneCount} ta bajarildi`)}
      icon="solar:check-square-bold-duotone"
      action={
        <button
          type="button"
          onClick={() => setShowArchive(!showArchive)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-700"
        >
          <Icon icon={showArchive ? 'solar:inbox-bold-duotone' : 'solar:archive-bold-duotone'} className="w-4 h-4" />
          {showArchive ? 'Faollar' : 'Arxiv'}
        </button>
      }
    >
      {loadError && !loaded ? (
        <CardError onRetry={fetchData} />
      ) : !loaded ? (
        <CardLoading className="min-h-[120px]" />
      ) : notes.length === 0 ? (
        <CardEmpty icon="solar:check-square-bold-duotone">{showArchive ? "Arxiv bo'sh" : "Hozircha ishlar yo'q"}</CardEmpty>
      ) : (
      <ul className="m-0 flex flex-1 list-none flex-col gap-2.5 overflow-y-auto p-0 pr-0.5 custom-scrollbar sm:max-h-[300px]">
        {notes.map(note => (
            <li
              key={note.id}
              className={`group flex gap-3 rounded-xl py-3 pl-3.5 pr-3 ${
                note.isCompleted
                  ? 'border border-dashed border-slate-200 dark:border-gray-700'
                  : 'border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-800/60'
              }`}
            >
              <button
                onClick={() => toggleStatus(note.id, note.isCompleted)}
                type="button"
                aria-label={`${note.isCompleted ? 'Bajarilmagan deb belgilash' : 'Bajarildi deb belgilash'}: ${note.content}`}
                className={`relative mt-px flex h-6 w-6 before:absolute before:-inset-2.5 before:content-[''] shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
                  note.isCompleted
                    ? 'border-blue-700 bg-blue-700 text-white dark:border-blue-400 dark:bg-blue-400 dark:text-blue-950'
                    : 'border-slate-400 dark:border-gray-500 text-transparent hover:border-indigo-600'
                }`}
              >
                <Icon icon="solar:check-circle-bold-duotone" className="w-4 h-4" />
              </button>

              <div className="min-w-0 flex-1">
                {editingNoteId === note.id ? (
                  <div className="flex items-center gap-2">
                    <input
                      autoFocus
                      type="text"
                      value={editingContent}
                      onChange={e => setEditingContent(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleSaveEdit(note.id);
                        if (e.key === 'Escape') setEditingNoteId(null);
                      }}
                      aria-label="Vazifa matni"
                      className="w-full rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-gray-900 px-2 py-1 text-sm text-gray-800 dark:text-gray-100 outline-none"
                    />
                    <button onClick={() => handleSaveEdit(note.id)} type="button" aria-label="Saqlash" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15">
                      <Icon icon="solar:check-circle-bold-duotone" className="w-5 h-5" />
                    </button>
                    <button onClick={() => setEditingNoteId(null)} type="button" aria-label="Bekor qilish" className="-ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700">
                      <Icon icon="solar:close-circle-bold-duotone" className="w-5 h-5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start gap-1">
                    <p
                      className={`m-0 min-w-0 flex-1 break-words text-sm leading-snug ${
                        note.isCompleted
                          ? 'font-semibold text-slate-500 dark:text-gray-400 line-through'
                          : 'font-bold text-gray-900 dark:text-gray-100'
                      }`}
                    >
                      {note.content}
                    </p>
                    {canModify(note) && <div className="-my-1.5 flex shrink-0 items-center can-hover:opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        onClick={() => { setEditingNoteId(note.id); setEditingContent(note.content); }}
                        type="button"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-indigo-50 hover:text-indigo-600"
                        title="O'zgartirish"
                        aria-label={`O'zgartirish: ${note.content}`}
                      >
                        <Icon icon="solar:pen-bold-duotone" className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteNote(note.id)}
                        type="button"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600"
                        title="O'chirish"
                        aria-label={`O'chirish: ${note.content}`}
                      >
                        <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-4 h-4" />
                      </button>
                    </div>}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-gray-400">
                  <span className="inline-flex items-center gap-1">
                    <Icon icon="solar:user-bold-duotone" className="w-3.5 h-3.5" />
                    {firstName(note.createdBy.name)}
                  </span>

                  {note.assignedTo && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-orange-100 dark:bg-orange-400/15 px-1.5 py-0.5 text-orange-800 dark:text-orange-300">
                      <Icon icon="solar:arrow-right-bold-duotone" className="w-3 h-3" />
                      {firstName(note.assignedTo.name)}
                    </span>
                  )}

                  {note.xpReward && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 dark:bg-amber-400/15 px-2 py-0.5 font-bold text-amber-800 dark:text-amber-300">
                      <Icon icon="solar:star-bold-duotone" className="w-3 h-3" />
                      +{note.xpReward} XP
                    </span>
                  )}

                  {note.bountyReward && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 dark:bg-emerald-400/15 px-2 py-0.5 font-bold text-emerald-800 dark:text-emerald-300">
                      <Icon icon="solar:banknote-2-bold-duotone" className="w-3.5 h-3.5" />
                      {note.bountyReward.toLocaleString()} UZS
                    </span>
                  )}

                  {note.isCompleted && note.completedBy && (
                    <span className="ml-auto inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                      <Icon icon="solar:check-circle-bold-duotone" className="w-3.5 h-3.5" />
                      {firstName(note.completedBy.name)} bajardi
                    </span>
                  )}
                </div>
              </div>
            </li>
        ))}
      </ul>
      )}

      {!showArchive && (
        <form onSubmit={handleAddNote} className="flex flex-col gap-2 border-t border-slate-200 dark:border-gray-800 pt-3.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Yangi vazifa qo'shish..."
              aria-label="Yangi vazifa"
              required
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 px-3.5 text-sm font-semibold text-gray-900 dark:text-white outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={submitting || !content.trim()}
              aria-label="Vazifa qo'shish"
              className="flex min-h-[44px] w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin"></span>
              ) : (
                <Icon icon="solar:add-circle-bold-duotone" className="w-6 h-6" />
              )}
            </button>
          </div>
          <div className="flex gap-2">
            <select
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
              aria-label="Kimga"
              className={`${smallFieldClass} min-w-0 flex-1 border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 text-slate-600 dark:text-gray-300`}
            >
              <option value="">(barchaga)</option>
              {users.map(u => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
            {canSetReward && (
              <>
                <input
                  type="number"
                  min="0"
                  value={xpReward}
                  onChange={(e) => setXpReward(e.target.value)}
                  placeholder="XP"
                  aria-label="XP mukofoti"
                  title="Vazifani bajargan xodimga beriladigan XP"
                  className={`${smallFieldClass} w-14 shrink-0 border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-400/10 text-amber-900 dark:text-amber-200 placeholder:text-amber-800 dark:placeholder:text-amber-300`}
                />
                <input
                  type="number"
                  min="0"
                  value={bountyReward}
                  onChange={(e) => setBountyReward(e.target.value)}
                  placeholder="UZS"
                  aria-label="Pul mukofoti, UZS"
                  title="Vazifani bajargan xodimga beriladigan pul mukofoti (UZS)"
                  className={`${smallFieldClass} w-[72px] shrink-0 border-emerald-200 dark:border-emerald-400/30 bg-emerald-50 dark:bg-emerald-400/10 text-emerald-900 dark:text-emerald-200 placeholder:text-emerald-800 dark:placeholder:text-emerald-300`}
                />
              </>
            )}
          </div>
        </form>
      )}
    </DashboardCard>
  );
};

export default DashboardNotes;
