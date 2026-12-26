import fs from 'fs';
import path from 'path';
import PizZip from 'pizzip';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../prisma', () => ({ prisma: {} }));

import { BACKUP_DIR, BackupService } from '../services/backup.service';

let created: string | undefined;

afterEach(() => {
  vi.restoreAllMocks();
  if (created) fs.rmSync(created, { force: true });
  created = undefined;
});

describe('BackupService.createBackupArchive', () => {
  it('ZIP ichidagi database.json to\'liq o\'qiladi va fayl yozib bo\'lingach Telegramga ketadi', async () => {
    const rows = Array.from({ length: 20_000 }, (_, id) => ({ id, nom: `Мижоз №${id} o‘zbekcha`, telegramId: BigInt('9007199254740993') }));
    vi.spyOn(BackupService, 'exportAllData').mockResolvedValue({ Branch: rows });
    // Lokal papkadagi haqiqiy zaxiralar o'chirilmasin
    vi.spyOn(BackupService, 'cleanOldBackups').mockImplementation(() => undefined);
    let sizeWhenSent = 0;
    const send = vi.spyOn(BackupService, 'sendToTelegram').mockImplementation(async (filepath) => {
      sizeWhenSent = fs.statSync(filepath).size;
    });

    created = await BackupService.createBackupArchive();

    expect(path.dirname(created)).toBe(BACKUP_DIR);
    const file = fs.readFileSync(created);
    const zip = new PizZip(file);
    expect(Object.keys(zip.files)).toEqual(['database.json']);
    const data = JSON.parse(zip.file('database.json')!.asText()) as { Branch: { id: number; nom: string; telegramId: string }[] };
    expect(data.Branch).toHaveLength(rows.length);
    expect(data.Branch[19_999]).toEqual({ id: 19_999, nom: 'Мижоз №19999 o‘zbekcha', telegramId: '9007199254740993' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(sizeWhenSent).toBe(file.length);
  });
});
