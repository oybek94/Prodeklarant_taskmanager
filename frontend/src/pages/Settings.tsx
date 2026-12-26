import { useState } from 'react';
import { Icon } from '@iconify/react';
import { GeneralTab } from '../components/settings/GeneralTab';
import { FinancialTab } from '../components/settings/FinancialTab';
import { StructureTab } from '../components/settings/StructureTab';
import { SpecsTab } from '../components/settings/SpecsTab';
import { ProcessesTab } from '../components/settings/ProcessesTab';
import { SystemTab } from '../components/settings/SystemTab';
import { AuditTab } from '../components/settings/AuditTab';
import { useAuth } from '../contexts/AuthContext';

type TabType = 'general' | 'financial' | 'structure' | 'specs' | 'processes' | 'system' | 'audit';

const Settings = () => {
  const [activeTab, setActiveTab] = useState<TabType>('general');
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const tabs = [
    { id: 'general', label: 'Umumiy', icon: 'solar:settings-bold-duotone' },
    { id: 'financial', label: 'Moliya', icon: 'solar:dollar-bold-duotone' },
    { id: 'structure', label: 'Tuzilma', icon: 'solar:buildings-3-bold-duotone' },
    { id: 'specs', label: 'Spetsifikatsiyalar', icon: 'solar:document-text-bold-duotone' },
    { id: 'processes', label: 'Jarayonlar', icon: 'solar:record-circle-bold-duotone' },
    { id: 'system', label: 'Tizim', icon: 'solar:monitor-bold-duotone' },
    ...(isAdmin ? [{ id: 'audit', label: 'Jurnal', icon: 'solar:shield-check-bold-duotone' }] : []),
  ];

  return (
    <div className="flex-1 bg-[#F8FAFC] dark:bg-slate-900 min-h-screen">
      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-200 dark:shadow-none">
              <Icon icon="solar:tuning-bold-duotone" className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">Sozlamalar</h1>
              <p className="text-sm text-gray-500 dark:text-slate-400 font-medium">Tizim va moliyaviy parametrlarni boshqarish</p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800/50 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700/50 p-2 flex overflow-x-auto hide-scrollbar">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium text-sm transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800/50 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <Icon icon={tab.icon} className={`w-4 h-4 ${activeTab === tab.id ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400 dark:text-slate-500'}`} />
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-4">
            {activeTab === 'general' && <GeneralTab />}
            {activeTab === 'financial' && <FinancialTab />}
            {activeTab === 'structure' && <StructureTab />}
            {activeTab === 'specs' && <SpecsTab />}
            {activeTab === 'processes' && <ProcessesTab />}
            {activeTab === 'system' && <SystemTab />}
            {activeTab === 'audit' && isAdmin && <AuditTab />}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
