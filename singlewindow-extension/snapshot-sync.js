// karantin-sync.js va expertiza-sync.js uchun umumiy: qachon o'qish va natijani eslab qolish.
// ---------------------------------------------------------------------------
// readSession() — kirilgan bo'lsa { key, ... } (key almashsa boshqa korxona deb darhol qayta o'qiladi),
// readSnapshot(session) — saytdan o'qilgan holat. Natija chrome.storage.local ga yoziladi, u yerdan
// prodeklarant-sync.js ochiq Prodeklarant sahifasi orqali bazaga jo'natadi.
function startSnapshotSync({ label, prefix, refreshMs, minGapMs, readSession, readSnapshot }) {
    // Hech narsa o'zgarmagan bo'lsa shuncha vaqtgacha qayta yuborilmaydi
    const RESEND_MS = 30 * 60 * 1000;
    const WATCH_MS = 3000;

    // chrome.storage kalitlarni alifbo tartibida qaytaradi — tartib farqi o'zgarish deb olinmasin
    const contentOf = (snapshot) => JSON.stringify({ ...snapshot, capturedAt: '' }, (_key, value) => (
        value && typeof value === 'object' && !Array.isArray(value)
            ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
            : value
    ));

    async function store(snapshot) {
        const key = prefix + snapshot.tin;
        const previous = (await chrome.storage.local.get(key))[key];
        const unchanged = previous
            && contentOf(previous.snapshot) === contentOf(snapshot)
            && Date.now() - Date.parse(previous.snapshot.capturedAt) < RESEND_MS;
        if (!unchanged) await chrome.storage.local.set({ [key]: { snapshot, sent: false } });
    }

    let running = false;
    let lastRunAt = 0;
    let lastKey = '';

    async function sync() {
        const session = readSession();
        if (!session || running) return;
        running = true;
        lastRunAt = Date.now();
        lastKey = session.key;
        try {
            const snapshot = await readSnapshot(session);
            if (snapshot) await store(snapshot);
        } catch (err) {
            // Xatoda avval saqlangani o'zgarmaydi — keyingi yangilashda qayta uriniladi
            console.warn(`[Prodeklarant] ${label} ma'lumoti o'qilmadi:`, err && err.message);
        } finally {
            running = false;
        }
    }

    const timer = setInterval(() => {
        // Kengaytma qayta yuklangan bo'lsa bu nusxa eskirgan — jim to'xtaydi
        if (!chrome.runtime || !chrome.runtime.id) {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onTabSwitch);
            return;
        }
        const session = readSession();
        if (!session) lastKey = '';
        else if (session.key !== lastKey || Date.now() - lastRunAt >= refreshMs) sync();
    }, WATCH_MS);

    // Xodim boshqa saytga o'tayotganda ham yangilanadi, lekin minGapMs dan tez-tez emas
    function onTabSwitch() {
        if (Date.now() - lastRunAt >= minGapMs) sync();
    }
    document.addEventListener('visibilitychange', onTabSwitch);

    sync();
}
