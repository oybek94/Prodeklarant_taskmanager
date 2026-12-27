import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import apiClient from '../lib/api';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import type { LeadStage } from './Leads';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { confirmAction } from '../lib/confirmAction';
import { ModalOverlay } from '../components/common/ModalOverlay';

const formatPhoneForCall = (phone: string | null) => {
    if (!phone) return '';
    const cleaned = phone.replace(/[^\d]/g, '');
    if (cleaned.length === 9) return '+998' + cleaned;
    if (cleaned.length === 12 && cleaned.startsWith('998')) return '+' + cleaned;
    return phone.startsWith('+') ? phone : '+' + cleaned;
};

const formatDate = (dateString: string | Date) => {
    if (!dateString) return '';
    const d = new Date(dateString);
    return `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;
};

const formatDateTime = (dateString: string | Date) => {
    if (!dateString) return '';
    const d = new Date(dateString);
    const date = `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;
    const time = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
    return `${date} ${time}`;
};

const STAGES: { key: LeadStage; label: string; icon: string; color: string }[] = [
    { key: 'COLD', label: 'Yangi', icon: 'solar:snowflake-bold-duotone', color: 'bg-blue-100 text-blue-700 border-blue-200' },
    { key: 'IN_PROGRESS', label: 'Aloqada', icon: 'solar:phone-calling-bold-duotone', color: 'bg-amber-100 text-amber-700 border-amber-200' },
    { key: 'MEETING', label: 'Uchrashuv', icon: 'solar:calendar-mark-bold-duotone', color: 'bg-violet-100 text-violet-700 border-violet-200' },
    { key: 'FOLLOW_UP', label: "O'ylanyapti", icon: 'solar:clock-circle-bold-duotone', color: 'bg-orange-100 text-orange-700 border-orange-200' },
    { key: 'CLOSED_WON', label: 'Mijoz', icon: 'solar:check-circle-bold-duotone', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    { key: 'CLOSED_LOST', label: 'Rad etdi', icon: 'solar:close-circle-bold-duotone', color: 'bg-red-100 text-red-700 border-red-200' },
    { key: 'WRONG_NUMBER', label: "Raqam xato", icon: 'solar:phone-bold-duotone', color: 'bg-rose-100 text-rose-700 border-rose-200' },
    { key: 'UNREACHABLE', label: "O'chiq / Ko'tarmadi", icon: 'solar:phone-rounded-bold-duotone', color: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
];

const ACTIVITY_ICONS: Record<string, { icon: string; color: string }> = {
    call: { icon: 'solar:phone-bold-duotone', color: 'bg-blue-100 text-blue-600' },
    comment: { icon: 'solar:chat-square-bold-duotone', color: 'bg-gray-100 text-gray-600' },
    stage_change: { icon: 'solar:branching-paths-up-bold-duotone', color: 'bg-violet-100 text-violet-600' },
    created: { icon: 'solar:add-circle-bold-duotone', color: 'bg-emerald-100 text-emerald-600' },
    import: { icon: 'solar:upload-bold-duotone', color: 'bg-teal-100 text-teal-600' },
};

interface Activity {
    id: number;
    type: string;
    note: string | null;
    createdAt: string;
    user: { id: number; name: string };
}

interface LeadFull {
    id: number;
    companyName: string;
    inn: string | null;
    productType: string | null;
    phone: string | null;
    contactPerson: string | null;
    estimatedExportVolume: string | null;
    region: string | null;
    district: string | null;
    exportedCountries: string | null;
    partners: string | null;
    stage: LeadStage;
    lostReason: string | null;
    nextCallAt: string | null;
    hasDiscount: boolean;
    createdAt: string;
    updatedAt: string;
    assignedTo: { id: number; name: string } | null;
    activities: Activity[];
}

interface Worker { id: number; name: string; role: string; }

const playSuccessSound = () => {
    try {
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        
        const playNote = (freq: number, startTime: number, duration: number) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, ctx.currentTime + startTime);
            
            gain.gain.setValueAtTime(0, ctx.currentTime + startTime);
            gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + startTime + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + startTime + duration);
            
            osc.connect(gain);
            gain.connect(ctx.destination);
            
            osc.start(ctx.currentTime + startTime);
            osc.stop(ctx.currentTime + startTime + duration);
        };
        
        // E5, A5
        playNote(659.25, 0, 0.15);
        playNote(880.00, 0.1, 0.4);
    } catch(e) { /* ignore */ }
};

export default function LeadDetail() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [lead, setLead] = useState<LeadFull | null>(null);
    const [loading, setLoading] = useState(true);
    const [workers, setWorkers] = useState<Worker[]>([]);

    // Edit mode
    const [editing, setEditing] = useState(false);
    const [editForm, setEditForm] = useState<Partial<LeadFull>>({});

    // Activity
    const [actType, setActType] = useState<'call' | 'comment'>('call');
    const [actNote, setActNote] = useState('');
    const [addingAct, setAddingAct] = useState(false);

    // Stage change
    const [changingStage, setChangingStage] = useState(false);
    const [lostReason, setLostReason] = useState('');
    const [pendingStage, setPendingStage] = useState<LeadStage | null>(null);

    // Reminder
    const [reminder, setReminder] = useState('');
    const [savingReminder, setSavingReminder] = useState(false);
    const [sendingTelegramReminder, setSendingTelegramReminder] = useState(false);


    const fetchLead = async () => {
        setLoading(true);
        try {
            const { data } = await apiClient.get(`/leads/${id}`);
            setLead(data);
            if (data.nextCallAt) {
                const date = new Date(data.nextCallAt);
                const offset = date.getTimezoneOffset() * 60000;
                const localDate = new Date(date.getTime() - offset);
                setReminder(localDate.toISOString().slice(0, 16));
            } else {
                setReminder('');
            }
            setEditForm({
                companyName: data.companyName,
                inn: data.inn,
                productType: data.productType,
                phone: data.phone,
                contactPerson: data.contactPerson,
                estimatedExportVolume: data.estimatedExportVolume,
                region: data.region,
                district: data.district,
                exportedCountries: data.exportedCountries,
                partners: data.partners,
                assignedToId: data.assignedTo?.id ?? null,
                hasDiscount: data.hasDiscount ?? false,
            } as any);
        } catch {
            toast.error('Lid topilmadi');
            navigate('/leads');
        } finally {
            setLoading(false);
        }
    };

    const fetchWorkers = async () => {
        try {
            const { data } = await apiClient.get('/workers');
            setWorkers(data.filter((w: Worker) => w.role === 'MANAGER' || w.role === 'ADMIN' || w.role === 'SELLER'));
        } catch { /* ignore */ }
    };

    useEffect(() => { fetchLead(); fetchWorkers(); }, [id]);

    const handleSaveEdit = async () => {
        try {
            const { data } = await apiClient.put(`/leads/${id}`, editForm);
            setLead((prev) => ({ ...prev!, ...data }));
            setEditing(false);
            toast.success('Saqlandi');
        } catch (err: any) {
            toast.error(apiErrorMessage(err, "Lid ma'lumotlari saqlanmadi"));
        }
    };

    const handleDeleteActivity = async (activityId: number) => {
        if (!(await confirmAction({ title: "Faoliyat yozuvi o'chirilsinmi?", message: "Uni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;
        try {
            const { data } = await apiClient.delete(`/leads/${id}/activities/${activityId}`);
            if (data.success) {
                toast.success('Faoliyat o\'chirildi');
                fetchLead();
            }
        } catch (err: any) {
            toast.error(apiErrorMessage(err, "Faoliyat yozuvi o'chirilmadi"));
        }
    };

    const handleStageChange = async (stage: LeadStage) => {
        if (stage === 'CLOSED_LOST') {
            setPendingStage(stage);
            setChangingStage(true);
            return;
        }
        if (stage === 'CLOSED_WON') {
            navigate('/clients/new', { 
                state: { 
                    openAddForm: true, 
                    fromLead: true,
                    leadData: lead 
                } 
            });
            return;
        }
        try {
            const { data } = await apiClient.put(`/leads/${id}`, { stage });
            setLead((prev) => ({ ...prev!, stage: data.stage, activities: prev!.activities }));
            await fetchLead();
            toast.success('Bosqich yangilandi');
        } catch (err: any) {
            toast.error(apiErrorMessage(err, "Lid bosqichi o'zgarmadi"));
        }
    };

    const handleStageLost = async () => {
        if (!pendingStage) return;
        try {
            const { data } = await apiClient.put(`/leads/${id}`, {
                stage: pendingStage,
                lostReason,
            });
            setChangingStage(false);
            setPendingStage(null);
            setLostReason('');
            await fetchLead();
            toast.success('Bosqich yangilandi');
        } catch (err: any) {
            toast.error(apiErrorMessage(err, "Rad etish sababi saqlanmadi"));
        }
    };

    const handleAddActivity = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!actNote.trim()) { toast.error('Matn kiriting'); return; }
        setAddingAct(true);
        try {
            await apiClient.post(`/leads/${id}/activities`, { type: actType, note: actNote });
            setActNote('');
            await fetchLead();
            toast.success('Izoh qo\'shildi');
        } catch (err: any) {
            toast.error(apiErrorMessage(err, "Faoliyat qo'shilmadi"));
        } finally {
            setAddingAct(false);
        }
    };

    const handleSaveReminder = async () => {
        setSavingReminder(true);
        try {
            await apiClient.put(`/leads/${id}`, {
                nextCallAt: reminder ? new Date(reminder).toISOString() : null,
            });
            await fetchLead();
            playSuccessSound();
            toast.success('Eslatma saqlandi');
        } catch {
            toast.error("Eslatma saqlanmadi. Qayta urinib ko'ring.");
        } finally {
            setSavingReminder(false);
        }
    };

    const handleSendTelegramReminder = async () => {
        setSendingTelegramReminder(true);
        try {
            await apiClient.post(`/leads/${id}/send-reminder`);
            playSuccessSound();
            toast.success('Telegram bot orqali eslatma yuborildi!');
        } catch (err: any) {
            toast.error(apiErrorMessage(err, 'Telegram eslatma yuborishda xatolik'));
        } finally {
            setSendingTelegramReminder(false);
        }
    };

    const handleDelete = async () => {
        if (!(await confirmAction({ title: "Lid o'chirilsinmi?", message: "Lid barcha faoliyat yozuvlari bilan o'chadi, uni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;
        try {
            await apiClient.delete(`/leads/${id}`);
            toast.success('O\'chirildi');
            navigate('/leads');
        } catch {
            toast.error("Lid o'chirilmadi. Qayta urinib ko'ring.");
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Icon icon="solar:refresh-bold-duotone" className="w-8 h-8 animate-spin text-blue-500" />
            </div>
        );
    }
    if (!lead) return null;

    const currentStage = STAGES.find((s) => s.key === lead.stage);

    return (
        <div className="max-w-5xl mx-auto space-y-5">
            {/* Back + Header */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                    <button aria-label="Lidlar ro'yxatiga qaytish"
                        onClick={() => navigate('/leads')}
                        className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                    >
                        <Icon icon="solar:arrow-left-bold-duotone" className="w-4 h-4 text-gray-600 dark:text-gray-400" />
                    </button>
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-lg font-bold">
                        {lead.companyName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                        {editing ? (
                            <input
                                className="text-xl font-bold text-gray-900 dark:text-white bg-transparent border-b border-blue-400 focus:outline-none"
                                value={(editForm as any).companyName ?? ''}
                                onChange={(e) => setEditForm({ ...editForm, companyName: e.target.value })}
                            />
                        ) : (
                            <h1 className="text-xl font-bold text-gray-900 dark:text-white">{lead.companyName}</h1>
                        )}
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Yaratildi: {formatDate(lead.createdAt)}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {editing ? (
                        <>
                            <button onClick={() => setEditing(false)} className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                                Bekor
                            </button>
                            <button onClick={handleSaveEdit} className="px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors">
                                Saqlash
                            </button>
                        </>
                    ) : (
                        <>
                            <button onClick={() => setEditing(true)} className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors" title="Tahrirlash">
                                <Icon icon="solar:pen-bold-duotone" className="w-4 h-4 text-gray-600 dark:text-gray-400" />
                            </button>
                            <button onClick={handleDelete} className="p-2 rounded-xl border border-red-200 hover:bg-red-50 transition-colors" title="O'chirish">
                                <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-4 h-4 text-red-500" />
                            </button>
                        </>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Left: Info + Stage + Reminder */}
                <div className="space-y-4">
                    {/* Info Card */}
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm">
                        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">Ma'lumotlar</h2>
                        <div className="space-y-3">
                            {[
                                { label: 'Viloyat', field: 'region', icon: 'solar:map-point-bold-duotone' },
                                { label: 'Tuman', field: 'district', icon: 'solar:map-bold-duotone' },
                                { label: 'STIR', field: 'inn', icon: 'solar:hashtag-bold-duotone' },
                                { label: 'Telefon', field: 'phone', icon: 'solar:phone-bold-duotone' },
                                { label: "Mas'ul shaxs", field: 'contactPerson', icon: 'solar:user-bold-duotone' },
                                { label: 'Tahminiy hajmi', field: 'estimatedExportVolume', icon: 'solar:chart-square-bold-duotone' },
                                { label: 'Turkumi', field: 'productType', icon: 'solar:box-minimalistic-bold-duotone' },
                                { label: 'Export davlatlari', field: 'exportedCountries', icon: 'solar:global-bold-duotone' },
                                { label: 'Xamkorlari', field: 'partners', icon: 'solar:users-group-rounded-bold-duotone' },
                            ].map(({ label, field, icon }) => (
                                <div key={field} className="flex items-start gap-3">
                                    <div className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                                        <Icon icon={icon} className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs text-gray-400 dark:text-gray-500">{label}</p>
                                        {editing ? (
                                            <input
                                                className="w-full text-sm text-gray-900 dark:text-white bg-transparent border-b border-gray-200 dark:border-gray-700 focus:outline-none focus:border-indigo-400 py-0.5"
                                                value={(editForm as any)[field] ?? ''}
                                                onChange={(e) => setEditForm({ ...editForm, [field]: e.target.value })}
                                            />
                                        ) : field === 'phone' && (lead as any)[field] ? (
                                            <a 
                                                href={`tel:${formatPhoneForCall((lead as any)[field])}`}
                                                target="_top"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 mt-0.5 px-2 py-0.5 rounded text-sm font-bold bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 hover:text-blue-700 dark:hover:text-blue-300 transition-colors max-w-fit"
                                            >
                                                {(lead as any)[field]}
                                            </a>
                                        ) : (
                                            <p className="text-sm font-medium text-gray-800 dark:text-gray-200 break-all">
                                                {field === 'estimatedExportVolume' && (lead as any)[field] && !isNaN(Number((lead as any)[field])) ? (
                                                    (() => {
                                                        const vol = Number((lead as any)[field]);
                                                        let colorClass = "text-gray-800 dark:text-gray-200";
                                                        if (vol > 30) colorClass = "text-emerald-600 dark:text-emerald-400 font-bold";
                                                        else if (vol >= 10) colorClass = "text-amber-500 dark:text-amber-400 font-semibold";
                                                        else colorClass = "text-red-500 dark:text-red-400 font-medium";

                                                        return <span className={colorClass}>{Math.round(vol).toLocaleString()}</span>;
                                                    })()
                                                ) : ((lead as any)[field] || '—')}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ))}
                            {/* Assigned To */}
                            <div className="flex items-start gap-3">
                                <div className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                                    <Icon icon="solar:user-check-rounded-bold-duotone" className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
                                </div>
                                <div className="flex-1">
                                    <p className="text-xs text-gray-400 dark:text-gray-500">Sotuvchi</p>
                                    {editing ? (
                                        <select
                                            className="w-full text-sm text-gray-900 dark:text-white bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-500 mt-0.5"
                                            value={(editForm as any).assignedToId ?? ''}
                                            onChange={(e) => setEditForm({ ...editForm, assignedToId: e.target.value ? Number(e.target.value) : null } as any)}
                                        >
                                            <option value="">Tayinlanmagan</option>
                                            {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                                        </select>
                                    ) : (
                                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{lead.assignedTo?.name || '—'}</p>
                                    )}
                                </div>
                            </div>
                            
                            {/* Skidka berildimi section */}
                            <div className="flex items-start gap-3">
                                <div className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                                    <Icon icon="solar:sale-bold-duotone" className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
                                </div>
                                <div className="flex-1">
                                    <p className="text-xs text-gray-400 dark:text-gray-500 mb-1.5">Skidka berildimi?</p>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={async () => {
                                                try {
                                                    await apiClient.put(`/leads/${id}`, { hasDiscount: true });
                                                    setLead((prev) => prev ? { ...prev, hasDiscount: true } : prev);
                                                    toast.success("Saqlandi");
                                                } catch { toast.error("Lid o'chirilmadi. Qayta urinib ko'ring."); }
                                            }}
                                            className={`px-4 py-1.5 text-xs font-semibold rounded-lg border transition-all ${
                                                lead.hasDiscount 
                                                ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800' 
                                                : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
                                            }`}
                                        >
                                            Ha
                                        </button>
                                        <button
                                            onClick={async () => {
                                                try {
                                                    await apiClient.put(`/leads/${id}`, { hasDiscount: false });
                                                    setLead((prev) => prev ? { ...prev, hasDiscount: false } : prev);
                                                    toast.success("Saqlandi");
                                                } catch { toast.error("Lid o'chirilmadi. Qayta urinib ko'ring."); }
                                            }}
                                            className={`px-4 py-1.5 text-xs font-semibold rounded-lg border transition-all ${
                                                !lead.hasDiscount 
                                                ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800' 
                                                : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
                                            }`}
                                        >
                                            Yo'q
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Pipeline Stage */}
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm">
                        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Sotuv bosqichi</h2>
                        <div className="space-y-2">
                            {STAGES.map((s) => (
                                <button
                                    key={s.key}
                                    onClick={() => handleStageChange(s.key)}
                                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${lead.stage === s.key
                                        ? s.color + ' shadow-sm'
                                        : 'border-gray-100 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                                        }`}
                                >
                                    <Icon icon={s.icon} className="w-4 h-4 flex-shrink-0" />
                                    {s.label}
                                    {lead.stage === s.key && <Icon icon="solar:check-circle-bold-duotone" className="w-3.5 h-3.5 ml-auto" />}
                                </button>
                            ))}
                        </div>
                        {lead.stage === 'CLOSED_LOST' && lead.lostReason && (
                            <div className="mt-3 px-3 py-2 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-100 dark:border-red-800">
                                <p className="text-xs text-red-500 font-medium">Rad etish sababi:</p>
                                <p className="text-sm text-red-700 dark:text-red-400 mt-0.5">{lead.lostReason}</p>
                            </div>
                        )}
                    </div>

                    {/* Next Call Reminder */}
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm">
                        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                            <Icon icon="solar:bell-bold-duotone" className="w-4 h-4 text-amber-500" />
                            Keyingi qo'ng'iroq va vaqti
                        </h2>
                        <div className="flex gap-2">
                            <input
                                type="datetime-local"
                                value={reminder}
                                onChange={(e) => setReminder(e.target.value)}
                                className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                                aria-label="Eslatmani saqlash"
                                onClick={handleSaveReminder}
                                disabled={savingReminder}
                                className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors disabled:opacity-60"
                            >
                                {savingReminder
                                    ? <Icon icon="solar:refresh-bold-duotone" className="w-4 h-4 animate-spin" />
                                    : <Icon icon="solar:diskette-bold-duotone" className="w-4 h-4" />}
                            </button>
                        </div>
                        {lead.nextCallAt && (
                            <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between gap-2">
                                <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1.5 font-medium">
                                    <Icon icon="solar:calendar-bold-duotone" className="w-3.5 h-3.5 text-blue-500" />
                                    {formatDateTime(lead.nextCallAt)}
                                </p>
                                <button
                                    onClick={handleSendTelegramReminder}
                                    disabled={sendingTelegramReminder}
                                    className="px-2.5 py-1.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-60"
                                    title="Telegram bot orqali darhol eslatma yuborish"
                                >
                                    <Icon icon="solar:plain-bold-duotone" className="w-3.5 h-3.5" />
                                    {sendingTelegramReminder ? 'Yuborilmoqda...' : 'Telegramda eslatish'}
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right: Activity Log */}
                <div className="lg:col-span-2 space-y-4">
                    {/* Add Activity */}
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm">
                        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Yozuv qo'shish</h2>
                        <form onSubmit={handleAddActivity} className="space-y-3">
                            <div className="flex flex-wrap gap-2">
                                {(['call', 'comment'] as const).map((t) => (
                                    <button
                                        key={t}
                                        type="button"
                                        onClick={() => setActType(t)}
                                        className={`flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 text-sm font-medium rounded-xl border transition-all ${actType === t
                                            ? 'bg-indigo-600 text-white border-indigo-600'
                                            : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                                            }`}
                                    >
                                        <Icon icon={t === 'call' ? 'solar:phone-bold-duotone' : 'solar:chat-square-bold-duotone'} className="w-4 h-4" />
                                        {t === 'call' ? 'Qo\'ng\'iroq' : 'Izoh'}
                                    </button>
                                ))}
                            </div>

                            <textarea
                                rows={3}
                                value={actNote}
                                onChange={(e) => setActNote(e.target.value)}
                                placeholder={actType === 'call'
                                    ? "Qo'ng'iroq natijasi: muddati belgilandi, qayta aloqaga chiqamiz..."
                                    : "Izoh qoldiring..."}
                                className="w-full px-3 py-2.5 text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                            />
                            <button
                                type="submit"
                                disabled={addingAct}
                                className="w-full py-2.5 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                            >
                                {addingAct
                                    ? <Icon icon="solar:refresh-bold-duotone" className="w-4 h-4 animate-spin" />
                                    : <Icon icon="solar:plain-2-bold-duotone" className="w-4 h-4" />}
                                Saqlash
                            </button>
                        </form>
                    </div>

                    {/* Activity Timeline */}
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm">
                        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">
                            Faoliyat tarixi
                            <span className="ml-2 px-2 py-0.5 text-xs bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 rounded-full">
                                {lead.activities.length}
                            </span>
                        </h2>
                        {lead.activities.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-10 text-gray-400 dark:text-gray-400">
                                <Icon icon="solar:pulse-bold-duotone" className="w-10 h-10 mb-2" />
                                <p className="text-sm">Faoliyat yo'q</p>
                            </div>
                        ) : (
                            <div className="space-y-1">
                                {lead.activities.map((act, idx) => {
                                    const def = ACTIVITY_ICONS[act.type] ?? { icon: 'solar:info-circle-bold-duotone', color: 'bg-gray-100 text-gray-500' };
                                    return (
                                        <div key={act.id} className="flex gap-3 py-3 border-b border-gray-50 dark:border-gray-700/50 last:border-0">
                                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${def.color}`}>
                                                <Icon icon={def.icon} className="w-3.5 h-3.5" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <span className="text-sm font-medium text-gray-800 dark:text-gray-200">{act.user.name}</span>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs text-gray-400 dark:text-gray-500 flex-shrink-0">
                                                            {formatDateTime(act.createdAt)}
                                                        </span>
                                                        {user?.role === 'ADMIN' && (
                                                            <button
                                                                onClick={() => handleDeleteActivity(act.id)}
                                                                className="p-1 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                                                title="O'chirish"
                                                            >
                                                                <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                                {act.note && (
                                                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5 leading-relaxed">{act.note}</p>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Lost Reason Modal */}
            {changingStage && (
                <ModalOverlay
                  onClose={() => { setChangingStage(false); setPendingStage(null); setLostReason(''); }}
                  label="Rad etish sababi"
                  compact closeOnBackdrop={false}
                >
                    <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm p-6">
                        <h3 className="text-base font-bold text-gray-900 dark:text-white mb-1">Rad etish sababi</h3>
                        <p className="text-sm text-gray-500 mb-4">Mijoz nima sababdan rad etganini yozing</p>
                        <textarea
                            rows={3}
                            value={lostReason}
                            onChange={(e) => setLostReason(e.target.value)}
                            placeholder="Narx mos kelmadi, raqobatchi tanladi..."
                            className="w-full px-3 py-2.5 text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-red-500 resize-none mb-4"
                        />
                        <div className="flex gap-3">
                            <button
                                onClick={() => { setChangingStage(false); setPendingStage(null); setLostReason(''); }}
                                className="flex-1 py-2.5 text-sm font-medium border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                            >
                                Bekor
                            </button>
                            <button
                                onClick={handleStageLost}
                                className="flex-1 py-2.5 text-sm font-medium bg-red-600 hover:bg-red-700 text-white rounded-xl transition-colors"
                            >
                                Saqlash
                            </button>
                        </div>
                    </div>
                </ModalOverlay>
            )}
        </div>
    );
}
