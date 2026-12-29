import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import type { Branch, RegionCode } from '../../types/settings';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { Choices, Field } from '../common/formFields';
import { DANGER, ICON_BUTTON, INPUT, MUTED, PRIMARY } from '../common/ui';
import { FormWindow } from '../common/FormWindow';
import { RecordsCard, type RecordsConfig } from './RecordsCard';
import { ResourceCard } from '../common/ResourceCard';
import { useForm } from '../common/useForm';
import { useResource, type Resource } from '../common/useResource';

const regionName = ({ name, internalCode, externalCode }: Omit<RegionCode, 'id'>) => `${name} (${internalCode}, ${externalCode})`;

export default function BranchesSection({ isAdmin }: { isAdmin: boolean }) {
  const branches = useResource<Branch[]>('/branches');
  const regions = useResource<RegionCode[]>('/region-codes');
  const regionConfig = useMemo<RecordsConfig<RegionCode>>(() => ({
    url: '/region-codes',
    title: 'Hudud kodlari',
    hint: 'Ichki va tashqi FSS fayllari shu kodlar bilan tayyorlanadi',
    icon: 'solar:map-point-bold-duotone',
    noun: 'Hudud kodi',
    fields: [
      { key: 'name', label: 'Hudud nomi', required: 'Hudud nomini yozing' },
      { key: 'internalCode', label: 'Ichki kod', required: 'Ichki kodni yozing', half: true },
      { key: 'externalCode', label: 'Tashqi kod', required: 'Tashqi kodni yozing', half: true },
    ],
    toForm: ({ name, internalCode, externalCode }) => ({ name, internalCode, externalCode }),
    toPayload: (form) => form,
    meta: ({ internalCode, externalCode }) => `Ichki kod ${internalCode} · Tashqi kod ${externalCode}`,
    deleteMessage: ({ id }) => {
      const linked = (branches.data ?? []).filter((branch) => branch.defaultRegionCodeId === id).map(({ name }) => name);
      if (branches.status === 'error') return "Shu tumanga bog'langan filial bo'lsa, u tumansiz qoladi: invoysda tumanni har safar qo'lda tanlash kerak bo'ladi.";
      return linked.length > 0
        ? `${linked.join(', ')} filiali tumansiz qoladi: invoysda tumanni har safar qo'lda tanlash kerak bo'ladi.`
        : "Hech bir filial unga bog'lanmagan. Uni qayta tiklab bo'lmaydi.";
    },
  }), [branches.data, branches.status]);

  return (
    <>
      {isAdmin && <BranchesCard branches={branches} regions={regions} />}
      <RecordsCard config={regionConfig} resource={regions} isAdmin={isAdmin} onChanged={branches.reload} />
    </>
  );
}

function BranchesCard({ branches, regions }: { branches: Resource<Branch[]>; regions: Resource<RegionCode[]> }) {
  const [editing, setEditing] = useState<Branch | 'new' | null>(null);

  const remove = async (branch: Branch) => {
    if (!(await confirmAction({
      title: `"${branch.name}" filiali o'chirilsinmi?`,
      message: "Vazifasi, invoysi yoki xodimi bor filial o'chmaydi: uni tahrirlab, to'xtatib qo'yish mumkin.",
      confirmLabel: "O'chirish",
    }))) return;
    try {
      await apiClient.delete(`/branches/${branch.id}`);
      toast.success("Filial o'chirildi");
    } catch (error) {
      toast.error(apiErrorMessage(error, "Filial o'chirilmadi"));
    }
    branches.reload();
  };

  return (
    <ResourceCard title="Filiallar" hint="Filialning tumani belgilansa, invoysda uni qo'lda tanlash shart emas" resource={branches} action={<button type="button" onClick={() => setEditing('new')} aria-label="Filial qo'shish" className={PRIMARY}>Qo'shish</button>}>
      {(list) => (
        <>
          {list.length === 0 && <p className={`m-0 text-sm ${MUTED}`}>Hali filial yo'q.</p>}
          <ul className="m-0 list-none p-0">
            {list.map((branch) => (
              <li key={branch.id} className="flex items-center gap-1 border-b border-[#E3E6EB] py-1.5 last:border-b-0 dark:border-gray-700">
                <div className="min-w-0 flex-1">
                  <p className="m-0 break-words text-sm font-medium">{branch.name}{!branch.isActive && <span className={`ml-1.5 font-normal ${MUTED}`}>(to'xtatilgan)</span>}</p>
                  <p className={`m-0 break-words text-[13px] ${MUTED}`}>{branch.defaultRegionCode ? `Tuman: ${branch.defaultRegionCode.name}` : 'Tuman tanlanmagan'} · {branch.regionText ? `Hujjatlarda: ${branch.regionText}` : 'Viloyat matni yozilmagan'}</p>
                </div>
                <button type="button" title="Tahrirlash" aria-label={`Tahrirlash: ${branch.name}`} onClick={() => setEditing(branch)} className={`${ICON_BUTTON} ${MUTED}`}>
                  <Icon icon="solar:pen-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                </button>
                <button type="button" title="O'chirish" aria-label={`O'chirish: ${branch.name}`} onClick={() => void remove(branch)} className={`${ICON_BUTTON} ${DANGER}`}>
                  <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {editing && <BranchWindow branch={editing === 'new' ? null : editing} regions={regions.data} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); branches.reload(); }} />}
        </>
      )}
    </ResourceCard>
  );
}

function BranchWindow({ branch, regions, onClose, onSaved }: { branch: Branch | null; regions?: RegionCode[]; onClose: () => void; onSaved: () => void }) {
  const state = useForm(
    { name: branch?.name ?? '', regionId: String(branch?.defaultRegionCodeId ?? ''), regionText: branch?.regionText ?? '', status: (branch?.isActive ?? true) ? 'active' : 'stopped' },
    ({ name }) => (name.trim() ? {} : { name: 'Filial nomini yozing' }),
  );
  const { form, set, errors } = state;
  const save = () => {
    const region = { defaultRegionCodeId: Number(form.regionId) || null, regionText: form.regionText };
    return branch
      ? apiClient.patch(`/branches/${branch.id}`, { ...region, isActive: form.status === 'active' })
      : apiClient.post('/branches', { ...region, name: form.name });
  };
  // Kodlar kelmagan bo'lsa ham filialning o'z tumani tanlanib turadi: saqlaganda yo'qolmasin
  const own = branch?.defaultRegionCode;
  const options = regions ?? (own ? [own] : []);
  return (
    <FormWindow
      title={branch ? branch.name : "Filial qo'shish"}
      subtitle={branch ? 'Filial' : undefined}
      icon="solar:buildings-3-bold-duotone"
      state={state}
      submitLabel={branch ? 'Saqlash' : "Qo'shish"}
      save={save}
      saved={branch ? 'Filial saqlandi' : "Filial qo'shildi"}
      failed={branch ? 'Filial saqlanmadi' : "Filial qo'shilmadi"}
      onClose={onClose}
      onSaved={onSaved}
    >
      {!branch && (
        <Field label="Filial nomi" required error={errors.name}>
          {(ids) => <input {...ids} autoFocus required autoComplete="off" value={form.name} onChange={(e) => set({ name: e.target.value })} className={INPUT} />}
        </Field>
      )}
      <Field label="Tuman" hint={regions ? "Bir nechta tuman bilan ishlasa, bo'sh qoldiring: tuman invoysda tanlanadi" : "Hudud kodlari yuklanmagan, shuning uchun tumanni hozir almashtirib bo'lmaydi"}>
        {(ids) => (
          <select {...ids} disabled={!regions} value={form.regionId} onChange={(e) => set({ regionId: e.target.value })} className={INPUT}>
            <option value="">Tanlanmagan</option>
            {options.map((region) => <option key={region.id} value={region.id}>{regionName(region)}</option>)}
          </select>
        )}
      </Field>
      <Field label="Viloyat matni" hint="TIR, SMR va CMR hujjatlariga shunday tushadi. Masalan: Ферганская область">
        {(ids) => <input {...ids} autoComplete="off" value={form.regionText} onChange={(e) => set({ regionText: e.target.value })} className={INPUT} />}
      </Field>
      {branch && (
        <Choices
          label="Holati"
          value={form.status}
          onChange={(status) => set({ status })}
          options={[
            { value: 'active', label: 'Ishlayapti' },
            { value: 'stopped', label: "To'xtatilgan", hint: "Yangi invoys va vazifada tanlab bo'lmaydi, oldingilari qoladi" },
          ]}
        />
      )}
    </FormWindow>
  );
}
