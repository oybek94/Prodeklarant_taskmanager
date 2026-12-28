// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import LeadDetail from './LeadDetail';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, name: 'Oybek', role: 'ADMIN' } }) }));

const lead = {
  id: 5, companyName: 'Iqbol', inn: null, productType: null, phone: '901234567', contactPerson: null, estimatedExportVolume: '5', region: 'Namangan viloyati', district: null,
  exportedCountries: null, partners: null, stage: 'COLD', lostReason: null, nextCallAt: null, hasDiscount: false, createdAt: '2026-12-01T05:00:00Z', updatedAt: '2026-12-01T05:00:00Z', assignedTo: null, activities: [],
};
let root: Root;
let host: HTMLDivElement;
beforeEach(async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => ({ data: url === '/workers' ? [] : lead }));
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(h(MemoryRouter, { initialEntries: ['/leads/5'] }, h(Routes, null, h(Route, { path: '/leads/:id', element: h(LeadDetail) })))));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });

it('chegirma saqlanmasa, xabar lid o‘chirilishi haqida emas', async () => {
  const error = vi.spyOn(toast, 'error');
  vi.mocked(apiClient.put).mockRejectedValue(new Error('Network Error'));
  const yes = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Ha')!;
  expect(yes.getAttribute('aria-pressed')).toBe('false');
  await act(async () => yes.click());
  expect(error).toHaveBeenCalledWith("Chegirma belgisi saqlanmadi. Qayta urinib ko'ring.");
});

it('viloyat ro‘yxatdan tanlanadi, import qilingan boshqacha yozuv yo‘qolmaydi', async () => {
  await act(async () => document.querySelector<HTMLButtonElement>('button[title="Tahrirlash"]')!.click());
  const region = document.querySelector<HTMLSelectElement>('select[aria-label="Viloyat"]')!;
  expect(region.value).toBe('Namangan viloyati');
  expect([...region.options].map((o) => o.value)).toContain("Farg'ona");
});
