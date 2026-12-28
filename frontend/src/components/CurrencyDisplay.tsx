import { formatAmount } from '../utils/currencyFormatting';

interface CurrencyDisplayProps {
  amount: number;
  originalCurrency?: string | null;
  amountUzs?: number;
  exchangeRate?: number | null;
  exchangeSource?: 'CBU' | 'MANUAL' | null;
  showBoth?: boolean;
  forceOriginal?: boolean;
  className?: string;
}

const CurrencyDisplay = ({
  amount,
  originalCurrency: originalCurrencyProp,
  amountUzs,
  exchangeRate,
  forceOriginal = false,
  className = '',
}: CurrencyDisplayProps) => {
  const originalCurrency = originalCurrencyProp || 'UZS';
  const isNonStandard = originalCurrency !== 'USD' && originalCurrency !== 'UZS';

  // Kursi ham, so'mdagi qiymati ham berilmagan dollar o'z valyutasida chiqadi: oldin "UZS 220" bo'lib qolardi
  const uzsAmount = originalCurrency === 'UZS' ? amount : amountUzs ?? (exchangeRate ? amount * exchangeRate : null);

  if (forceOriginal || isNonStandard || uzsAmount === null) {
    return (
      <span className={className}>
        {formatAmount(amount, originalCurrency)}
      </span>
    );
  }

  return (
    <span className={className}>
      {formatAmount(uzsAmount, 'UZS')}
    </span>
  );
};

export default CurrencyDisplay;
