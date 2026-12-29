import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { FIELD } from '../components/common/ui';
import AuditSection from '../components/settings/AuditSection';
import BackupSection from '../components/settings/BackupSection';
import BranchesSection from '../components/settings/BranchesSection';
import CompanySection from '../components/settings/CompanySection';
import ListsSection from '../components/settings/ListsSection';
import PayRatesSection from '../components/settings/PayRatesSection';
import RemindersSection from '../components/settings/RemindersSection';
import { sectionsFor, type SectionSlug } from '../components/settings/sections';
import TariffsSection from '../components/settings/TariffsSection';
import { useAuth } from '../contexts/AuthContext';

const CONTENT: Record<SectionSlug, (isAdmin: boolean) => ReactNode> = {
  kompaniya: () => <CompanySection />,
  tariflar: (isAdmin) => <TariffsSection isAdmin={isAdmin} />,
  'ish-haqi': (isAdmin) => <PayRatesSection isAdmin={isAdmin} />,
  filiallar: (isAdmin) => <BranchesSection isAdmin={isAdmin} />,
  royxatlar: (isAdmin) => <ListsSection isAdmin={isAdmin} />,
  eslatmalar: () => <RemindersSection />,
  zaxira: () => <BackupSection />,
  jurnal: () => <AuditSection />,
};

/** Har bo'lim o'z manzilida: sahifa yangilansa yoki havola yuborilsa, o'sha bo'lim ochiladi */
export default function Settings() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAdmin = user?.role === 'ADMIN';
  const sections = sectionsFor(isAdmin);
  const current = sections.find(({ slug }) => pathname.replace(/\/+$/, '') === `/settings/${slug}`);
  if (!current) return <Navigate to={`/settings/${sections[0].slug}`} replace />;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 text-[#151A22] dark:text-gray-100">
      <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Sozlamalar</h1>
      <div className="grid gap-4 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-6">
        <select aria-label="Sozlamalar bo'limi" value={current.slug} onChange={(e) => navigate(`/settings/${e.target.value}`)} className={`${FIELD} font-semibold lg:hidden`}>
          {sections.map(({ slug, label }) => <option key={slug} value={slug}>{label}</option>)}
        </select>
        <nav aria-label="Sozlamalar bo'limlari" className="self-start max-lg:hidden lg:sticky lg:top-6">
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {sections.map(({ slug, label, icon }) => (
              <li key={slug}>
                <NavLink
                  to={`/settings/${slug}`}
                  className={({ isActive }) => `flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold no-underline transition-colors ${isActive ? 'bg-[#EAF2FA] text-[#004E98] dark:bg-[#1D3A57] dark:text-[#A9CEF5]' : 'text-[#3D4654] hover:bg-[#F4F6F9] dark:text-gray-300 dark:hover:bg-gray-800'}`}
                >
                  <Icon icon={icon} className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {/* Bo'lim almashsa hammasi yangidan ochiladi */}
        <div key={current.slug} className="flex min-w-0 flex-col gap-4">{CONTENT[current.slug](isAdmin)}</div>
      </div>
    </div>
  );
}
