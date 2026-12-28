import { formatAmount } from '../utils/currencyFormatting';

interface CurrencyDisplayProps {
  amount: number;
  originalCurrency?: string | null;
  className?: string;
}

/** Summa doim o'z valyutasida; bir valyutadan boshqasiga o'tkazilmaydi */
const CurrencyDisplay = ({ amount, originalCurrency, className = '' }: CurrencyDisplayProps) => (
  <span className={className}>{formatAmount(amount, originalCurrency || 'UZS')}</span>
);

export default CurrencyDisplay;
