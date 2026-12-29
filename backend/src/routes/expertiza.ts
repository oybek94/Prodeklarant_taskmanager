import { Router, type Response } from 'express';
import { setAuditDetail } from '../middleware/audit';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { expertizaSnapshotSchema } from '../services/expertiza';
import { saveExpertizaSnapshot } from '../services/expertiza.service';
import { KARANTIN_ROLES } from './karantin';

const router = Router();

// POST /api/expertiza/snapshot - kengaytma app.expertiza.uz dan o'qigan shartnomalar balansi
// (so'rovni ochiq Prodeklarant sahifasi yuboradi: frontend components/KarantinSyncBridge.tsx)
router.post('/snapshot', requireAuth(...KARANTIN_ROLES), async (req: AuthRequest, res: Response) => {
  const body = expertizaSnapshotSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues[0]?.message || "Ma'lumot noto'g'ri" });
  try {
    const saved = await saveExpertizaSnapshot(body.data, req.user!.id);
    setAuditDetail(res, { tin: body.data.tin, contracts: body.data.contracts.length, saved });
    res.json({ saved });
  } catch (error: unknown) {
    console.error('[Ekspertiza] saqlash xatosi:', error instanceof Error ? error.message : 'xato');
    res.status(500).json({ error: 'Serverda xatolik yuz berdi' });
  }
});

export default router;
