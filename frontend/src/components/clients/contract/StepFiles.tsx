import { DOCUMENT_ACCEPT } from '../../../utils/uploadRules';
import { CARD, MUTED } from '../../common/ui';
import { FilesField, ImageField } from './ContractFields';

export default function StepFiles() {
  return (
    <div className="flex flex-col gap-4">
      <section className={CARD}>
        <h4 className="m-0 mb-3 text-[15px] font-bold">Shartnoma fayllari</h4>
        <FilesField accept={DOCUMENT_ACCEPT} />
      </section>
      <section className={`${CARD} grid items-center gap-4 sm:grid-cols-[240px_1fr]`}>
        <ImageField name="companyLogoUrl" label="Logotip" hint="companyLogoUrl" />
        <p className={`m-0 text-sm ${MUTED}`}>Shartnoma sarlavhasida va bosma hujjatlarda chiqadi. Shaffof fonli PNG yaxshiroq ko'rinadi.</p>
      </section>
    </div>
  );
}
