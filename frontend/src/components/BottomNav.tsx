import { Icon } from '@iconify/react';

interface Tab { path: string; label: string; icon: string }

const STAFF_TABS: Tab[] = [
  { path: '/dashboard', label: 'Panel', icon: 'solar:widget-2-bold-duotone' },
  { path: '/invoices', label: 'Invoyslar', icon: 'solar:document-text-bold-duotone' },
  { path: '/leads', label: 'Lidlar', icon: 'solar:target-bold-duotone' },
  { path: '/notifications', label: 'Xabarlar', icon: 'solar:bell-bold-duotone' },
];
// Sotuvchida panel, invoys va bildirishnomalar yo'q
const SELLER_TABS: Tab[] = [
  { path: '/crm', label: 'CRM', icon: 'solar:chart-bold-duotone' },
  { path: '/leads', label: 'Lidlar', icon: 'solar:target-bold-duotone' },
  { path: '/training', label: "O'qitish", icon: 'solar:square-academic-cap-2-bold-duotone' },
];

interface Props {
  role: string | undefined;
  unread: number;
  menuOpen: boolean;
  isActive: (path: string) => boolean;
  onNavigate: (path: string) => void;
  onMenu: () => void;
}

const ITEM = 'relative h-14 min-w-0 flex flex-col items-center justify-center gap-1 text-xs';
const ON = 'font-bold text-[#004E98] dark:text-[#A9CEF5]';
const OFF = 'font-medium text-[#5B6472] dark:text-gray-400';

/** Telefon uchun pastki menyu. Balandligi 69px — ServiceAgreementEditor'dagi saqlash paneli shunga tayanadi. */
export default function BottomNav({ role, unread, menuOpen, isActive, onNavigate, onMenu }: Props) {
  const tabs = role === 'SELLER' ? SELLER_TABS : STAFF_TABS;
  // Menyudan ochilgan sahifalarda (Mijozlar, Sozlamalar...) "Menyu" belgilanadi
  const inMenu = menuOpen || !tabs.some((tab) => isActive(tab.path));
  return (
    <nav aria-label="Asosiy menyu" className="shrink-0 h-[69px] px-2 pt-1.5 grid grid-flow-col auto-cols-fr border-t border-[#E3E6EB] dark:border-gray-700 bg-white dark:bg-gray-900">
      {tabs.map((tab) => {
        const active = !menuOpen && isActive(tab.path);
        const badge = tab.path === '/notifications' && unread > 0 ? unread : 0;
        return (
          <button key={tab.path} type="button" aria-current={active ? 'page' : undefined} aria-label={badge ? `${tab.label}: ${badge} ta o'qilmagan` : undefined} onClick={() => onNavigate(tab.path)} className={`${ITEM} ${active ? ON : OFF}`}>
            <span className="relative">
              <Icon icon={tab.icon} className="w-6 h-6" />
              {badge > 0 && <span className="absolute -top-1.5 left-3.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B42318] text-[#FFFFFF] text-[11px] font-bold flex items-center justify-center">{badge > 99 ? '99+' : badge}</span>}
            </span>
            {tab.label}
          </button>
        );
      })}
      <button type="button" aria-expanded={menuOpen} onClick={onMenu} className={`${ITEM} ${inMenu ? ON : OFF}`}>
        <Icon icon="solar:hamburger-menu-bold-duotone" className="w-6 h-6" />
        Menyu
      </button>
    </nav>
  );
}
