// Prodeklarant sahifasida ishlaydi: karantin-sync.js va expertiza-sync.js eslab qolgan ma'lumotni ilovaga uzatadi.
// Bazaga ilovaning o'zi yozadi (frontend: components/KarantinSyncBridge.tsx) — kirish tokeni
// kengaytmaga berilmaydi. Yuborilmagani saqlanib turadi va ilova tayyor bo'lganda jo'natiladi.
(() => {
    const SOURCES = [
        { prefix: 'karantinSnapshot:', message: 'PRODEKLARANT_KARANTIN' },
        { prefix: 'expertizaSnapshot:', message: 'PRODEKLARANT_EXPERTIZA' },
    ];
    const REPLY_TIMEOUT_MS = 20000;
    const RETRY_MS = 60 * 1000;

    function sendToApp(message, snapshot) {
        return new Promise((resolve) => {
            const requestId = `snapshot-${Date.now()}-${Math.random().toString(36).slice(2)}`;
            const finish = (ok) => {
                clearTimeout(timeout);
                window.removeEventListener('message', handler);
                resolve(ok);
            };
            const timeout = setTimeout(() => finish(false), REPLY_TIMEOUT_MS);
            function handler(event) {
                const data = event.data;
                if (event.source !== window || !data || data.type !== `${message}_RESPONSE` || data.requestId !== requestId) return;
                finish(data.ok === true);
            }
            window.addEventListener('message', handler);
            window.postMessage({ type: `${message}_SNAPSHOT`, requestId, snapshot }, location.origin);
        });
    }

    async function flushSource({ prefix, message }) {
        const all = await chrome.storage.local.get(null);
        for (const [key, entry] of Object.entries(all)) {
            if (!key.startsWith(prefix) || !entry || entry.sent) continue;
            if (!(await sendToApp(message, entry.snapshot))) return;
            // Yuborilayotganda yangisi yozilgan bo'lsa, u navbatda qoladi
            const current = (await chrome.storage.local.get(key))[key];
            if (current && current.snapshot.capturedAt === entry.snapshot.capturedAt) {
                await chrome.storage.local.set({ [key]: { ...current, sent: true } });
            }
        }
    }

    async function flush() {
        if (!chrome.runtime || !chrome.runtime.id) return;
        // Bir nechta Prodeklarant tabi ochiq bo'lsa faqat bittasi yuboradi
        await navigator.locks.request('prodeklarant-karantin-sync', { ifAvailable: true }, async (lock) => {
            if (!lock) return;
            // Biri qabul qilinmasa ham (masalan, sahifa eski nusxada) ikkinchisi yuboriladi
            for (const source of SOURCES) await flushSource(source);
        });
    }

    const run = () => flush().catch((err) => console.warn("[Prodeklarant] Eslab qolingan ma'lumot yuborilmadi:", err && err.message));

    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        const fresh = Object.entries(changes).some(([key, { newValue }]) => SOURCES.some(({ prefix }) => key.startsWith(prefix)) && newValue && !newValue.sent);
        if (fresh) run();
    });
    // Ilova yuklanib, xodim kirgan zahoti xabar beradi
    window.addEventListener('message', (event) => {
        if (event.source === window && event.data && event.data.type === 'PRODEKLARANT_KARANTIN_READY') run();
    });
    const timer = setInterval(() => {
        if (!chrome.runtime || !chrome.runtime.id) clearInterval(timer);
        else run();
    }, RETRY_MS);
    run();
})();
