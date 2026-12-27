import { useState, useEffect } from 'react';
import apiClient from '../../lib/api';
import { Icon } from '@iconify/react';
import { IconAdd, IconEdit, IconSave, IconCancel } from './icons';
import type { CompanySettings, YearlyGoalConfig } from '../../types/settings';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { ModalOverlay } from '../common/ModalOverlay';

export const GeneralTab = () => {
  const [companySettings, setCompanySettings] = useState<CompanySettings | null>(null);
  const [loadingCompanySettings, setLoadingCompanySettings] = useState(true);
  const [showCompanySettingsForm, setShowCompanySettingsForm] = useState(false);
  const [companySettingsForm, setCompanySettingsForm] = useState({
    name: '', legalAddress: '', actualAddress: '', inn: '', director: '', phone: '', email: '',
    bankName: '', bankAddress: '', bankAccount: '', mfo: '', swiftCode: '', correspondentBank: '',
    correspondentBankAddress: '', correspondentBankSwift: '',
  });

  const [yearlyGoalConfig, setYearlyGoalConfig] = useState<YearlyGoalConfig | null>(null);
  const [loadingYearlyGoalConfig, setLoadingYearlyGoalConfig] = useState(true);
  const [showYearlyGoalForm, setShowYearlyGoalForm] = useState(false);
  const [yearlyGoalForm, setYearlyGoalForm] = useState({
    year: new Date().getFullYear().toString(),
    targetTasks: '',
  });

  useEffect(() => {
    loadCompanySettings();
    loadYearlyGoalConfig();
  }, []);

  const loadCompanySettings = async () => {
    try {
      setLoadingCompanySettings(true);
      const response = await apiClient.get('/company-settings');
      if (response.data) {
        setCompanySettings(response.data);
        setCompanySettingsForm({
          name: response.data.name || '', legalAddress: response.data.legalAddress || '',
          actualAddress: response.data.actualAddress || '', inn: response.data.inn || '',
          director: response.data.director || '',
          phone: response.data.phone || '', email: response.data.email || '',
          bankName: response.data.bankName || '', bankAddress: response.data.bankAddress || '',
          bankAccount: response.data.bankAccount || '', mfo: response.data.mfo || '',
          swiftCode: response.data.swiftCode || '',
          correspondentBank: response.data.correspondentBank || '', correspondentBankAddress: response.data.correspondentBankAddress || '',
          correspondentBankSwift: response.data.correspondentBankSwift || '',
        });
      }
    } catch (error) {
      console.error('Error loading company settings:', error);
    } finally {
      setLoadingCompanySettings(false);
    }
  };

  const loadYearlyGoalConfig = async () => {
    try {
      setLoadingYearlyGoalConfig(true);
      const response = await apiClient.get('/yearly-goal-config');
      if (response.data) {
        setYearlyGoalConfig(response.data);
        setYearlyGoalForm({
          year: response.data.year?.toString() ?? new Date().getFullYear().toString(),
          targetTasks: response.data.targetTasks?.toString() ?? '',
        });
      }
    } catch (error) {
      console.error('Error loading yearly goal config:', error);
    } finally {
      setLoadingYearlyGoalConfig(false);
    }
  };

  const handleCompanySettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/company-settings', companySettingsForm);
      setShowCompanySettingsForm(false);
      await loadCompanySettings();
      toast.success('Kompaniya sozlamalari muvaffaqiyatli saqlandi');
    } catch (error: any) {
      toast.error(apiErrorMessage(error, "Kompaniya sozlamalari saqlanmadi"));
    }
  };

  const handleYearlyGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/yearly-goal-config', {
        year: Number(yearlyGoalForm.year),
        targetTasks: Number(yearlyGoalForm.targetTasks),
      });
      setShowYearlyGoalForm(false);
      await loadYearlyGoalConfig();
      toast.success('Yillik maqsad muvaffaqiyatli saqlandi');
    } catch (error: any) {
      toast.error(apiErrorMessage(error, "Yillik maqsad saqlanmadi"));
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex items-center gap-3 border-b border-gray-200 dark:border-slate-700 pb-3">
        <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center">
          <Icon icon="solar:settings-bold-duotone" className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        </div>
        <h2 className="text-xl font-bold text-gray-800 dark:text-slate-200">Umumiy Ma'lumotlar</h2>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 p-6 hover:shadow-md transition-shadow">
          <div className="flex justify-between items-center mb-5">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center">
                <Icon icon="solar:buildings-3-bold-duotone" className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <h2 className="text-base font-bold text-gray-800 dark:text-slate-200">Kompaniya ma'lumotlari</h2>
            </div>
            <button
              onClick={() => setShowCompanySettingsForm(true)}
              className="inline-flex items-center justify-center p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
              title="Tahrirlash"
            >
              <Icon icon="solar:pen-2-bold-duotone" className="w-5 h-5" />
            </button>
          </div>
          <div className="space-y-4">
            <div>
              <div className="text-xs text-gray-400 dark:text-slate-500 uppercase font-semibold">Nomi</div>
              <div className="text-sm text-gray-800 dark:text-slate-200 font-medium">{companySettingsForm.name || "Kiritilmagan"}</div>
            </div>
            <div>
              <div className="text-xs text-gray-400 dark:text-slate-500 uppercase font-semibold">Yuridik manzil</div>
              <div className="text-sm text-gray-800 dark:text-slate-200">{companySettingsForm.legalAddress || "Kiritilmagan"}</div>
            </div>
            <div className="flex gap-6">
              <div className="flex-1">
                <div className="text-xs text-gray-400 dark:text-slate-500 uppercase font-semibold">Telefon</div>
                <div className="text-sm text-gray-800 dark:text-slate-200">{companySettingsForm.phone || "Kiritilmagan"}</div>
              </div>
              <div className="flex-1">
                <div className="text-xs text-gray-400 dark:text-slate-500 uppercase font-semibold">Email</div>
                <div className="text-sm text-gray-800 dark:text-slate-200">{companySettingsForm.email || "Kiritilmagan"}</div>
              </div>
            </div>
            <div className="flex gap-6">
              <div className="flex-1">
                <div className="text-xs text-gray-400 dark:text-slate-500 uppercase font-semibold">INN</div>
                <div className="text-sm text-gray-800 dark:text-slate-200">{companySettingsForm.inn || "Kiritilmagan"}</div>
              </div>
              <div className="flex-1">
                <div className="text-xs text-gray-400 dark:text-slate-500 uppercase font-semibold">MFO</div>
                <div className="text-sm text-gray-800 dark:text-slate-200">{companySettingsForm.mfo || "Kiritilmagan"}</div>
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-400 dark:text-slate-500 uppercase font-semibold">Direktor</div>
              <div className="text-sm text-gray-800 dark:text-slate-200">{companySettingsForm.director || "Kiritilmagan"}</div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 p-6 hover:shadow-md transition-shadow">
            <div className="flex justify-between items-center mb-5">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center">
                  <Icon icon="solar:target-bold-duotone" className="w-4 h-4 text-green-600" />
                </div>
                <h2 className="text-base font-bold text-gray-800 dark:text-slate-200">Yillik maqsad</h2>
              </div>
              <button
                onClick={() => setShowYearlyGoalForm(true)}
                className="inline-flex items-center justify-center p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                aria-label={yearlyGoalConfig ? "O'zgartirish" : "Qo'shish"}
                title={yearlyGoalConfig ? "O'zgartirish" : "Qo'shish"}
              >
                {yearlyGoalConfig ? <IconEdit /> : <IconAdd />}
              </button>
            </div>
            {loadingYearlyGoalConfig ? (
              <div className="text-center py-4 text-gray-500 dark:text-slate-400">Yuklanmoqda...</div>
            ) : yearlyGoalConfig ? (
              <div className="space-y-2 text-sm">
                <div><span className="font-semibold">Yil:</span> {yearlyGoalConfig.year}</div>
                <div><span className="font-semibold">Maqsad:</span> {yearlyGoalConfig.targetTasks.toLocaleString('en-US')} task</div>
              </div>
            ) : (
              <div className="text-center py-4 text-gray-400 dark:text-slate-500">
                Yillik maqsad kiritilmagan.
              </div>
            )}
          </div>
        </div>
      </div>

      {showYearlyGoalForm && (
        <ModalOverlay onClose={() => setShowYearlyGoalForm(false)} label="Yillik maqsad" guardInput>
          <div className="bg-white dark:bg-slate-800 rounded-lg shadow-2xl p-6 max-w-md w-full mx-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-slate-200">Yillik maqsad</h3>
              <button aria-label="Bekor qilish"
                onClick={() => setShowYearlyGoalForm(false)}
                className="inline-flex items-center justify-center p-2 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:text-slate-300"
              >
                <IconCancel />
              </button>
            </div>
            <form onSubmit={handleYearlyGoalSubmit}>
              <div className="space-y-4">
                <div>
                  <label htmlFor="general-tab-1" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Yil</label>
                  <input id="general-tab-1"
                    type="number"
                    min="2000"
                    value={yearlyGoalForm.year}
                    onChange={(e) => setYearlyGoalForm({ ...yearlyGoalForm, year: e.target.value })}
                    required
                    className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="general-tab-2" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Maqsad (vazifa soni)</label>
                  <input id="general-tab-2"
                    type="number"
                    min="0"
                    value={yearlyGoalForm.targetTasks}
                    onChange={(e) => setYearlyGoalForm({ ...yearlyGoalForm, targetTasks: e.target.value })}
                    required
                    className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none"
                  />
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button aria-label="Saqlash" type="submit" className="flex-1 inline-flex items-center justify-center p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors">
                  <IconSave />
                </button>
                <button aria-label="Bekor qilish" type="button" onClick={() => setShowYearlyGoalForm(false)} className="flex-1 inline-flex items-center justify-center p-2 bg-gray-300 text-gray-700 dark:text-slate-300 rounded-lg hover:bg-gray-400 transition-colors">
                  <IconCancel />
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {showCompanySettingsForm && (
        <ModalOverlay
          onClose={() => setShowCompanySettingsForm(false)}
          label="Kompaniya ma'lumotlari"
          guardInput
          className="overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-800 rounded-lg shadow-2xl p-6 max-w-2xl w-full mx-4 my-8">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-slate-200">Kompaniya ma'lumotlari</h3>
              <button aria-label="Bekor qilish" onClick={() => setShowCompanySettingsForm(false)} className="inline-flex items-center justify-center p-2 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:text-slate-300">
                <IconCancel />
              </button>
            </div>
            <form onSubmit={handleCompanySettingsSubmit}>
              <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
                <div>
                  <label htmlFor="general-tab-3" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Kompaniya nomi <span className="text-red-500">*</span></label>
                  <input id="general-tab-3" type="text" value={companySettingsForm.name} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, name: e.target.value })} required className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                </div>
                <div>
                  <label htmlFor="general-tab-4" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Yuridik manzil <span className="text-red-500">*</span></label>
                  <textarea id="general-tab-4" value={companySettingsForm.legalAddress} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, legalAddress: e.target.value })} required rows={2} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                </div>
                <div>
                  <label htmlFor="general-tab-5" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Haqiqiy manzil <span className="text-red-500">*</span></label>
                  <textarea id="general-tab-5" value={companySettingsForm.actualAddress} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, actualAddress: e.target.value })} required rows={2} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="general-tab-6" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">INN</label>
                    <input id="general-tab-6" type="text" value={companySettingsForm.inn} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, inn: e.target.value })} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                  </div>
                  <div>
                    <label htmlFor="general-tab-7" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Telefon</label>
                    <input id="general-tab-7" type="text" value={companySettingsForm.phone} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, phone: e.target.value })} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                  </div>
                </div>
                <div>
                  <label htmlFor="general-tab-8" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Direktor F.I.Sh.</label>
                  <input id="general-tab-8" type="text" value={companySettingsForm.director} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, director: e.target.value })} placeholder="Турсунбоев Ойбек Улуғбек ўғли" className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                  <p className="mt-1 text-xs text-gray-400 dark:text-slate-500">Shartnomada to'liq (preambula) va qisqargan (rekvizitlar) ko'rinishda ishlatiladi</p>
                </div>
                <div>
                  <label htmlFor="general-tab-9" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Email</label>
                  <input id="general-tab-9" type="email" value={companySettingsForm.email} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, email: e.target.value })} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                </div>
                <div className="border-t pt-4">
                  <h4 className="font-semibold text-gray-700 dark:text-slate-300 mb-3">Bank ma'lumotlari</h4>
                  <div>
                    <label htmlFor="general-tab-10" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Bank nomi</label>
                    <input id="general-tab-10" type="text" value={companySettingsForm.bankName} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, bankName: e.target.value })} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                  </div>
                  <div className="mt-3">
                    <label htmlFor="general-tab-11" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Bank manzili</label>
                    <textarea id="general-tab-11" value={companySettingsForm.bankAddress} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, bankAddress: e.target.value })} rows={2} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="general-tab-12" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Hisob raqami</label>
                      <input id="general-tab-12" type="text" value={companySettingsForm.bankAccount} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, bankAccount: e.target.value })} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                    </div>
                    <div>
                      <label htmlFor="general-tab-13" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">MFO</label>
                      <input id="general-tab-13" type="text" value={companySettingsForm.mfo} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, mfo: e.target.value })} placeholder="00973" className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <label htmlFor="general-tab-14" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">SWIFT kodi</label>
                    <input id="general-tab-14" type="text" value={companySettingsForm.swiftCode} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, swiftCode: e.target.value })} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                  </div>
                </div>
                <div className="border-t pt-4">
                  <h4 className="font-semibold text-gray-700 dark:text-slate-300 mb-3">Bank-korrespondent ma'lumotlari</h4>
                  <div>
                    <label htmlFor="general-tab-15" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Bank-korrespondent</label>
                    <input id="general-tab-15" type="text" value={companySettingsForm.correspondentBank} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, correspondentBank: e.target.value })} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                  </div>
                  <div className="mt-3">
                    <label htmlFor="general-tab-16" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Bank-korrespondent manzili</label>
                    <textarea id="general-tab-16" value={companySettingsForm.correspondentBankAddress} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, correspondentBankAddress: e.target.value })} rows={2} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                  </div>
                  <div className="mt-3">
                    <label htmlFor="general-tab-17" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Bank-korrespondent SWIFT</label>
                    <input id="general-tab-17" type="text" value={companySettingsForm.correspondentBankSwift} onChange={(e) => setCompanySettingsForm({ ...companySettingsForm, correspondentBankSwift: e.target.value })} className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none" />
                  </div>
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button aria-label="Saqlash" type="submit" className="flex-1 inline-flex items-center justify-center p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium">
                  <IconSave />
                </button>
                <button aria-label="Bekor qilish" type="button" onClick={() => setShowCompanySettingsForm(false)} className="flex-1 inline-flex items-center justify-center p-2 bg-gray-200 text-gray-700 dark:text-slate-300 rounded-lg hover:bg-gray-300 transition-colors font-medium">
                  <IconCancel />
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
};
