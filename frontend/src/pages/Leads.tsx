import { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import apiClient from '../lib/api';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { useIsMobile } from '../utils/useIsMobile';
import LeadMobileList, { type LeadRow } from '../components/leads/LeadMobileList';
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

export type LeadStage =
    | 'COLD'
    | 'IN_PROGRESS'
    | 'MEETING'
    | 'FOLLOW_UP'
    | 'CLOSED_WON'
    | 'CLOSED_LOST'
    | 'WRONG_NUMBER'
    | 'UNREACHABLE';

export interface Lead {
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
    createdAt: string;
    updatedAt: string;
    assignedTo: { id: number; name: string } | null;
    _count: { activities: number };
    activities: { note: string | null; createdAt: string; type: string }[];
    invoicesCount?: number;
}

interface User { id: number; name: string; role: string; }

const STAGES: { key: LeadStage | 'ALL'; label: string; color: string; dot: string }[] = [
    { key: 'ALL', label: 'Barchasi', color: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
    { key: 'COLD', label: 'Yangi', color: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300', dot: 'bg-blue-400' },
    { key: 'IN_PROGRESS', label: 'Aloqada', color: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', dot: 'bg-amber-400' },
    { key: 'MEETING', label: 'Uchrashuv', color: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300', dot: 'bg-violet-500' },
    { key: 'FOLLOW_UP', label: "O'ylanyapti", color: 'bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300', dot: 'bg-orange-400' },
    { key: 'CLOSED_WON', label: 'Mijoz', color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300', dot: 'bg-emerald-500' },
    { key: 'CLOSED_LOST', label: 'Rad etdi', color: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300', dot: 'bg-red-400' },
    { key: 'WRONG_NUMBER', label: "Raqam xato", color: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300', dot: 'bg-rose-400' },
    { key: 'UNREACHABLE', label: "O'chiq / Ko'tarmadi", color: 'bg-yellow-50 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-300', dot: 'bg-yellow-400' },
];

/** Tablar: bosqichlar va "Bugun qo'ng'iroq" (bugungi hamda kechikkan qo'ng'iroqlar) */
type LeadTab = LeadStage | 'ALL' | 'DUE';
const TABS: { key: LeadTab; label: string }[] = [
    { key: 'ALL', label: 'Barchasi' },
    { key: 'DUE', label: "Bugun qo'ng'iroq" },
    ...STAGES.filter((s) => s.key !== 'ALL'),
];
const DUE_PREVIEW = 5;
const FINISHED_STAGES: LeadStage[] = ['CLOSED_WON', 'CLOSED_LOST', 'WRONG_NUMBER'];

const toRow = (lead: Lead): LeadRow => ({
    ...lead,
    stageLabel: STAGES.find((s) => s.key === lead.stage)?.label ?? lead.stage,
    finished: FINISHED_STAGES.includes(lead.stage),
    note: lead.activities?.[0]?.note ?? null,
    shipments: lead.stage === 'CLOSED_WON' ? lead.invoicesCount ?? null : null,
});

function StageBadge({ stage }: { stage: LeadStage }) {
    const s = STAGES.find((x) => x.key === stage) ?? STAGES[0];
    return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider ${s.color}`}>
            {s.label}
        </span>
    );
}

function AddLeadModal({
    onClose,
    onCreated,
}: {
    onClose: () => void;
    onCreated: (lead: Lead) => void;
}) {
    const [form, setForm] = useState({
        companyName: '', inn: '', productType: '', phone: '', contactPerson: '', estimatedExportVolume: '',
        region: '', district: '', exportedCountries: '', partners: ''
    });
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.companyName.trim()) { toast.error('Firma nomi majburiy'); return; }
        setSaving(true);
        try {
            const { data } = await apiClient.post('/leads', form);
            toast.success('Lid qo\'shildi');
            onCreated(data);
            onClose();
        } catch (err: any) {
            toast.error(apiErrorMessage(err, "Lid qo'shilmadi"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <ModalOverlay
          onClose={onClose}
          label="Yangi lid qo'shish"
          guardInput dismissible={!saving}
          className="overflow-y-auto p-4"
        >
            <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg p-6 my-8">
                <div className="flex items-center justify-between mb-5">
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">Yangi lid qo'shish</h2>
                    <button aria-label="Yopish" onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                        <Icon icon="solar:close-circle-bold-duotone" className="w-5 h-5 text-gray-500" />
                    </button>
                </div>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="leads-1" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                            Firma nomi <span className="text-red-500">*</span>
                        </label>
                        <input id="leads-1"
                            className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder="OOO Iqbol Trade"
                            value={form.companyName}
                            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor="leads-2" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Viloyat</label>
                            <input id="leads-2"
                                className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                placeholder="Namangan"
                                value={form.region}
                                onChange={(e) => setForm({ ...form, region: e.target.value })}
                            />
                        </div>
                        <div>
                            <label htmlFor="leads-3" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tuman</label>
                            <input id="leads-3"
                                className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                placeholder="Uychi tumani"
                                value={form.district}
                                onChange={(e) => setForm({ ...form, district: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor="leads-4" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tahminiy hajmi</label>
                            <input id="leads-4"
                                className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                placeholder="100 tonna"
                                value={form.estimatedExportVolume}
                                onChange={(e) => setForm({ ...form, estimatedExportVolume: e.target.value })}
                            />
                        </div>
                        <div className="opacity-0 pointer-events-none"></div>
                    </div>



                    <div>
                        <label htmlFor="leads-5" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Export qilgan davlatlari</label>
                        <input id="leads-5"
                            className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder="Rossiya, Xitoy, Turkiya..."
                            value={form.exportedCountries}
                            onChange={(e) => setForm({ ...form, exportedCountries: e.target.value })}
                        />
                    </div>

                    <div>
                        <label htmlFor="leads-6" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Xamkorlari</label>
                        <input id="leads-6"
                            className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder="Logistika kompaniyalari, agentlar..."
                            value={form.partners}
                            onChange={(e) => setForm({ ...form, partners: e.target.value })}
                        />
                    </div>

                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 px-4 py-2.5 text-sm font-medium border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                        >
                            Bekor
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="flex-1 px-4 py-2.5 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                        >
                            {saving ? <Icon icon="solar:refresh-bold-duotone" className="w-4 h-4 animate-spin" /> : <Icon icon="solar:add-circle-bold-duotone" className="w-4 h-4" />}
                            Qo'shish
                        </button>
                    </div>
                </form>
            </div>
        </ModalOverlay>
    );
}

export default function Leads() {
    const isMobile = useIsMobile();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [leads, setLeads] = useState<Lead[]>([]);
    const [selectedLeads, setSelectedLeads] = useState<number[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState<number>(() => Number(sessionStorage.getItem('leads_page')) || 1);
    const [limit, setLimit] = useState<number>(() => Number(sessionStorage.getItem('leads_limit')) || 25);
    const [loading, setLoading] = useState(true);
    const [activeStage, setActiveStage] = useState<LeadTab>(() => (sessionStorage.getItem('leads_stage') as LeadTab) || 'ALL');
    const [search, setSearch] = useState<string>(() => sessionStorage.getItem('leads_search') || '');
    const [debouncedSearch, setDebouncedSearch] = useState<string>(() => sessionStorage.getItem('leads_search') || '');
    const [filterSeller, setFilterSeller] = useState<string>(() => sessionStorage.getItem('leads_seller') || '');
    const [filterRegion, setFilterRegion] = useState<string>(() => sessionStorage.getItem('leads_region') || '');
    const [filterType, setFilterType] = useState<string>(() => sessionStorage.getItem('leads_type') || '');
    const [filterVolume, setFilterVolume] = useState<string>(() => sessionStorage.getItem('leads_volume') || '');
    const [filterCountry, setFilterCountry] = useState<string>(() => sessionStorage.getItem('leads_country') || '');
    const [filterPartners, setFilterPartners] = useState<string>(() => sessionStorage.getItem('leads_partners') || '');
    const [sortField, setSortField] = useState<string>(() => sessionStorage.getItem('leads_sort_field') || 'updatedAt');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>(() => (sessionStorage.getItem('leads_sort_order') as 'asc' | 'desc') || 'desc');
    const [showModal, setShowModal] = useState(false);
    const [users, setUsers] = useState<User[]>([]);
    const importRef = useRef<HTMLInputElement>(null);
    const searchTimerRef = useRef<any>(null);
    const isInitialMount = useRef(true);
    const [importing, setImporting] = useState(false);
    const [due, setDue] = useState<{ leads: Lead[]; total: number }>({ leads: [], total: 0 });
    const [selecting, setSelecting] = useState(false);
    const [showFilters, setShowFilters] = useState(false);
    const requestRef = useRef(0);
    // Telefonda "Barchasi": bugungi qo'ng'iroqlar tepada alohida, qolganlari pastda
    const split = isMobile && activeStage === 'ALL';

    const fetchLeads = async () => {
        const request = ++requestRef.current;
        setLoading(true);
        setSelectedLeads([]);
        try {
            const params: any = {};
            if (activeStage === 'DUE') params.reminder = 'due';
            else if (activeStage !== 'ALL') params.stage = activeStage;
            if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
            if (filterSeller) params.assignedToId = filterSeller;
            if (filterRegion.trim()) params.region = filterRegion.trim();
            if (filterType.trim()) params.productType = filterType.trim();
            if (filterVolume) params.exportVolume = filterVolume;
            if (filterCountry.trim()) params.exportedCountries = filterCountry.trim();
            if (filterPartners.trim()) params.partners = filterPartners.trim();
            params.page = page;
            params.limit = limit;
            // Qo'ng'iroqlar ro'yxatida ustun tanlanmagan bo'lsa eng yaqin sanasi tepada
            const byCall = activeStage === 'DUE' && sortField === 'updatedAt';
            params.sortField = byCall ? 'nextCallAt' : sortField;
            params.sortOrder = byCall ? 'desc' : sortOrder;
            if (split) params.reminder = 'rest';

            const [{ data }, dueResponse] = await Promise.all([
                apiClient.get('/leads', { params }),
                split && page === 1
                    ? apiClient.get('/leads', { params: { ...params, reminder: 'due', limit: DUE_PREVIEW, sortField: 'nextCallAt', sortOrder: 'desc' } })
                    : null,
            ]);
            if (request !== requestRef.current) return;
            setDue({ leads: dueResponse?.data?.data ?? [], total: dueResponse?.data?.total ?? 0 });
            if (data && data.data) {
                setLeads(data.data);
                setTotal(data.total);
            } else {
                setLeads(Array.isArray(data) ? data : []);
                setTotal(Array.isArray(data) ? data.length : 0);
            }
        } catch {
            if (request === requestRef.current) toast.error("Lidlarni yuklashda xatolik");
        } finally {
            if (request === requestRef.current) setLoading(false);
        }
    };

    const fetchUsers = async () => {
        try {
            const { data } = await apiClient.get('/workers');
            setUsers(data.filter((u: User) => u.role === 'MANAGER' || u.role === 'ADMIN' || u.role === 'SELLER'));
        } catch { /* ignore */ }
    };

    // Initial load for users
    useEffect(() => { fetchUsers(); }, []);

    // Fetch leads whenever any filter state changes
    useEffect(() => {
        if (isInitialMount.current) {
            isInitialMount.current = false;
        } else {
            setPage(1);
        }
    }, [activeStage, debouncedSearch, filterSeller, filterRegion, filterType, filterVolume, filterCountry, filterPartners, sortField, sortOrder]);

    useEffect(() => {
        sessionStorage.setItem('leads_page', page.toString());
        sessionStorage.setItem('leads_limit', limit.toString());
        sessionStorage.setItem('leads_stage', activeStage);
        sessionStorage.setItem('leads_search', search);
        sessionStorage.setItem('leads_seller', filterSeller);
        sessionStorage.setItem('leads_region', filterRegion);
        sessionStorage.setItem('leads_type', filterType);
        sessionStorage.setItem('leads_volume', filterVolume);
        sessionStorage.setItem('leads_country', filterCountry);
        sessionStorage.setItem('leads_partners', filterPartners);
        sessionStorage.setItem('leads_sort_field', sortField);
        sessionStorage.setItem('leads_sort_order', sortOrder);
    }, [page, limit, activeStage, search, filterSeller, filterRegion, filterType, filterVolume, filterCountry, filterPartners, sortField, sortOrder]);

    useEffect(() => {
        fetchLeads();
    }, [activeStage, debouncedSearch, filterSeller, filterRegion, filterType, filterVolume, filterCountry, filterPartners, page, limit, sortField, sortOrder, split]);

    const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.checked) {
            setSelectedLeads(leads.map(l => l.id));
        } else {
            setSelectedLeads([]);
        }
    };

    const handleSelectLead = (id: number, checked: boolean) => {
        if (checked) {
            setSelectedLeads(prev => [...prev, id]);
        } else {
            setSelectedLeads(prev => prev.filter(leadId => leadId !== id));
        }
    };

    const handleBulkDelete = async () => {
        if (!(await confirmAction({ title: `${selectedLeads.length} ta lid o'chirilsinmi?`, message: "Ularni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;
        try {
            await apiClient.post('/leads/bulk-delete', { ids: selectedLeads });
            toast.success("Tanlangan lidlar o'chirildi");
            setSelectedLeads([]);
            setSelecting(false);
            fetchLeads();
        } catch (err: any) {
            toast.error(apiErrorMessage(err, "Lidlar o'chirilmadi"));
        }
    };

    const handleSort = (field: string) => {
        if (sortField === field) {
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortOrder('asc');
        }
    };

    const ariaSort = (field: string) => (sortField !== field ? undefined : sortOrder === 'asc' ? 'ascending' as const : 'descending' as const);

    const renderSortIcon = (field: string) => {
        if (sortField !== field) return <Icon icon="solar:sort-vertical-bold-duotone" className="inline w-3 h-3 ml-1 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />;
        return <Icon icon={sortOrder === 'asc' ? "solar:alt-arrow-up-bold-duotone" : "solar:alt-arrow-down-bold-duotone"} className="inline w-3 h-3 ml-1 text-blue-500" />;
    };

    // Handle search debounce separately
    useEffect(() => {
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        searchTimerRef.current = setTimeout(() => {
            setDebouncedSearch(search);
        }, 400);
        return () => {
            if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        };
    }, [search]);

    // Handle search input change
    const handleSearchInput = (val: string) => {
        setSearch(val);
    };

    // Handle region select change
    const handleRegionChange = (val: string) => {
        setFilterRegion(val);
    };

    // Handle volume select change
    const handleVolumeChange = (val: string) => {
        setFilterVolume(val);
    };

    // Handle stage tab change
    const handleStageChange = (s: LeadTab) => {
        setActiveStage(s);
    };

    const clearFilters = () => {
        setSearch('');
        setDebouncedSearch('');
        setFilterSeller('');
        setFilterRegion('');
        setFilterType('');
        setFilterVolume('');
        setFilterCountry('');
        setFilterPartners('');
    };

    const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setImporting(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            await apiClient.post('/leads/import', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success("Lidlar import qilindi");
            fetchLeads();
        } catch (err: any) {
            toast.error(apiErrorMessage(err, 'Import xatosi'));
        } finally {
            setImporting(false);
            if (importRef.current) importRef.current.value = '';
        }
    };

    const regions = [
        "Andijon", "Buxoro", "Farg'ona", "Jizzax", "Xorazm", "Namangan", "Navoiy",
        "Qashqadaryo", "Qoraqalpog'iston", "Samarqand", "Sirdaryo", "Surxondaryo", "Toshkent"
    ];

    const activeFilters = [filterRegion, filterVolume, filterCountry, filterPartners].filter(Boolean).length;
    const pageCount = Math.max(1, Math.ceil(total / limit));
    const field = 'w-full h-11 px-3 text-base md:text-sm rounded-xl border border-[#D5D9E0] dark:border-gray-700 bg-white dark:bg-gray-800 text-[#151A22] dark:text-gray-100 placeholder:text-[#5B6472] dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#004E98]/30';
    const secondary = 'inline-flex items-center justify-center gap-2 h-11 px-4 text-sm font-semibold rounded-xl border border-[#D5D9E0] dark:border-gray-700 bg-white dark:bg-gray-800 text-[#151A22] dark:text-gray-100 hover:bg-[#F4F6F9] dark:hover:bg-gray-700 transition-colors disabled:opacity-50';
    const muted = 'text-[#5B6472] dark:text-gray-400';
    const importButton = (
        <button type="button" onClick={() => importRef.current?.click()} disabled={importing} className={secondary}>
            <Icon icon={importing ? 'solar:refresh-bold-duotone' : 'solar:upload-bold-duotone'} className={`w-4 h-4 ${importing ? 'animate-spin' : ''}`} />
            Excel'dan import
        </button>
    );
    const mobileList = (items: Lead[]) => (
        <LeadMobileList rows={items.map(toRow)} selected={selecting ? selectedLeads : null} onSelect={handleSelectLead} onOpen={(id) => navigate(`/leads/${id}`)} dial={formatPhoneForCall} />
    );

    return (
        <div className={`flex flex-col gap-4 text-[#151A22] dark:text-gray-100 ${isMobile ? 'pb-10' : ''}`}>
            <input ref={importRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={handleImport} />
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Lidlar</h1>
                <div className="flex items-center gap-2">
                    {!isMobile && selectedLeads.length > 0 && (
                        <button type="button" onClick={handleBulkDelete} className={`${secondary} text-[#B42318] dark:text-red-400`}>
                            <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-4 h-4" />
                            {selectedLeads.length} tani o'chirish
                        </button>
                    )}
                    {!isMobile && importButton}
                    <button type="button" onClick={() => setShowModal(true)} className="inline-flex items-center gap-1.5 h-11 pl-3 pr-4 text-[15px] font-semibold rounded-xl text-[#FFFFFF] bg-[#004E98] hover:bg-[#004485] dark:bg-[#1D6DBB] dark:hover:bg-[#2A7BCB] transition-colors">
                        <Icon icon="solar:add-circle-bold-duotone" className="w-5 h-5" />
                        Yangi lid
                    </button>
                </div>
            </div>

            <div className="flex flex-col md:flex-row gap-2.5">
                <div className="flex flex-1 gap-2.5">
                    <div className="relative flex-1 min-w-0">
                        <Icon icon="solar:magnifer-bold-duotone" className={`absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 ${muted}`} />
                        <input type="search" aria-label="Lid qidirish" placeholder="Firma, STIR yoki telefon" value={search} onChange={(e) => handleSearchInput(e.target.value)} className={`${field} pl-10`} />
                    </div>
                    {isMobile && (
                        <button type="button" aria-expanded={showFilters} aria-label={activeFilters > 0 ? `Filtrlar: ${activeFilters} ta tanlangan` : 'Filtrlar'} onClick={() => setShowFilters((v) => !v)} className={`${secondary} relative w-11 px-0! shrink-0 ${showFilters ? 'bg-[#EAF1F9] dark:bg-gray-700' : ''}`}>
                            <Icon icon="solar:tuning-bold-duotone" className="w-6 h-6" />
                            {activeFilters > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-[#004E98] dark:bg-[#1D6DBB] text-[#FFFFFF] text-xs font-bold flex items-center justify-center">{activeFilters}</span>}
                        </button>
                    )}
                </div>
                {(!isMobile || showFilters) && (
                    <div className="grid grid-cols-2 md:flex gap-2.5">
                        <select aria-label="Viloyat" value={filterRegion} onChange={(e) => handleRegionChange(e.target.value)} className={`${field} md:w-40`}>
                            <option value="">Viloyat</option>
                            {regions.map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                        <select aria-label="Eksport hajmi" value={filterVolume} onChange={(e) => handleVolumeChange(e.target.value)} className={`${field} md:w-40`}>
                            <option value="">Eksport hajmi</option>
                            <option value="low">Past (&lt;10)</option>
                            <option value="medium">O'rta (10-30)</option>
                            <option value="high">Yuqori (&gt;30)</option>
                        </select>
                        <input type="text" aria-label="Eksport davlati" placeholder="Eksport davlati" value={filterCountry} onChange={(e) => setFilterCountry(e.target.value)} className={`${field} md:w-36`} />
                        <input type="text" aria-label="Hamkorlar" placeholder="Hamkorlar" value={filterPartners} onChange={(e) => setFilterPartners(e.target.value)} className={`${field} md:w-32`} />
                        {(search || activeFilters > 0) && <button type="button" onClick={clearFilters} className={secondary}>Tozalash</button>}
                        {isMobile && importButton}
                    </div>
                )}
            </div>

            <div className="flex gap-2 -mx-4 px-4 md:mx-0 md:px-0 overflow-x-auto md:flex-wrap hide-scrollbar shrink-0">
                {TABS.map((tab) => (
                    <button
                        key={tab.key}
                        type="button"
                        aria-pressed={activeStage === tab.key}
                        onClick={() => handleStageChange(tab.key)}
                        className={`h-11 md:h-10 px-3.5 shrink-0 whitespace-nowrap rounded-xl text-sm font-semibold border transition-colors ${activeStage === tab.key
                            ? 'border-[#004E98] bg-[#004E98] text-[#FFFFFF] dark:border-[#1D6DBB] dark:bg-[#1D6DBB]'
                            : 'border-[#D5D9E0] dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-[#F4F6F9] dark:hover:bg-gray-700'
                            }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {isMobile ? (
                loading ? (
                    <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-16"><Icon icon="solar:refresh-bold-duotone" className={`w-7 h-7 animate-spin ${muted}`} /></div>
                ) : leads.length === 0 && due.leads.length === 0 ? (
                    <p className={`py-14 text-center text-[15px] ${muted}`}>{activeStage === 'DUE' ? "Bugun qo'ng'iroq qilinadigan lid yo'q" : 'Lidlar topilmadi'}</p>
                ) : (
                    <>
                        {due.leads.length > 0 && (
                            <section className="flex flex-col gap-2.5">
                                <div className="flex items-baseline justify-between gap-3">
                                    <h2 className="m-0 text-[15px] font-bold">Bugun qo'ng'iroq qilish kerak</h2>
                                    <span className={`text-[13px] ${muted}`}>{due.total} ta</span>
                                </div>
                                {mobileList(due.leads)}
                                {due.total > due.leads.length && <button type="button" onClick={() => handleStageChange('DUE')} className={secondary}>Hammasini ko'rish ({due.total})</button>}
                            </section>
                        )}
                        {leads.length > 0 && (
                            <section className="flex flex-col gap-2.5">
                                <div className="flex items-center justify-between gap-3">
                                    <h2 className="m-0 text-[15px] font-bold">{due.leads.length > 0 ? 'Qolgan lidlar' : TABS.find((tab) => tab.key === activeStage)?.label} <span className={`text-[13px] font-normal ${muted}`}>{total} ta</span></h2>
                                    <div className="flex items-center gap-3">
                                        {selecting && selectedLeads.length > 0 && (
                                            <button type="button" onClick={handleBulkDelete} className="h-11 text-sm font-semibold text-[#B42318] dark:text-red-400">O'chirish ({selectedLeads.length})</button>
                                        )}
                                        <button type="button" onClick={() => { setSelecting((v) => !v); setSelectedLeads([]); }} className="h-11 text-sm font-semibold text-[#004E98] dark:text-[#A9CEF5]">{selecting ? 'Bekor qilish' : 'Tanlash'}</button>
                                    </div>
                                </div>
                                {mobileList(leads)}
                            </section>
                        )}
                        {pageCount > 1 && (
                            <div className="flex items-center justify-between gap-3">
                                <span className={`text-[13px] ${muted}`}>{Math.min(total, (page - 1) * limit + 1)}–{Math.min(total, page * limit)} / {total}</span>
                                <div className="flex gap-1.5">
                                    <button type="button" aria-label="Oldingi sahifa" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))} className={`${secondary} w-11 px-0!`}><Icon icon="solar:alt-arrow-left-bold-duotone" className="w-5 h-5" /></button>
                                    <select aria-label="Sahifa" value={page} onChange={(e) => setPage(Number(e.target.value))} className={`${secondary} px-3`}>
                                        {Array.from({ length: pageCount }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1} / {pageCount}</option>)}
                                    </select>
                                    <button type="button" aria-label="Keyingi sahifa" disabled={page >= pageCount} onClick={() => setPage(p => p + 1)} className={`${secondary} w-11 px-0!`}><Icon icon="solar:alt-arrow-right-bold-duotone" className="w-5 h-5" /></button>
                                </div>
                            </div>
                        )}
                    </>
                )
            ) : (
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
                {loading ? (
                    <div className="flex items-center justify-center py-16">
                        <Icon icon="solar:refresh-bold-duotone" className="w-7 h-7 animate-spin text-blue-500" />
                    </div>
                ) : leads.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                        <Icon icon="solar:inbox-bold-duotone" className="w-12 h-12 mb-3 opacity-40" />
                        <p className="text-sm font-medium">Lidlar topilmadi</p>
                        <p className="text-xs mt-1">Yangi lid qo'shish yoki Excel import qiling</p>
                    </div>
                ) : (
                    <>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-gray-100 dark:border-gray-800">
                                    <th className="px-4 py-4 w-10 text-center">
                                        <input
                                            type="checkbox"
                                            className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-indigo-500 bg-gray-50 dark:bg-gray-800 cursor-pointer"
                                            checked={leads.length > 0 && selectedLeads.length === leads.length}
                                            onChange={handleSelectAll}
                                        />
                                    </th>
                                    <th className="text-left text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider" aria-sort={ariaSort('companyName')}>
                                        <button type="button" onClick={() => handleSort('companyName')} className="group w-full px-4 py-4 text-left font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                            Firma {renderSortIcon('companyName')}
                                        </button>
                                    </th>
                                    <th className="text-left text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider" aria-sort={ariaSort('region')}>
                                        <button type="button" onClick={() => handleSort('region')} className="group w-full px-4 py-4 text-left font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                            Manzil {renderSortIcon('region')}
                                        </button>
                                    </th>
                                    <th className="text-left text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider" aria-sort={ariaSort('estimatedExportVolume')}>
                                        <button type="button" onClick={() => handleSort('estimatedExportVolume')} className="group w-full px-4 py-4 text-left font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                            Eksport hajmi {renderSortIcon('estimatedExportVolume')}
                                        </button>
                                    </th>
                                    <th className="text-left text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider" aria-sort={ariaSort('exportedCountries')}>
                                        <button type="button" onClick={() => handleSort('exportedCountries')} className="group w-full px-4 py-4 text-left font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                            Eksport davlatlari {renderSortIcon('exportedCountries')}
                                        </button>
                                    </th>
                                    <th className="text-left text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider" aria-sort={ariaSort('partners')}>
                                        <button type="button" onClick={() => handleSort('partners')} className="group w-full px-4 py-4 text-left font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                            Hamkorlar {renderSortIcon('partners')}
                                        </button>
                                    </th>
                                    <th className="text-left text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider" aria-sort={ariaSort('stage')}>
                                        <button type="button" onClick={() => handleSort('stage')} className="group w-full px-4 py-4 text-left font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                            Holat {renderSortIcon('stage')}
                                        </button>
                                    </th>
                                    <th className="text-left text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider" aria-sort={ariaSort('nextCallAt')}>
                                        <button type="button" onClick={() => handleSort('nextCallAt')} className="group w-full px-4 py-4 text-left font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                            Keyingi qo'ng'iroq {renderSortIcon('nextCallAt')}
                                        </button>
                                    </th>
                                    <th className="px-4 py-4 text-left text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Izoh</th>
                                    {activeStage === 'CLOSED_WON' && (
                                        <th className="px-4 py-4 text-left text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Yuklar soni</th>
                                    )}
                                    <th className="px-4 py-4" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-700/50">
                                {leads.map((lead) => {
                                    const isOverdue = lead.nextCallAt && new Date(lead.nextCallAt) < new Date() &&
                                        lead.stage !== 'CLOSED_WON' && lead.stage !== 'CLOSED_LOST';
                                    return (
                                        <tr
                                            key={lead.id}
                                            onClick={(e) => {
                                                if ((e.target as HTMLElement).closest('input[type="checkbox"], a')) return;
                                                navigate(`/leads/${lead.id}`);
                                            }}
                                            className="hover:bg-blue-50/30 dark:hover:bg-blue-900/5 cursor-pointer transition-colors group"
                                        >
                                            <td className="px-4 py-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                                                <input
                                                    type="checkbox"
                                                    className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-indigo-500 bg-gray-50 dark:bg-gray-800 cursor-pointer"
                                                    checked={selectedLeads.includes(lead.id)}
                                                    onChange={(e) => handleSelectLead(lead.id, e.target.checked)}
                                                />
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <Link to={`/leads/${lead.id}`} className="text-sm font-medium text-gray-900 dark:text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                                                    {lead.companyName}
                                                </Link>
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400">
                                                {lead.region ? (
                                                    <span className="truncate max-w-[150px] block" title={`${lead.region}${lead.district ? `, ${lead.district}` : ''}`}>
                                                        {lead.region}{lead.district ? `, ${lead.district}` : ''}
                                                    </span>
                                                ) : '—'}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm">
                                                {lead.estimatedExportVolume ? (() => {
                                                    const vol = Number(lead.estimatedExportVolume);
                                                    const isNumeric = !isNaN(vol);
                                                    let colorClass = "text-gray-500 dark:text-gray-400 font-medium";

                                                    if (isNumeric) {
                                                        if (vol > 30) {
                                                            colorClass = "text-emerald-600 dark:text-emerald-400 font-bold";
                                                        } else if (vol >= 10) {
                                                            colorClass = "text-amber-500 dark:text-amber-400 font-semibold";
                                                        } else {
                                                            colorClass = "text-red-500 dark:text-red-400 font-medium";
                                                        }
                                                    }

                                                    return (
                                                        <span className={colorClass}>
                                                            {isNumeric ? Math.round(vol).toLocaleString() : lead.estimatedExportVolume}
                                                        </span>
                                                    );
                                                })() : <span className="text-gray-300 dark:text-gray-700">—</span>}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400">
                                                <span className="truncate max-w-[150px] block" title={lead.exportedCountries || ''}>
                                                    {lead.exportedCountries || '—'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400">
                                                <span className="truncate max-w-[150px] block" title={lead.partners || ''}>
                                                    {lead.partners || '—'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <StageBadge stage={lead.stage} />
                                            </td>
                                            <td className="px-4 py-3.5">
                                                {lead.nextCallAt ? (
                                                    <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold shadow-sm border ${
                                                        isOverdue 
                                                            ? 'bg-red-100 text-red-700 border-red-200 animate-pulse' 
                                                            : 'bg-indigo-50 text-indigo-700 border-indigo-100 dark:bg-indigo-900/20 dark:text-indigo-300 dark:border-indigo-800'
                                                    }`}>
                                                        <Icon icon={isOverdue ? "solar:incoming-call-bold-duotone" : "solar:calendar-mark-bold-duotone"} className="w-3.5 h-3.5" />
                                                        {formatDate(lead.nextCallAt)}
                                                    </div>
                                                ) : (
                                                    <span className="text-sm text-gray-300 dark:text-gray-600">—</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 max-w-[250px]">
                                                {lead.activities?.[0] ? (
                                                    <div>
                                                        <p className="text-[11px] text-gray-700 dark:text-gray-300 font-medium line-clamp-2 leading-relaxed" title={lead.activities[0].note || ''}>
                                                            {lead.activities[0].note || lead.activities[0].type}
                                                        </p>
                                                        <p className="text-[11px] text-gray-400 mt-1 flex items-center gap-1">
                                                            <Icon icon="solar:clock-circle-bold-duotone" className="w-2.5 h-2.5" />
                                                            {formatDateTime(lead.activities[0].createdAt)}
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <span className="text-sm text-gray-300 dark:text-gray-600">—</span>
                                                )}
                                            </td>
                                            {activeStage === 'CLOSED_WON' && (
                                                <td className="px-4 py-3.5 text-center">
                                                    <div className="inline-flex flex-col items-center justify-center">
                                                        <span className="text-gray-900 dark:text-gray-100 font-black text-sm">
                                                            {lead.invoicesCount !== undefined ? lead.invoicesCount : 0}
                                                        </span>
                                                        <span className="text-[11px] text-gray-500 uppercase font-bold tracking-widest mt-0.5">ta yuk</span>
                                                    </div>
                                                </td>
                                            )}
                                            <td className="px-4 py-3.5 text-right">
                                                <Icon icon="solar:arrow-right-bold-duotone" className="w-4 h-4 text-gray-300 opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all text-blue-500" />
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                        
                        {/* Pagination */}
                        <div className="flex items-center justify-between px-4 py-3 bg-gray-50 dark:bg-gray-800/50 border-t border-gray-100 dark:border-gray-700">
                            <div className="flex flex-1 items-center justify-between">
                                <div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Ko'rsatilyapti <span className="font-bold text-gray-900 dark:text-white">{Math.min(total, (page - 1) * limit + 1)}</span> dan{' '}
                                        <span className="font-bold text-gray-900 dark:text-white">{Math.min(total, page * limit)}</span> gacha, jami{' '}
                                        <span className="font-bold text-gray-900 dark:text-white">{total}</span> ta lid
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <select
                                        value={limit}
                                        onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
                                        className="text-[11px] bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-gray-700 dark:text-gray-200 outline-none"
                                    >
                                        <option value={25}>25 ta</option>
                                        <option value={50}>50 ta</option>
                                        <option value={100}>100 ta</option>
                                    </select>
                                    <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px" aria-label="Pagination">
                                        <button
                                            onClick={() => setPage(p => Math.max(1, p - 1))}
                                            disabled={page === 1}
                                            className="relative inline-flex items-center px-1.5 py-1.5 rounded-l-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50"
                                        >
                                            <span className="sr-only">Oldingi</span>
                                            <Icon icon="solar:alt-arrow-left-bold-duotone" className="h-4 w-4" />
                                        </button>
                                        {[...Array(Math.ceil(total / limit))].map((_, i) => {
                                            const p = i + 1;
                                            // Show only some page numbers if there are too many
                                            if (
                                                p === 1 || 
                                                p === Math.ceil(total / limit) || 
                                                (p >= page - 1 && p <= page + 1)
                                            ) {
                                                return (
                                                    <button
                                                        key={p}
                                                        onClick={() => setPage(p)}
                                                        className={`relative inline-flex items-center px-3 py-1.5 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs font-medium ${
                                                            page === p 
                                                                ? 'z-10 bg-blue-50 dark:bg-blue-900/20 border-blue-500 text-blue-600 dark:text-blue-400' 
                                                                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                                                        }`}
                                                    >
                                                        {p}
                                                    </button>
                                                );
                                            } else if (
                                                (p === 2 && page > 3) || 
                                                (p === Math.ceil(total / limit) - 1 && page < Math.ceil(total / limit) - 2)
                                            ) {
                                                return (
                                                    <span key={p} className="relative inline-flex items-center px-3 py-1.5 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs text-gray-700 dark:text-gray-300">
                                                        ...
                                                    </span>
                                                );
                                            }
                                            return null;
                                        })}
                                        <button
                                            onClick={() => setPage(p => p + 1)}
                                            disabled={page * limit >= total}
                                            className="relative inline-flex items-center px-1.5 py-1.5 rounded-r-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50"
                                        >
                                            <span className="sr-only">Keyingi</span>
                                            <Icon icon="solar:alt-arrow-right-bold-duotone" className="h-4 w-4" />
                                        </button>
                                    </nav>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
            )}

            {showModal && (
                <AddLeadModal
                    onClose={() => setShowModal(false)}
                    onCreated={() => void fetchLeads()}
                />
            )}
        </div>
    );
}
