import { useState } from 'react';
import { Icon } from '@iconify/react';
import DateInput from '../../DateInput';
import ContractFieldHint from '../../contracts/ContractFieldHint';
import { CARD, MUTED, SECONDARY, choice } from '../../common/ui';
import { emailError, splitEmails } from '../contractForm';
import { FieldFrame, TextField } from './ContractFields';
import { useContractForm } from './contractContext';

const CURRENCIES = ['USD', 'UZS', 'RUB', 'EUR'];

export default function StepBasics({ autoFocus }: { autoFocus: boolean }) {
  const { form, patch } = useContractForm();
  // Eski shartnomada boshqa valyuta bo'lishi mumkin: u ham ko'rinib turadi
  const currencies = CURRENCIES.includes(form.contractCurrency) ? CURRENCIES : [...CURRENCIES, form.contractCurrency];
  return (
    <div className={`${CARD} flex flex-col gap-5`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="contractNumber" label="Shartnoma raqami" hint="contractNumber" required autoFocus={autoFocus} />
        <FieldFrame name="contractDate" label="Shartnoma sanasi" hint="contractDate" required>
          {({ id, className, 'aria-describedby': errorId }) => <DateInput id={id} errorId={errorId} required className={className} value={form.contractDate} onChange={(contractDate) => patch({ contractDate })} />}
        </FieldFrame>
      </div>
      <div>
        <div className="mb-1 flex items-center gap-1.5 text-sm font-medium"><span>Shartnoma valyutasi</span><ContractFieldHint field="contractCurrency" /></div>
        <div role="group" aria-label="Shartnoma valyutasi" className="flex flex-wrap gap-2">
          {currencies.map((code) => (
            <button key={code} type="button" aria-pressed={form.contractCurrency === code} onClick={() => patch({ contractCurrency: code })} className={choice(form.contractCurrency === code)}>{code}</button>
          ))}
        </div>
      </div>
      <Emails />
    </div>
  );
}

function Emails() {
  const { form, patch, emailDraft, setEmailDraft } = useContractForm();
  const [left, setLeft] = useState(false);
  const emails = splitEmails(form.emails);

  const add = () => {
    setLeft(true);
    if (!emailDraft.trim() || emailError(emailDraft)) return;
    patch({ emails: [...new Set([...emails, ...splitEmails(emailDraft)])].join(', ') });
    setEmailDraft('');
  };

  return (
    <div>
      {emails.length > 0 && (
        <ul aria-label="Qo'shilgan emaillar" className="m-0 mb-2.5 flex list-none flex-wrap gap-2 p-0">
          {emails.map((email) => (
            <li key={email} className="inline-flex min-h-9 max-w-full items-center gap-0.5 rounded-full bg-[#EAF2FA] pl-3.5 text-sm font-medium dark:bg-[#1D3A57]">
              <span className="min-w-0 [overflow-wrap:anywhere]">{email}</span>
              <button type="button" onClick={() => patch({ emails: emails.filter((other) => other !== email).join(', ') })} aria-label={`${email}: o'chirish`} title="O'chirish" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[#D3E3F3] dark:hover:bg-[#2A4F75]">
                <Icon icon="solar:close-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <FieldFrame name="emails" label="Email manzil qo'shish" hint="emails" error={left ? emailError(emailDraft) : null}>
        {(props) => (
          <div className="flex gap-2.5">
            <input
              {...props}
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              placeholder="info@company.uz"
              value={emailDraft}
              onFocus={() => setLeft(false)}
              onBlur={add}
              onChange={(e) => setEmailDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
            />
            <button type="button" onClick={add} className={`${SECONDARY} shrink-0`}>Qo'shish</button>
          </div>
        )}
      </FieldFrame>
      <p className={`mb-0 mt-1.5 text-[13px] ${MUTED}`}>Hujjatlar shu manzillarga yuboriladi. Bir nechtasini vergul bilan yozsa bo'ladi.</p>
    </div>
  );
}
