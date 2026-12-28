import { Router, Request, Response } from 'express';
import type { LeadStage, Prisma } from '@prisma/client';
import { notify, getAdminUserIds } from '../services/notificationService';
import { prisma } from '../prisma';
import { AuthRequest } from '../middleware/auth';
import multer from 'multer';
import { compareDueCalls, isLeadDue } from '../utils/lead-due';
import { compareLeads, isMemorySort, leadListWhere, matchesVolume } from '../utils/lead-list';
import { leadProgressSchema, loadLead, stageChangeNote } from '../utils/lead-detail';
import { listPagination } from '../utils/list-pagination';
import { FORM_FIELD_LIMITS } from '../middleware/body-limits';
import { canDeleteAnyLead, canDeleteLead, LEAD_DELETE_FORBIDDEN } from './leads.guards';
import { z } from 'zod';
import { LeadImportFormatError, parseLeadImportFile } from '../services/lead-import-parser';
import { socketEmitter } from '../services/socketEmitter';

const router = Router();
// Fayl xotiraga o'qiladi — hajm chegarasiz qolsa bitta katta fayl serverni to'ldirib qo'yadi
const bulkDeleteSchema = z.object({ ids: z.array(z.number().int().positive()).min(1).max(5000) });

const upload = multer({ storage: multer.memoryStorage(), limits: { ...FORM_FIELD_LIMITS, fileSize: 10 * 1024 * 1024, files: 1 } });

// GET /api/leads — Ro'yxat (filter: stage, assignedToId, search, reminder)
router.get('/', async (req: AuthRequest, res: Response) => {
    try {
        const now = new Date();
        const where = leadListWhere(req.query, now);
        const { exportVolume, sortField } = req.query;

        const { page, limit, skip } = listPagination(req.query, 25);

        const processLeads = async (leadsList: any[]) => {
            const wonLeads = leadsList.filter((l: any) => l.stage === 'CLOSED_WON');
            if (wonLeads.length > 0) {
                const searchNames = wonLeads.filter((l: any) => !l.clientId).map((l: any) => l.companyName);
                const searchPhones = [...new Set(wonLeads.filter((l: any) => !l.clientId && l.phone).map((l: any) => l.phone))];
                const clientIds = wonLeads.map((l: any) => l.clientId).filter(Boolean);
                
                const matchedClients = await prisma.client.findMany({
                    where: {
                        OR: [
                            ...(clientIds.length > 0 ? [{ id: { in: clientIds } }] : []),
                            ...(searchNames.length > 0 ? [{ name: { in: searchNames } }] : []),
                            ...(searchPhones.length > 0 ? [{ phone: { in: searchPhones as string[] } }] : [])
                        ]
                    },
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                        _count: { select: { invoices: true } }
                    }
                });

                for (const lead of wonLeads) {
                    if (lead.clientId) {
                        const client = matchedClients.find(c => c.id === lead.clientId);
                        lead.invoicesCount = client?._count?.invoices || 0;
                    } else {
                        const client = matchedClients.find(c => 
                            c.name === lead.companyName || 
                            (lead.phone && c.phone === lead.phone)
                        );
                        lead.invoicesCount = client?._count?.invoices || 0;
                    }
                }
            }
            return leadsList;
        };

        const sortOrder = req.query.sortOrder === 'asc' ? 'asc' : 'desc';
        const orderBy: Prisma.LeadOrderByWithRelationInput = sortField === 'nextCallAt'
            ? { nextCallAt: { sort: sortOrder, nulls: 'last' } }
            : { updatedAt: 'desc' };
        // Ustun tanlanmagan "Bugun qo'ng'iroq" ro'yxati — qo'ng'iroq navbati tartibida
        const byCallPlan = req.query.reminder === 'due' && !sortField;

        if (exportVolume || byCallPlan || isMemorySort(sortField)) {
            // Xotirada saralash uchun faqat kerakli ustunlar o'qiladi
            const bareLeads = (await prisma.lead.findMany({
                where,
                select: { id: true, estimatedExportVolume: true, companyName: true, region: true, exportedCountries: true, partners: true, stage: true, nextCallAt: true },
                orderBy,
            })).filter(matchesVolume(exportVolume));

            if (byCallPlan) bareLeads.sort(compareDueCalls(now));
            else if (isMemorySort(sortField)) bareLeads.sort(compareLeads(sortField, sortOrder));

            const total = bareLeads.length;
            const paginatedIds = bareLeads.slice(skip, skip + limit).map(l => l.id);

            // Now fetch the full objects only for the paginated slice
            const fetchedLeads = await prisma.lead.findMany({
                where: { id: { in: paginatedIds } },
                include: {
                    assignedTo: { select: { id: true, name: true } },
                    activities: {
                        take: 1,
                        orderBy: { createdAt: 'desc' },
                        select: { note: true, createdAt: true, type: true }
                    },
                    _count: { select: { activities: true } },
                }
            });

            // Re-order exactly to the paginated IDs
            const finalSortedLeads = paginatedIds.map(id => fetchedLeads.find(l => l.id === id)!);
            const processedFinal = await processLeads(finalSortedLeads);

            return res.json({
                data: processedFinal,
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            });
        }

        // Standard DB-level pagination
        const [leads, total] = await Promise.all([
            prisma.lead.findMany({
                where,
                include: {
                    assignedTo: { select: { id: true, name: true } },
                    activities: {
                        take: 1,
                        orderBy: { createdAt: 'desc' },
                        select: { note: true, createdAt: true, type: true }
                    },
                    _count: { select: { activities: true } },
                },
                orderBy,
                skip,
                take: limit,
            }),
            prisma.lead.count({ where })
        ]);
        
        const processedLeads = await processLeads(leads);

        res.json({
            data: processedLeads,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/leads/counts — tablardagi sonlar (ro'yxat bilan bir xil filtrlar, bosqichdan tashqari)
router.get('/counts', async (req: AuthRequest, res: Response) => {
    try {
        const now = new Date();
        const rows = (await prisma.lead.findMany({
            where: leadListWhere({ ...req.query, stage: undefined, reminder: undefined }, now),
            select: { stage: true, nextCallAt: true, estimatedExportVolume: true },
        })).filter(matchesVolume(req.query.exportVolume));
        const byStage: Partial<Record<LeadStage, number>> = {};
        for (const { stage } of rows) byStage[stage] = (byStage[stage] ?? 0) + 1;
        res.json({ total: rows.length, due: rows.filter((lead) => isLeadDue(lead, now)).length, byStage });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/leads/stats — Admin statistika
router.get('/stats', async (req: AuthRequest, res: Response) => {
    try {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);

        const [
            totalLeads,
            byStageCold,
            byStageInProgress,
            byStageMeeting,
            byStageFollowUp,
            byStageWon,
            byStageLost,
            byStageWrongNumber,
            byStageUnreachable,
            todayActivities,
            todayMeetings,
            todayMeetingsList,
            todayCallsList,
        ] = await Promise.all([
            prisma.lead.count(),
            prisma.lead.count({ where: { stage: 'COLD' } }),
            prisma.lead.count({ where: { stage: 'IN_PROGRESS' } }),
            prisma.lead.count({ where: { stage: 'MEETING' } }),
            prisma.lead.count({ where: { stage: 'FOLLOW_UP' } }),
            prisma.lead.count({ where: { stage: 'CLOSED_WON' } }),
            prisma.lead.count({ where: { stage: 'CLOSED_LOST' } }),
            prisma.lead.count({ where: { stage: 'WRONG_NUMBER' } }),
            prisma.lead.count({ where: { stage: 'UNREACHABLE' } }),
            prisma.leadActivity.count({
                where: { createdAt: { gte: todayStart, lte: todayEnd } },
            }),
            prisma.lead.count({
                where: { 
                    nextCallAt: { gte: todayStart, lte: todayEnd },
                    stage: 'MEETING'
                },
            }),
            prisma.lead.findMany({
                where: { 
                    nextCallAt: { not: null },
                    stage: 'MEETING'
                },
                select: { id: true, companyName: true, contactPerson: true, phone: true, nextCallAt: true },
                orderBy: { nextCallAt: 'asc' },
                take: 20
            }),
            prisma.lead.findMany({
                where: { 
                    nextCallAt: { not: null },
                    stage: { in: ['COLD', 'IN_PROGRESS', 'FOLLOW_UP'] }
                },
                select: { id: true, companyName: true, contactPerson: true, phone: true, nextCallAt: true },
                orderBy: { nextCallAt: 'asc' },
                take: 20
            }),
        ]);

        // Sotuvchi samaradorligi
        const sellerStats = await prisma.lead.groupBy({
            by: ['assignedToId'],
            _count: { id: true },
            where: { assignedToId: { not: null } },
        });

        const sellerIds = sellerStats.map((s) => s.assignedToId!);
        const sellers = await prisma.user.findMany({
            where: { id: { in: sellerIds } },
            select: { id: true, name: true },
        });

        const wonStats = await prisma.lead.groupBy({
            by: ['assignedToId'],
            _count: { id: true },
            where: { assignedToId: { not: null }, stage: 'CLOSED_WON' },
        });

        const sellerPerformance = sellers.map((s) => ({
            id: s.id,
            name: s.name,
            total: sellerStats.find((x) => x.assignedToId === s.id)?._count.id ?? 0,
            won: wonStats.find((x) => x.assignedToId === s.id)?._count.id ?? 0,
        }));

        // So'nggi 7 kun faoliyat
        const last7Days: { date: string; count: number }[] = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const start = new Date(d); start.setHours(0, 0, 0, 0);
            const end = new Date(d); end.setHours(23, 59, 59, 999);
            const count = await prisma.leadActivity.count({
                where: { createdAt: { gte: start, lte: end } },
            });
            last7Days.push({ date: d.toLocaleDateString('uz-UZ', { weekday: 'short', day: 'numeric' }), count });
        }

        res.json({
            totalLeads,
            byStage: {
                COLD: byStageCold,
                IN_PROGRESS: byStageInProgress,
                MEETING: byStageMeeting,
                FOLLOW_UP: byStageFollowUp,
                CLOSED_WON: byStageWon,
                CLOSED_LOST: byStageLost,
                WRONG_NUMBER: byStageWrongNumber,
                UNREACHABLE: byStageUnreachable,
            },
            todayActivities,
            todayMeetings,
            todayMeetingsList,
            todayCallsList,
            sellerPerformance,
            last7Days,
        });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/leads/:id — Bitta lid
router.get('/:id', async (req: AuthRequest, res: Response) => {
    try {
        const lead = await loadLead(Number(req.params.id));
        if (!lead) return res.status(404).json({ error: 'Lid topilmadi' });
        res.json(lead);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/leads — Yangi lid
router.post('/', async (req: AuthRequest, res: Response) => {
    try {
        const { companyName, inn, productType, phone, contactPerson, assignedToId, estimatedExportVolume, region, district, exportedCountries, partners } = req.body;
        if (!companyName) return res.status(400).json({ error: 'companyName majburiy' });

        const lead = await prisma.lead.create({
            data: {
                companyName,
                inn: inn || null,
                productType: productType || null,
                phone: phone || null,
                contactPerson: contactPerson || null,
                assignedToId: assignedToId ? Number(assignedToId) : null,
                estimatedExportVolume: (estimatedExportVolume && !isNaN(Number(estimatedExportVolume)))
                    ? String(Math.round(Number(estimatedExportVolume)))
                    : (estimatedExportVolume || null),
                region: region || null,
                district: district || null,
                exportedCountries: exportedCountries || null,
                partners: partners || null,
            },
            include: { assignedTo: { select: { id: true, name: true } } },
        });

        // Faoliyat yozing
        if (req.user) {
            await prisma.leadActivity.create({
                data: {
                    leadId: lead.id,
                    userId: req.user.id,
                    type: 'created',
                    note: 'Lid yaratildi',
                },
            });
        }

        res.status(201).json(lead);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/leads/:id — Yangilash
router.put('/:id', async (req: AuthRequest, res: Response) => {
    try {
        const id = Number(req.params.id);
        const {
            companyName, inn, productType, phone, contactPerson,
            assignedToId, estimatedExportVolume,
            region, district, exportedCountries, partners, clientId, hasDiscount
        } = req.body;
        const progress = leadProgressSchema.safeParse(req.body);
        if (!progress.success) return res.status(400).json({ error: "Yozuv, bosqich yoki qo'ng'iroq vaqti noto'g'ri to'ldirilgan" });
        const { activity, stage, lostReason, nextCallAt } = progress.data;

        const existing = await prisma.lead.findUnique({ where: { id } });
        if (!existing) return res.status(404).json({ error: 'Lid topilmadi' });

        const data: any = {};
        if (companyName !== undefined) data.companyName = companyName;
        if (clientId !== undefined) data.clientId = clientId;
        if (inn !== undefined) data.inn = inn;
        if (productType !== undefined) data.productType = productType;
        if (phone !== undefined) data.phone = phone;
        if (contactPerson !== undefined) data.contactPerson = contactPerson;
        if (stage !== undefined) data.stage = stage;
        if (assignedToId !== undefined) data.assignedToId = assignedToId ? Number(assignedToId) : null;
        if (lostReason !== undefined) data.lostReason = lostReason;
        if (nextCallAt !== undefined) {
            data.nextCallAt = nextCallAt;
            data.reminderSent = false;
        }
        if (hasDiscount !== undefined) data.hasDiscount = hasDiscount;

        if (estimatedExportVolume !== undefined) {
            if (estimatedExportVolume && !isNaN(Number(estimatedExportVolume))) {
                data.estimatedExportVolume = String(Math.round(Number(estimatedExportVolume)));
            } else {
                data.estimatedExportVolume = estimatedExportVolume;
            }
        }

        if (region !== undefined) data.region = region;
        if (district !== undefined) data.district = district;
        if (exportedCountries !== undefined) data.exportedCountries = exportedCountries;
        if (partners !== undefined) data.partners = partners;

        // Bosqich, yozuv va keyingi vaqt birga saqlanadi: yarmi yozilib qolmaydi
        const userId = req.user?.id;
        const savedAt = Date.now();
        const { lead, currentActivity } = await prisma.$transaction(async (tx) => {
            const lead = await tx.lead.update({
                where: { id },
                data,
                include: { assignedTo: { select: { id: true, name: true } } },
            });
            const currentActivity = userId && stage && stage !== existing.stage
                ? await tx.leadActivity.create({
                    data: { leadId: id, userId, type: 'stage_change', note: stageChangeNote(existing.stage, stage, lostReason), createdAt: new Date(savedAt) },
                })
                : null;
            // Ro'yxatda oxirgi yozuv ko'rinadi: xodim yozgani bosqich yozuvidan keyin turadi
            if (userId && activity) {
                await tx.leadActivity.create({ data: { leadId: id, userId, ...activity, createdAt: new Date(savedAt + 1) } });
            }
            return { lead, currentActivity };
        });

        if (currentActivity && req.user) {
            if (stage === 'CLOSED_WON') {
                // Sotuvchini aniqlash (aloqa o'rnatgan yoki uchrashuv belgilagan xodim)
                let actualSellerName = lead.assignedTo?.name || req.user.name;
                
                const realSellerActivity = await prisma.leadActivity.findFirst({
                    where: {
                        leadId: id,
                        id: { not: currentActivity.id },
                        type: { not: 'import' }
                    },
                    orderBy: { createdAt: 'desc' },
                    include: { user: true }
                });

                if (realSellerActivity?.user?.name) {
                    actualSellerName = realSellerActivity.user.name;
                }

                const adminIds = await getAdminUserIds();
                const notifyUserIds = new Set<number>(adminIds);
                if (lead.assignedToId) notifyUserIds.add(lead.assignedToId);
                if (realSellerActivity?.userId) notifyUserIds.add(realSellerActivity.userId);
                notifyUserIds.add(req.user.id);

                const notificationPayload = {
                    leadId: lead.id,
                    companyName: lead.companyName,
                    sellerName: actualSellerName,
                    amount: lead.estimatedExportVolume,
                    isLeadWonCelebration: true
                };

                const notifyPromises = Array.from(notifyUserIds).map(async (userId) => {
                    socketEmitter.toUser(userId, 'LEAD_WON', notificationPayload);
                    
                    await prisma.notification.create({
                        data: {
                            userId: userId,
                            type: 'SYSTEM',
                            title: 'Muvaffaqiyatli Kelishuv',
                            message: `${lead.companyName} bilan shartnoma tuzildi!`,
                            metadata: notificationPayload
                        }
                    });
                });
                
                await Promise.all(notifyPromises);

                // Tabrik yopilgach "o'qilgan" bo'ladi, admin qiladigan ish esa alohida xabarda qoladi
                if (!lead.clientId) {
                    await notify({
                        userIds: adminIds,
                        type: 'SYSTEM',
                        title: 'Mijoz kartasini oching',
                        message: `${lead.companyName} mijoz bo'ldi (sotuvchi: ${actualSellerName}). Kartasi hali ochilmagan.`,
                        actionUrl: `/leads/${lead.id}`,
                        excludeUserId: req.user.id,
                    });
                }
            }
        }

        // Uchrashuv belgilanayotganda adminga bildirishnoma yuborish
        const justBecameMeeting = stage === 'MEETING' && existing.stage !== 'MEETING';
        const timeUpdatedWhileMeeting = nextCallAt !== undefined && lead.stage === 'MEETING' && 
                                  existing.nextCallAt?.toISOString() !== lead.nextCallAt?.toISOString();

        if ((justBecameMeeting || timeUpdatedWhileMeeting) && lead.nextCallAt) {
            const timeStr = new Date(lead.nextCallAt).toLocaleString('uz-UZ', {timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(',', '');
                
            const isUpdate = !justBecameMeeting && timeUpdatedWhileMeeting;
            const title = isUpdate && existing.nextCallAt ? "Uchrashuv vaqti yangilandi" : "Yangi uchrashuv belgilandi";
            const message = isUpdate && existing.nextCallAt 
                ? `${lead.companyName} bilan uchrashuv vaqti o'zgardi. Yangi vaqt: ${timeStr}. Muloqot uchun: ${lead.contactPerson || '-'}`
                : `${lead.companyName} bilan uchrashuv belgilandi. Vaqti: ${timeStr}. Muloqot uchun: ${lead.contactPerson || '-'}`;

            const adminIds = await getAdminUserIds();
            if (adminIds.length > 0) {
                await notify({
                    userIds: adminIds,
                    type: 'STAGE_UPDATED',
                    title,
                    message,
                    actionUrl: `/leads/${lead.id}`,
                    excludeUserId: req.user?.id
                });
            }
        }

        res.json(await loadLead(id));
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/leads/:id/send-reminder — Telegram bot orqali qo'lda eslatma yuborish
router.post('/:id/send-reminder', async (req: AuthRequest, res: Response) => {
    try {
        const id = Number(req.params.id);
        const { sendLeadCallReminder } = await import('../services/lead-reminder-bot.service');
        const success = await sendLeadCallReminder(id);
        if (!success) {
            return res.status(400).json({ error: "Eslatma yuborilmadi. Telegram bot sozlanganini va lidda keyingi qo'ng'iroq vaqti belgilanganini tekshiring." });
        }
        res.json({ success: true, message: 'Telegram eslatma muvaffaqiyatli yuborildi' });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/leads/bulk-delete
router.post('/bulk-delete', async (req: AuthRequest, res: Response) => {
    try {
        const parsed = bulkDeleteSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'ids massivi majburiy' });
        }
        const ids = [...new Set(parsed.data.ids)];
        if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
        if (!canDeleteAnyLead(req.user.role)) {
            const own = await prisma.lead.count({ where: { id: { in: ids }, assignedToId: req.user.id } });
            if (own !== ids.length) {
                return res.status(403).json({ error: LEAD_DELETE_FORBIDDEN });
            }
        }
        await prisma.lead.deleteMany({
            where: { id: { in: ids } }
        });
        res.json({ success: true });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/leads/:id
router.delete('/:id', async (req: AuthRequest, res: Response) => {
    try {
        const id = Number(req.params.id);
        if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
        if (!canDeleteAnyLead(req.user.role)) {
            const lead = await prisma.lead.findUnique({ where: { id }, select: { assignedToId: true } });
            if (!lead) return res.status(404).json({ error: 'Lid topilmadi' });
            if (!canDeleteLead(req.user, lead)) {
                return res.status(403).json({ error: LEAD_DELETE_FORBIDDEN });
            }
        }
        await prisma.lead.delete({ where: { id } });
        res.json({ success: true });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/leads/:id/activities — Faoliyat tarixi
router.get('/:id/activities', async (req: AuthRequest, res: Response) => {
    try {
        const activities = await prisma.leadActivity.findMany({
            where: { leadId: Number(req.params.id) },
            include: { user: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'desc' },
        });
        res.json(activities);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/leads/:id/activities — Izoh / qo'ng'iroq yozish
router.post('/:id/activities', async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
        const { type, note } = req.body;
        if (!type) return res.status(400).json({ error: 'type majburiy' });

        const activity = await prisma.leadActivity.create({
            data: {
                leadId: Number(req.params.id),
                userId: req.user.id,
                type,
                note: note || null,
            },
            include: { user: { select: { id: true, name: true } } },
        });
        res.status(201).json(activity);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/leads/:id/activities/:activityId — Faoliyatni o'chirish (Admin uchun)
router.delete('/:id/activities/:activityId', async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user || req.user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Faqat adminlar o\'chira oladi' });
        }
        const activityId = Number(req.params.activityId);
        await prisma.leadActivity.delete({ where: { id: activityId } });
        res.json({ success: true });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/leads/import — CSV/Excel yuklash
router.post('/import', upload.single('file'), async (req: AuthRequest, res: Response) => {
    try {
        if (!req.file) return res.status(400).json({ error: 'Fayl yuklanmadi' });

        // Qatorlar massiv ko'rinishida — "Viloyat" kabi takror ustunlar tartib bo'yicha o'qiladi
        const rows = await parseLeadImportFile(req.file.buffer);

        if (rows.length < 2) return res.status(400).json({ error: 'Faylda ma\'lumot yo\'q' });

        // Header mapping based on order:
        // 0: Firma nomi, 1: Viloyat, 2: Viloyat (Tuman), 3: STIR, 4: Telefon, 5: Mas'ul, 6: Taxminiy fura soni, 7: Turkumi, 8: Export qilgan davlatlari, 9: Xamkorlari

        const created: any[] = [];
        let skipped = 0;
        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            const companyName = String(row[0] || '').trim();
            if (!companyName) {
                // Oxiridagi bo'sh qatorlar hisobga olinmaydi, faqat firma nomi yozilmaganlari
                if (row.some((cell) => String(cell ?? '').trim())) skipped++;
                continue;
            }

            const rawVolume = row[6];
            let volume = String(rawVolume || '').trim();
            if (typeof rawVolume === 'number') {
                volume = String(Math.round(rawVolume));
            } else if (volume && !isNaN(Number(volume))) {
                volume = String(Math.round(Number(volume)));
            }

            const lead = await prisma.lead.create({
                data: {
                    companyName,
                    region: String(row[1] || '').trim() || null,
                    district: String(row[2] || '').trim() || null,
                    inn: String(row[3] || '').trim() || null,
                    phone: String(row[4] || '').trim() || null,
                    contactPerson: String(row[5] || '').trim() || null,
                    estimatedExportVolume: volume || null,
                    productType: String(row[7] || '').trim() || null,
                    exportedCountries: String(row[8] || '').trim() || null,
                    partners: String(row[9] || '').trim() || null,
                },
            });
            created.push(lead);
        }

        if (req.user) {
            await prisma.leadActivity.createMany({
                data: created.map((l) => ({
                    leadId: l.id,
                    userId: req.user!.id,
                    type: 'import',
                    note: 'Excel/CSV orqali import qilindi',
                })),
            });
        }

        res.json({ imported: created.length, skipped, leads: created });
    } catch (err: any) {
        if (err instanceof LeadImportFormatError) {
            return res.status(400).json({ error: err.message });
        }
        res.status(500).json({ error: err.message });
    }
});

export default router;
