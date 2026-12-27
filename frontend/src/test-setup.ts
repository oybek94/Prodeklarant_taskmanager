import { vi } from 'vitest';

// Haqiqiy <Icon> chizmani api.iconify.design dan so'raydi. Javob test tugagach kelsa,
// "window is not defined" bilan butun yig'in qizaradi. Testlar tarmoqqa chiqmasin.
vi.mock('@iconify/react', () => ({ Icon: () => null }));
