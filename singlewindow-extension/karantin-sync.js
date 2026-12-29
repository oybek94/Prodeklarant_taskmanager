// cabinet.karantin.uz — korxona, ofertalar qoldig'i va oxirgi 3 kundagi ichki sertifikatlarni eslab qoladi.
// ---------------------------------------------------------------------------
// Sayt ma'lumotni o'zining efito.uz API sidan oladi; bu yerda ham AYNAN sahifa qiladigan ikkita
// o'qish so'rovi yuboriladi. Token faqat shu so'rovlarda ishlatiladi: saqlanmaydi va hech qayerga
// uzatilmaydi. Yangilash tartibi va eslab qolish: snapshot-sync.js.
(() => {
    const API = 'https://efito.uz';
    const CERTIFICATE_LIMIT = 10;
    // Eskisi shu mashinaning oldingi qatnoviniki bo'ladi (server ham shu muddatni tekshiradi)
    const CERTIFICATE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
    const MAX_PAGES = 3;

    // Saytga kirilganda "user_data" ga token, INN va korxona nomi birga yoziladi
    function readSession() {
        try {
            const user = JSON.parse(localStorage.getItem('user_data') || 'null');
            const tin = String((user && user.pin_or_tin) || '').replace(/\D/g, '');
            if (!user || !user.token || !/^(\d{9}|\d{14})$/.test(tin)) return null;
            return { token: user.token, key: tin, tin, companyName: String(user.name || '').trim() || tin };
        } catch {
            return null;
        }
    }

    async function getJson(url, token) {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
        if (!res.ok) throw new Error(`efito.uz javobi: ${res.status}`);
        return res.json();
    }

    function toOffer(raw) {
        const balance = Number(raw && raw.balance);
        if (!raw || !raw.number || !Number.isInteger(raw.service_type) || !Number.isFinite(balance)) return null;
        return {
            number: String(raw.number),
            serviceType: raw.service_type,
            region: String((raw.region_name && raw.region_name.uz) || ''),
            balance: balance.toFixed(2),
        };
    }

    // Raqam faqat tasdiqlangan arizada bo'ladi (rad etilgani va ko'rib chiqilayotganida yo'q);
    // oxirgi bosqich vaqti — tasdiqlangan payt. Sayt vaqtni Toshkent bo'yicha, mintaqasiz beradi.
    function toCertificate(raw) {
        const number = String((raw && raw.local_fss_number) || '').trim();
        const transportNumber = String((raw && raw.transport_number) || '').trim();
        if (!number || !transportNumber) return null;
        const steps = Array.isArray(raw.status_steps) ? raw.status_steps : [];
        const approvedAt = String((steps.length && steps[steps.length - 1].added_at) || raw.added_at || '').slice(0, 19);
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(approvedAt)) return null;
        return { number, transportNumber, issuedAt: `${approvedAt}+05:00` };
    }

    // Sayt vaqti Toshkent bo'yicha, mintaqasiz
    const isRecent = (siteTime) => Date.now() - Date.parse(`${String(siteTime || '').slice(0, 19)}+05:00`) <= CERTIFICATE_MAX_AGE_MS;

    async function readCertificates(token) {
        const found = [];
        let url = `${API}/applicant/local-fss/list/`;
        for (let page = 0; page < MAX_PAGES && url && found.length < CERTIFICATE_LIMIT; page++) {
            const body = await getJson(url, token);
            if (!Array.isArray(body && body.results)) throw new Error("ichki FSS ro'yxati kutilgan ko'rinishda emas");
            found.push(...body.results.map(toCertificate).filter((certificate) => certificate && isRecent(certificate.issuedAt)));
            // Ro'yxat yangidan eskiga: oxirgi ariza eski bo'lsa, keyingi sahifadagilar ham eski
            const oldest = body.results[body.results.length - 1];
            if (!oldest || !isRecent(oldest.added_at)) break;
            // Token begona manzilga ketib qolmasin
            url = typeof body.next === 'string' && body.next.startsWith(`${API}/`) ? body.next : null;
        }
        return found.slice(0, CERTIFICATE_LIMIT);
    }

    async function readSnapshot(session) {
        const [offers, certificates] = await Promise.all([
            getJson(`${API}/applicant/invoice/list/`, session.token),
            readCertificates(session.token),
        ]);
        if (!Array.isArray(offers)) throw new Error("ofertalar ro'yxati kutilgan ko'rinishda emas");
        return {
            tin: session.tin,
            companyName: session.companyName,
            capturedAt: new Date().toISOString(),
            offers: offers.map(toOffer).filter(Boolean),
            certificates,
        };
    }

    startSnapshotSync({
        label: 'Karantin',
        prefix: 'karantinSnapshot:',
        refreshMs: 5 * 60 * 1000,
        // Singlewindow'ga o'tayotganda yangi tasdiqlangan sertifikat ham ulgursin
        minGapMs: 30 * 1000,
        readSession,
        readSnapshot,
    });
})();
