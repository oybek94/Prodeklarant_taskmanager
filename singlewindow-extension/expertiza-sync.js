// app.expertiza.uz — korxona shartnomalarining balansini ("Shartnoma balansi") eslab qoladi.
// ---------------------------------------------------------------------------
// Sayt balansni ariza oynasida, tanlangan shartnoma uchun ko'rsatadi; bu yerda saytning o'sha o'qish
// so'rovlari bilan korxonaning hamma amaldagi shartnomalari o'qiladi. Token faqat shu so'rovlarda
// ishlatiladi: saqlanmaydi va hech qayerga uzatilmaydi. Yangilash tartibi: snapshot-sync.js.
(() => {
    const API = 'https://api.expertiza.uz/api/v1';
    const MAX_PAGES = 5;
    const MAX_CONTRACTS = 100;

    function readSession() {
        const token = localStorage.getItem('token');
        return token ? { token, key: token } : null;
    }

    async function getJson(path, token, params) {
        const res = await fetch(`${API}${path}?${new URLSearchParams({ ...params, _f: 'json', _l: 'uz' })}`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        });
        if (!res.ok) throw Object.assign(new Error(`api.expertiza.uz javobi: ${res.status}`), { status: res.status });
        return res.json();
    }

    async function readContracts(companyId, token) {
        const found = [];
        for (let page = 1; page <= MAX_PAGES; page++) {
            const body = await getJson('/contracts', token, { 'filter[company_id]': companyId, 'filter[status]': 'success', page });
            if (!Array.isArray(body && body.data)) throw new Error("shartnomalar ro'yxati kutilgan ko'rinishda emas");
            found.push(...body.data);
            if (!(body.last_page > page)) break;
        }
        return found
            .filter((c) => c && c.company_id === companyId && c.status === 'success' && Number.isInteger(c.id) && c.uuid && String(c.contract_number || '').trim())
            .slice(0, MAX_CONTRACTS);
    }

    // Filial nomlari hamma korxonaga bir xil — sahifa ochiq turganda bir marta o'qiladi
    let branchNames = null;
    async function readBranchNames(token) {
        if (!branchNames) {
            const body = await getJson('/directions/1/branches', token);
            if (!Array.isArray(body && body.data)) throw new Error("filiallar ro'yxati kutilgan ko'rinishda emas");
            branchNames = new Map(body.data.map((branch) => [branch.id, String(branch.name_uz || '')]));
        }
        return branchNames;
    }

    // Sayt balansni buxgalteriya tizimidan so'raydi va ba'zan bera olmaydi — o'shanda null.
    // Tarmoq uzilsa yoki kirish tugagan bo'lsa xato yuqoriga chiqadi: eski holat saqlanib qoladi.
    async function readBalance(uuid, token) {
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                const body = await getJson(`/contracts/${encodeURIComponent(uuid)}/balance`, token);
                const raw = body && body.data ? body.data.balance : null;
                const balance = raw === null || raw === undefined || raw === '' ? NaN : Number(raw);
                // Bazadagi ustun 10 xonagacha butun son sig'diradi
                return Math.abs(balance) < 1e10 ? balance.toFixed(2) : null;
            } catch (err) {
                if (!err.status || err.status === 401) throw err;
            }
        }
        return null;
    }

    async function readSnapshot({ token }) {
        const company = (await getJson('/companies/me', token)).data;
        const tin = String((company && company.tin) || '').replace(/\D/g, '');
        // Korxona hali biriktirilmagan foydalanuvchi
        if (!/^(\d{9}|\d{14})$/.test(tin)) return null;

        const [rows, branches] = await Promise.all([readContracts(company.id, token), readBranchNames(token)]);
        const contracts = [];
        // Birma-bir: sayt har balans uchun tashqi tizimga murojaat qiladi
        for (const row of rows) {
            const endDate = String(row.end_date || '').slice(0, 10);
            contracts.push({
                siteId: row.id,
                number: String(row.contract_number).trim(),
                branch: branches.get(row.branch_id) || String((row.organization && row.organization.name_uz) || ''),
                endDate: /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : null,
                balance: await readBalance(row.uuid, token),
            });
        }
        return { tin, companyName: String(company.name || '').trim() || tin, capturedAt: new Date().toISOString(), contracts };
    }

    startSnapshotSync({
        label: 'Ekspertiza',
        prefix: 'expertizaSnapshot:',
        refreshMs: 10 * 60 * 1000,
        minGapMs: 60 * 1000,
        readSession,
        readSnapshot,
    });
})();
