import { DOCUMENT_ACCEPT, documentUploadError } from '../utils/uploadRules';
import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Icon } from '@iconify/react';
import apiClient from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { SecureFileButton } from '../components/common/SecureFileButton';
import { SecureImage } from '../components/common/SecureImage';
import EmptyValue from '../components/common/EmptyValue';
import PortalAccessCard from '../components/clients/PortalAccessCard';
import BotLinkCard from '../components/clients/BotLinkCard';
import EcontractCard from '../components/clients/EcontractCard';
import ContractFieldHint from '../components/contracts/ContractFieldHint';
import CurrencyDisplay from '../components/CurrencyDisplay';
import DateInput from '../components/DateInput';
import { useIsMobile } from '../utils/useIsMobile';
import { EXPORT_COUNTRIES } from '../constants/countries';
import { listAgreements } from '../features/serviceAgreement/api';
import { STATUS_LABEL, type ServiceAgreement } from '../features/serviceAgreement/types';
import toast from 'react-hot-toast';
import { confirmAction } from '../lib/confirmAction';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { ModalOverlay } from '../components/common/ModalOverlay';

interface Task {
  id: number;
  title: string;
  status: string;
  createdAt: string;
  branch: { id: number; name: string };
}

interface Transaction {
  id: number;
  amount: number | string;
  currency: string;
  date: string;
  comment?: string;
}

interface Contract {
  id: number;
  contractNumber: string;
  contractDate: string;
  sellerName: string;
  buyerName: string;
  destinationCountry?: string;
  deliveryTerms?: string;
  paymentMethod?: string;
  signatureUrl?: string;
  sealUrl?: string;
  companyLogoUrl?: string;
  files?: Array<{name: string; fileUrl: string; size?: number; mimetype?: string}>;
}

interface Client {
  id: number;
  name: string;
  dealAmount?: number;
  phone?: string;
  tasks: Task[];
  transactions: Transaction[];
  stats: {
    dealAmount: number | string;
    totalDealAmount?: number | string; // Jami shartnoma summasi (PSR hisobga olingan)
    totalIncome: number | string;
    balance: number | string;
    tasksByBranch: Record<string, number>;
    totalTasks: number;
    tasksWithPsr?: number; // PSR bor bo'lgan tasklar soni
    currency?: string;
  };
}

const destinationCountryOptions = EXPORT_COUNTRIES;

const ClientDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const isManagerOnly = user?.role === 'MANAGER';
  const [client, setClient] = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loadingContracts, setLoadingContracts] = useState(true);
  const [duplicatingContractId, setDuplicatingContractId] = useState<number | null>(null);
  const canManageAgreements = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  /** Xizmat shartnomalari (`ServiceAgreement`) — yuqoridagi `Contract` tashqi savdo kontrakti */
  const [agreements, setAgreements] = useState<ServiceAgreement[]>([]);
  const [showContractForm, setShowContractForm] = useState(false);
  const [contractSaveAttempted, setContractSaveAttempted] = useState(false);
  const [contractTab, setContractTab] = useState<'main' | 'parties' | 'additional' | 'files'>('main');
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [contractForm, setContractForm] = useState({
    contractNumber: '',
    contractDate: '',
    // Sotuvchi - alohida maydonlar
    sellerName: '',
    sellerLegalAddress: '',
    sellerDetails: '', // Qolgan rekvizitlar
    // Sotib oluvchi - alohida maydonlar
    buyerName: '',
    buyerAddress: '',
    destinationCountry: '',
    buyerDetails: '', // Qolgan rekvizitlar
    // Yuk jo'natuvchi - alohida maydonlar (ixtiyoriy)
    shipperName: '',
    shipperAddress: '',
    shipperDetails: '', // Qolgan rekvizitlar
    // Yuk qabul qiluvchi - alohida maydonlar (ixtiyoriy)
    consigneeName: '',
    consigneeAddress: '',
    consigneeDetails: '', // Qolgan rekvizitlar
    // Eski maydonlar (backend bilan moslashish uchun saqlanadi)
    sellerInn: '',
    sellerOgrn: '',
    sellerBankName: '',
    sellerBankAddress: '',
    sellerBankAccount: '',
    sellerBankSwift: '',
    sellerCorrespondentBank: '',
    sellerCorrespondentBankAccount: '',
    sellerCorrespondentBankSwift: '',
    buyerInn: '',
    buyerOgrn: '',
    buyerBankName: '',
    buyerBankAddress: '',
    buyerBankAccount: '',
    buyerBankSwift: '',
    buyerCorrespondentBank: '',
    buyerCorrespondentBankAccount: '',
    buyerCorrespondentBankSwift: '',
    shipperInn: '',
    shipperOgrn: '',
    shipperBankName: '',
    shipperBankAddress: '',
    shipperBankAccount: '',
    shipperBankSwift: '',
    consigneeInn: '',
    consigneeOgrn: '',
    consigneeBankName: '',
    consigneeBankAddress: '',
    consigneeBankAccount: '',
    consigneeBankSwift: '',
    deliveryTerms: '',
    paymentMethod: '',
    gln: '', // Глобальный идентификационный номер GS1 (GLN)
    supplierDirector: '', // Руководитель Поставщика
    goodsReleasedBy: '', // Товар отпустил
    signatureUrl: '',
    sealUrl: '',
    companyLogoUrl: '',
    requirements: '', // Shartnoma bo'yicha talablar/eslatmalar
    files: [] as Array<{name: string; fileUrl: string; size?: number; mimetype?: string}>,
  });

  useEffect(() => {
    if (id) {
      loadClient();
      loadContracts();
      loadAgreements();
    }
  }, [id]);

  const loadAgreements = async () => {
    try {
      const res = await listAgreements({ clientId: Number(id), limit: 100 });
      setAgreements(res.items);
    } catch (error) {
      console.error('Error loading service agreements:', error);
      setAgreements([]);
    }
  };

  const loadClient = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get(`/clients/${id}`);
      setClient(response.data);
    } catch (error) {
      console.error('Error loading client:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadContracts = async () => {
    try {
      setLoadingContracts(true);
      const response = await apiClient.get(`/contracts/client/${id}`);
      setContracts(response.data);
    } catch (error) {
      console.error('Error loading contracts:', error);
    } finally {
      setLoadingContracts(false);
    }
  };

  const uploadContractImage = async (file: File, field: 'signatureUrl' | 'sealUrl' | 'companyLogoUrl') => {
    const formData = new FormData();
    formData.append('image', file);
    const response = await apiClient.post('/upload/image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    setContractForm((prev) => ({ ...prev, [field]: response.data.fileUrl }));
  };

  const uploadContractFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;
    const uploadError = documentUploadError(Array.from(selectedFiles));
    if (uploadError) {
      toast.error(uploadError);
      return;
    }

    const formData = new FormData();
    for (let i = 0; i < selectedFiles.length; i++) {
        formData.append('documents', selectedFiles[i]);
    }

    try {
        const response = await apiClient.post('/upload/documents', formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        
        if (response.data.success && response.data.files) {
            setContractForm(prev => ({
                ...prev,
                files: [...(prev.files || []), ...response.data.files]
            }));
        }
    } catch (error) {
        console.error('Error uploading files:', error);
        toast.error('Fayllarni yuklashda xatolik yuz berdi');
    } finally {
        e.target.value = '';
    }
  };

  // Helper function to parse details textarea
  const parseDetails = (detailsText: string) => {
    if (!detailsText || !detailsText.trim()) return {};

    const lines = detailsText.split('\n').map(line => line.trim()).filter(line => line);
    const result: any = {};
    let currentSection = '';

    lines.forEach((line) => {
      const lowerLine = line.toLowerCase();
      const originalLine = line;

      // INN/ИНН - format: "INN: 123456" yoki "ИНН: 123456" yoki "INN 123456"
      if (lowerLine.includes('inn') || lowerLine.includes('инн')) {
        const match = originalLine.match(/(?:inn|инн)[:\s]*([^\n]+)/i);
        if (match) {
          result.inn = match[1].trim();
        }
      } else if (/^\d{9,12}$/.test(originalLine.trim()) && !result.inn && !result.ogrn) {
        // Agar faqat raqamlar bo'lsa va INN/OGRN bo'lmagan bo'lsa
        result.inn = originalLine.trim();
      }

      // OGRN/ОГРН - format: "OGRN: 123456" yoki "ОГРН: 123456"
      if (lowerLine.includes('ogrn') || lowerLine.includes('огрн')) {
        const match = originalLine.match(/(?:ogrn|огрн)[:\s]*([^\n]+)/i);
        if (match) {
          result.ogrn = match[1].trim();
        }
      } else if (/^\d{13,15}$/.test(originalLine.trim()) && !result.ogrn && !result.inn) {
        // Agar 13-15 raqam bo'lsa va OGRN bo'lmagan bo'lsa
        result.ogrn = originalLine.trim();
      }

      // Bank nomi - format: "Bank: Nomi" yoki "Банк: Nomi" yoki "Банковские реквизиты:" dan keyin
      if (lowerLine.includes('банковские') || lowerLine.includes('реквизиты')) {
        currentSection = 'bank';
      } else if ((lowerLine.includes('bank') || lowerLine.includes('банк')) &&
        !lowerLine.includes('manzil') && !lowerLine.includes('address') &&
        !lowerLine.includes('адрес') && !lowerLine.includes('расчетный') &&
        !lowerLine.includes('валютный') && !lowerLine.includes('счет') &&
        !lowerLine.includes('korrespondent') && !lowerLine.includes('kor.') &&
        !lowerLine.includes('корреспондент')) {
        const match = originalLine.match(/(?:bank|банк)[:\s]+(.+)/i);
        if (match && !result.bankName) {
          const bankName = match[1].trim();
          // Agar "Bank manzili" yoki "Bank address" bo'lmasa
          if (!bankName.toLowerCase().includes('manzil') &&
            !bankName.toLowerCase().includes('address') &&
            !bankName.toLowerCase().includes('адрес') &&
            !bankName.toLowerCase().includes('реквизиты')) {
            result.bankName = bankName;
          }
        }
      }

      // Bank manzili - format: "Bank manzili: ..." yoki "Bank address: ..."
      if (lowerLine.includes('manzil') || lowerLine.includes('address') || lowerLine.includes('адрес')) {
        if (lowerLine.includes('bank') || lowerLine.includes('банк')) {
          const match = originalLine.match(/(?:bank|банк)\s+(?:manzil|address|адрес)[:\s]*([^\n]+)/i);
          if (match) {
            result.bankAddress = match[1].trim();
          }
        } else {
          const match = originalLine.match(/(?:manzil|address|адрес)[:\s]*([^\n]+)/i);
          if (match) {
            result.bankAddress = match[1].trim();
          }
        }
      }

      // Hisob raqami - format: "Hisob: 123456" yoki "Расчетный счет: 123456" yoki "Валютный счет: 123456"
      if (lowerLine.includes('hisob') || lowerLine.includes('account') ||
        lowerLine.includes('расчетный') || lowerLine.includes('валютный') ||
        lowerLine.includes('счет')) {
        // Расчетный счет (UZS)
        if (lowerLine.includes('расчетный') || (lowerLine.includes('счет') && lowerLine.includes('uzs'))) {
          const match = originalLine.match(/расчетный\s+счет[^:]*[:\s]*([^\n]+)/i);
          if (match) {
            result.bankAccount = match[1].trim();
          }
        }
        // Валютный счет (USD)
        else if (lowerLine.includes('валютный') && lowerLine.includes('usd')) {
          const match = originalLine.match(/валютный\s+счет[^:]*[:\s]*([^\n]+)/i);
          if (match) {
            // Agar allaqachon hisob raqami bo'lsa, uni saqlash (USD hisob)
            if (!result.bankAccount) {
              result.bankAccount = match[1].trim();
            }
          }
        }
        // Umumiy hisob raqami
        else {
          const match = originalLine.match(/(?:hisob|account|счет)(?:\s+raqami)?[:\s]*([^\n]+)/i);
          if (match && !result.bankAccount) {
            result.bankAccount = match[1].trim();
          }
        }
      } else if (/^[A-Z0-9]{15,30}$/i.test(originalLine.trim()) && !result.bankAccount && !result.inn && !result.ogrn && !result.bankSwift) {
        // Agar uzun raqamlar bo'lsa va hisob raqami bo'lmagan bo'lsa
        result.bankAccount = originalLine.trim();
      }

      // МФО - format: "МФО: 123456"
      if (lowerLine.includes('мфо') || lowerLine.includes('mfo')) {
        const match = originalLine.match(/(?:мфо|mfo)[:\s]*([^\n]+)/i);
        if (match) {
          // МФО ni bankAddress ga qo'shish yoki alohida saqlash
          if (!result.bankAddress) {
            result.bankAddress = `МФО: ${match[1].trim()}`;
          } else {
            result.bankAddress += `, МФО: ${match[1].trim()}`;
          }
        }
      }

      // SWIFT - format: "SWIFT: ABCD" yoki "SWIFT ABCD"
      if (lowerLine.includes('swift') && !lowerLine.includes('korrespondent') && !lowerLine.includes('kor.') && !lowerLine.includes('корреспондент')) {
        const match = originalLine.match(/swift[:\s]*([^\n]+)/i);
        if (match) {
          result.bankSwift = match[1].trim().toUpperCase();
        }
      } else if (/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}[A-Z0-9]{0,3}$/i.test(originalLine.trim()) && !result.bankSwift && !result.bankAccount) {
        // Agar SWIFT formatida bo'lsa (8-11 belgi)
        result.bankSwift = originalLine.trim().toUpperCase();
      }

      // Korrespondent bank - format: "Kor. bank: ..." yoki "Корреспондент банк: ..."
      if (lowerLine.includes('korrespondent') || lowerLine.includes('kor.') || lowerLine.includes('kor ') || lowerLine.includes('корреспондент')) {
        if (lowerLine.includes('bank') || lowerLine.includes('банк')) {
          if (!lowerLine.includes('hisob') && !lowerLine.includes('account') && !lowerLine.includes('счет') && !lowerLine.includes('swift')) {
            const match = originalLine.match(/(?:korrespondent|kor\.?|корреспондент)\s*(?:bank|банк)[:\s]*([^\n]+)/i);
            if (match) {
              result.correspondentBank = match[1].trim();
            }
          }
        }
        if (lowerLine.includes('hisob') || lowerLine.includes('account') || lowerLine.includes('счет')) {
          const match = originalLine.match(/(?:korrespondent|kor\.?|корреспондент)\s*(?:hisob|account|счет)(?:\s+raqami)?[:\s]*([^\n]+)/i);
          if (match) {
            result.correspondentBankAccount = match[1].trim();
          }
        }
        if (lowerLine.includes('swift')) {
          const match = originalLine.match(/(?:korrespondent|kor\.?|корреспондент)\s*swift[:\s]*([^\n]+)/i);
          if (match) {
            result.correspondentBankSwift = match[1].trim().toUpperCase();
          }
        }
      }
    });

    return result;
  };

  // Saqlashga urinib ko'rilgach forma ichida ko'rsatiladi; to'ldirilgan maydon ro'yxatdan o'zi chiqadi
  const missingContractFields = ([
    { label: 'Shartnoma raqami', value: contractForm.contractNumber, tab: 'main' },
    { label: 'Shartnoma sanasi', value: contractForm.contractDate, tab: 'main' },
    { label: 'Eksport davlati', value: contractForm.destinationCountry, tab: 'main' },
    { label: 'Sotuvchi nomi', value: contractForm.sellerName, tab: 'parties' },
    { label: 'Sotuvchi manzili', value: contractForm.sellerLegalAddress, tab: 'parties' },
    { label: 'Sotib oluvchi nomi', value: contractForm.buyerName, tab: 'parties' },
    { label: 'Sotib oluvchi manzili', value: contractForm.buyerAddress, tab: 'parties' },
  ] as const).filter((item) => !item.value);

  const handleContractSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (missingContractFields.length > 0) {
      setContractSaveAttempted(true);
      setContractTab(missingContractFields[0].tab);
      return;
    }

    try {
      // To'g'ridan-to'g'ri textarea ma'lumotlarini saqlash (parse qilmasdan)
      const data = {
        clientId: Number(id),
        contractNumber: contractForm.contractNumber,
        contractDate: contractForm.contractDate,
        // Sotuvchi
        sellerName: contractForm.sellerName,
        sellerLegalAddress: contractForm.sellerLegalAddress,
        sellerDetails: contractForm.sellerDetails ?? '', // To'g'ridan-to'g'ri textarea ma'lumotlari
        // Sotib oluvchi
        buyerName: contractForm.buyerName,
        buyerAddress: contractForm.buyerAddress,
        destinationCountry: contractForm.destinationCountry,
        buyerDetails: contractForm.buyerDetails ?? '', // To'g'ridan-to'g'ri textarea ma'lumotlari
        // Yuk jo'natuvchi
        shipperName: contractForm.shipperName ?? '',
        shipperAddress: contractForm.shipperAddress ?? '',
        shipperDetails: contractForm.shipperDetails ?? '', // To'g'ridan-to'g'ri textarea ma'lumotlari
        // Yuk qabul qiluvchi
        consigneeName: contractForm.consigneeName ?? '',
        consigneeAddress: contractForm.consigneeAddress ?? '',
        consigneeDetails: contractForm.consigneeDetails ?? '', // To'g'ridan-to'g'ri textarea ma'lumotlari
        deliveryTerms: contractForm.deliveryTerms ?? '',
        paymentMethod: contractForm.paymentMethod ?? '',
        gln: contractForm.gln ?? '', // Глобальный идентификационный номер GS1 (GLN)
        supplierDirector: contractForm.supplierDirector ?? '', // Руководитель Поставщика
        goodsReleasedBy: contractForm.goodsReleasedBy ?? '', // Товар отпустил
        signatureUrl: (contractForm.signatureUrl?.trim() ?? '') === '' ? '' : contractForm.signatureUrl,
        sealUrl: (contractForm.sealUrl?.trim() ?? '') === '' ? '' : contractForm.sealUrl,
        companyLogoUrl: (contractForm.companyLogoUrl?.trim() ?? '') === '' ? '' : contractForm.companyLogoUrl,
        requirements: contractForm.requirements ?? '',
        files: contractForm.files || [],
      };

      if (editingContract) {
        await apiClient.put(`/contracts/${editingContract.id}`, data);
        toast.success('Shartnoma muvaffaqiyatli yangilandi');
      } else {
        await apiClient.post('/contracts', data);
        toast.success('Shartnoma muvaffaqiyatli yaratildi');
      }

      await loadContracts();

      setShowContractForm(false);
      setEditingContract(null);
      setContractForm({
        contractNumber: '',
        contractDate: '',
        sellerDetails: '',
        buyerDetails: '',
        shipperDetails: '',
        consigneeDetails: '',
        sellerName: '',
        sellerLegalAddress: '',
        sellerInn: '',
        sellerOgrn: '',
        sellerBankName: '',
        sellerBankAddress: '',
        sellerBankAccount: '',
        sellerBankSwift: '',
        sellerCorrespondentBank: '',
        sellerCorrespondentBankAccount: '',
        sellerCorrespondentBankSwift: '',
        buyerName: '',
        buyerAddress: '',
        destinationCountry: '',
        buyerInn: '',
        buyerOgrn: '',
        buyerBankName: '',
        buyerBankAddress: '',
        buyerBankAccount: '',
        buyerBankSwift: '',
        buyerCorrespondentBank: '',
        buyerCorrespondentBankAccount: '',
        buyerCorrespondentBankSwift: '',
        shipperName: '',
        shipperAddress: '',
        shipperInn: '',
        shipperOgrn: '',
        shipperBankName: '',
        shipperBankAddress: '',
        shipperBankAccount: '',
        shipperBankSwift: '',
        consigneeName: '',
        consigneeAddress: '',
        consigneeInn: '',
        consigneeOgrn: '',
        consigneeBankName: '',
        consigneeBankAddress: '',
        consigneeBankAccount: '',
        consigneeBankSwift: '',
        deliveryTerms: '',
        paymentMethod: '',
        gln: '',
        supplierDirector: '',
        goodsReleasedBy: '',
        signatureUrl: '',
        sealUrl: '',
        companyLogoUrl: '',
        requirements: '',
        files: [],
      });
      await loadContracts();
    } catch (error: any) {
      console.error('Error saving contract:', error);
      toast.error(apiErrorMessage(error, 'Shartnoma saqlashda xatolik yuz berdi'));
    }
  };

  const handleEditContract = (contract: Contract) => {
    apiClient.get(`/contracts/${contract.id}`)
      .then(response => {
        const contractData = response.data;

        // Agar to'g'ridan-to'g'ri saqlangan ma'lumotlar bo'lsa, ularni ishlatish, aks holda eski maydonlardan birlashtirish
        const sellerDetails = contractData.sellerDetails || [
          contractData.sellerInn ? `INN: ${contractData.sellerInn}` : '',
          contractData.sellerOgrn ? `OGRN: ${contractData.sellerOgrn}` : '',
          contractData.sellerBankName ? `Bank: ${contractData.sellerBankName}` : '',
          contractData.sellerBankAddress ? `Bank manzili: ${contractData.sellerBankAddress}` : '',
          contractData.sellerBankAccount ? `Hisob: ${contractData.sellerBankAccount}` : '',
          contractData.sellerBankSwift ? `SWIFT: ${contractData.sellerBankSwift}` : '',
          contractData.sellerCorrespondentBank ? `Kor. bank: ${contractData.sellerCorrespondentBank}` : '',
          contractData.sellerCorrespondentBankAccount ? `Kor. hisob: ${contractData.sellerCorrespondentBankAccount}` : '',
          contractData.sellerCorrespondentBankSwift ? `Kor. SWIFT: ${contractData.sellerCorrespondentBankSwift}` : '',
        ].filter(line => line.trim()).join('\n');

        const buyerDetails = contractData.buyerDetails || [
          contractData.buyerInn ? `INN: ${contractData.buyerInn}` : '',
          contractData.buyerOgrn ? `OGRN: ${contractData.buyerOgrn}` : '',
          contractData.buyerBankName ? `Bank: ${contractData.buyerBankName}` : '',
          contractData.buyerBankAddress ? `Bank manzili: ${contractData.buyerBankAddress}` : '',
          contractData.buyerBankAccount ? `Hisob: ${contractData.buyerBankAccount}` : '',
          contractData.buyerBankSwift ? `SWIFT: ${contractData.buyerBankSwift}` : '',
          contractData.buyerCorrespondentBank ? `Kor. bank: ${contractData.buyerCorrespondentBank}` : '',
          contractData.buyerCorrespondentBankAccount ? `Kor. hisob: ${contractData.buyerCorrespondentBankAccount}` : '',
          contractData.buyerCorrespondentBankSwift ? `Kor. SWIFT: ${contractData.buyerCorrespondentBankSwift}` : '',
        ].filter(line => line.trim()).join('\n');

        const shipperDetails = contractData.shipperDetails || [
          contractData.shipperInn ? `INN: ${contractData.shipperInn}` : '',
          contractData.shipperOgrn ? `OGRN: ${contractData.shipperOgrn}` : '',
          contractData.shipperBankName ? `Bank: ${contractData.shipperBankName}` : '',
          contractData.shipperBankAddress ? `Bank manzili: ${contractData.shipperBankAddress}` : '',
          contractData.shipperBankAccount ? `Hisob: ${contractData.shipperBankAccount}` : '',
          contractData.shipperBankSwift ? `SWIFT: ${contractData.shipperBankSwift}` : '',
        ].filter(line => line.trim()).join('\n');

        const consigneeDetails = contractData.consigneeDetails || [
          contractData.consigneeInn ? `INN: ${contractData.consigneeInn}` : '',
          contractData.consigneeOgrn ? `OGRN: ${contractData.consigneeOgrn}` : '',
          contractData.consigneeBankName ? `Bank: ${contractData.consigneeBankName}` : '',
          contractData.consigneeBankAddress ? `Bank manzili: ${contractData.consigneeBankAddress}` : '',
          contractData.consigneeBankAccount ? `Hisob: ${contractData.consigneeBankAccount}` : '',
          contractData.consigneeBankSwift ? `SWIFT: ${contractData.consigneeBankSwift}` : '',
        ].filter(line => line.trim()).join('\n');

        setContractForm({
          contractNumber: contractData.contractNumber || '',
          contractDate: contractData.contractDate ? contractData.contractDate.split('T')[0] : '',
          // Sotuvchi
          sellerName: contractData.sellerName || '',
          sellerLegalAddress: contractData.sellerLegalAddress || '',
          sellerDetails,
          // Sotib oluvchi
          buyerName: contractData.buyerName || '',
          buyerAddress: contractData.buyerAddress || '',
          destinationCountry: contractData.destinationCountry || '',
          buyerDetails,
          // Yuk jo'natuvchi
          shipperName: contractData.shipperName || '',
          shipperAddress: contractData.shipperAddress || '',
          shipperDetails,
          // Yuk qabul qiluvchi
          consigneeName: contractData.consigneeName || '',
          consigneeAddress: contractData.consigneeAddress || '',
          consigneeDetails,
          // Eski maydonlar (backend bilan moslashish uchun saqlanadi)
          sellerInn: contractData.sellerInn || '',
          sellerOgrn: contractData.sellerOgrn || '',
          sellerBankName: contractData.sellerBankName || '',
          sellerBankAddress: contractData.sellerBankAddress || '',
          sellerBankAccount: contractData.sellerBankAccount || '',
          sellerBankSwift: contractData.sellerBankSwift || '',
          sellerCorrespondentBank: contractData.sellerCorrespondentBank || '',
          sellerCorrespondentBankAccount: contractData.sellerCorrespondentBankAccount || '',
          sellerCorrespondentBankSwift: contractData.sellerCorrespondentBankSwift || '',
          buyerInn: contractData.buyerInn || '',
          buyerOgrn: contractData.buyerOgrn || '',
          buyerBankName: contractData.buyerBankName || '',
          buyerBankAddress: contractData.buyerBankAddress || '',
          buyerBankAccount: contractData.buyerBankAccount || '',
          buyerBankSwift: contractData.buyerBankSwift || '',
          buyerCorrespondentBank: contractData.buyerCorrespondentBank || '',
          buyerCorrespondentBankAccount: contractData.buyerCorrespondentBankAccount || '',
          buyerCorrespondentBankSwift: contractData.buyerCorrespondentBankSwift || '',
          shipperInn: contractData.shipperInn || '',
          shipperOgrn: contractData.shipperOgrn || '',
          shipperBankName: contractData.shipperBankName || '',
          shipperBankAddress: contractData.shipperBankAddress || '',
          shipperBankAccount: contractData.shipperBankAccount || '',
          shipperBankSwift: contractData.shipperBankSwift || '',
          consigneeInn: contractData.consigneeInn || '',
          consigneeOgrn: contractData.consigneeOgrn || '',
          consigneeBankName: contractData.consigneeBankName || '',
          consigneeBankAddress: contractData.consigneeBankAddress || '',
          consigneeBankAccount: contractData.consigneeBankAccount || '',
          consigneeBankSwift: contractData.consigneeBankSwift || '',
          deliveryTerms: contractData.deliveryTerms || '',
          paymentMethod: contractData.paymentMethod || '',
          gln: contractData.gln || '',
          supplierDirector: contractData.supplierDirector || '',
          goodsReleasedBy: contractData.goodsReleasedBy || '',
          signatureUrl: contractData.signatureUrl || '',
          sealUrl: contractData.sealUrl || '',
          companyLogoUrl: contractData.companyLogoUrl || '',
          requirements: contractData.requirements || '',
          files: contractData.files || [],
        });
        setEditingContract(contract);
        setContractSaveAttempted(false);
        setShowContractForm(true);
      })
      .catch(error => {
        console.error('Error loading contract:', error);
        toast.error('Shartnoma ma\'lumotlarini yuklashda xatolik yuz berdi');
      });
  };

  const handleDeleteContract = async (contractId: number) => {
    if (!(await confirmAction({ title: "Shartnoma o'chirilsinmi?", message: "Uni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;

    try {
      await apiClient.delete(`/contracts/${contractId}`);
      toast.success('Shartnoma muvaffaqiyatli o\'chirildi');
      await loadContracts();
    } catch (error: any) {
      console.error('Error deleting contract:', error);
      toast.error(apiErrorMessage(error, 'Shartnoma o\'chirishda xatolik yuz berdi'));
    }
  };

  /**
   * Shartnomani barcha maydonlari bilan nusxalaydi. Raqam va sana ham saqlanadi —
   * nusxa asl shartnomadan faqat ichki ID bilan farq qiladi.
   */
  const handleDuplicateContract = async (contract: Contract) => {
    if (duplicatingContractId != null) return;
    if (!(await confirmAction({ title: `№ ${contract.contractNumber} shartnomasidan nusxa olinsinmi?`, message: `Barcha maydonlar ko'chiriladi (asl shartnoma ID: ${contract.id}).`, confirmLabel: 'Nusxa olish', tone: 'primary' }))) return;

    try {
      setDuplicatingContractId(contract.id);
      const response = await apiClient.post(`/contracts/${contract.id}/duplicate`);
      const created = response.data as { id: number };
      await loadContracts();
      toast.success(`Shartnoma nusxalandi. Yangi shartnoma ID: ${created.id}`);
    } catch (error: any) {
      console.error('Error duplicating contract:', error);
      toast.error(apiErrorMessage(error, 'Shartnomadan nusxa olishda xatolik yuz berdi'));
    } finally {
      setDuplicatingContractId(null);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('uz-UZ');
  };

  if (loading) {
    return <div className="text-center py-8 text-gray-500">Yuklanmoqda...</div>;
  }

  if (!client) {
    return <div className="text-center py-8 text-gray-500">Client topilmadi</div>;
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <button
            onClick={() => navigate('/clients')}
            className="text-blue-600 hover:text-blue-800 mb-2"
          >
            ← Orqaga
          </button>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100">{client.name}</h1>
        </div>
      </div>

      {user?.role === 'ADMIN' && client.id ? <PortalAccessCard clientId={client.id} /> : null}
      {user?.role === 'ADMIN' && client.id ? <BotLinkCard clientId={client.id} /> : null}
      {user?.role === 'ADMIN' && client.id ? <EcontractCard clientId={client.id} /> : null}

      {/* Client Info - faqat ADMIN uchun (Telefon, Kelishuv, Jami tushgan, Balans) */}
      {user?.role === 'ADMIN' && client.stats && (
        <div className="bg-white rounded-lg shadow p-6 mb-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <div className="text-sm text-gray-500">Telefon</div>
              <div className="font-medium"><EmptyValue value={client.phone} /></div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Kelishuv summasi (bitta task)</div>
              <CurrencyDisplay
                amount={Number(client.stats.dealAmount)}
                originalCurrency="USD"
                className="font-medium"
              />
              {client.stats.totalDealAmount !== undefined && (
                <>
                  <div className="text-xs text-gray-400 mt-1">Jami (PSR hisobga olingan)</div>
                  <CurrencyDisplay
                    amount={Number(client.stats.totalDealAmount)}
                    originalCurrency="USD"
                    className="font-medium text-blue-600"
                  />
                  {client.stats.tasksWithPsr !== undefined && client.stats.tasksWithPsr > 0 && (
                    <div className="text-xs text-gray-400 mt-1">
                      (+<CurrencyDisplay amount={client.stats.tasksWithPsr * 10} originalCurrency="USD" /> PSR uchun)
                    </div>
                  )}
                </>
              )}
            </div>
            <div>
              <div className="text-sm text-gray-500">Jami tushgan</div>
              <CurrencyDisplay
                amount={Number(client.stats.totalIncome)}
                originalCurrency={(client.stats.currency || 'USD') as 'USD' | 'UZS'}
                className="font-medium"
              />
            </div>
            <div>
              <div className="text-sm text-gray-500">Balans</div>
              <CurrencyDisplay
                amount={Number(client.stats.balance)}
                originalCurrency={(client.stats.currency || 'USD') as 'USD' | 'UZS'}
                className={`font-medium ${Number(client.stats.balance) >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Contracts Section - Shartnomalar bo'limi */}
      <div className="bg-white rounded-lg shadow-lg p-6 mb-6 border-t-4 border-green-500">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-gray-800">Shartnomalar ({contracts.length})</h2>
          <button
            type="button"
            onClick={() => {
              setEditingContract(null);
              setContractForm({
                contractNumber: '',
                contractDate: '',
                sellerDetails: '',
                buyerDetails: '',
                shipperDetails: '',
                consigneeDetails: '',
                sellerName: '',
                sellerLegalAddress: '',
                sellerInn: '',
                sellerOgrn: '',
                sellerBankName: '',
                sellerBankAddress: '',
                sellerBankAccount: '',
                sellerBankSwift: '',
                sellerCorrespondentBank: '',
                sellerCorrespondentBankAccount: '',
                sellerCorrespondentBankSwift: '',
                buyerName: '',
                buyerAddress: '',
                destinationCountry: '',
                buyerInn: '',
                buyerOgrn: '',
                buyerBankName: '',
                buyerBankAddress: '',
                buyerBankAccount: '',
                buyerBankSwift: '',
                buyerCorrespondentBank: '',
                buyerCorrespondentBankAccount: '',
                buyerCorrespondentBankSwift: '',
                shipperName: '',
                shipperAddress: '',
                shipperInn: '',
                shipperOgrn: '',
                shipperBankName: '',
                shipperBankAddress: '',
                shipperBankAccount: '',
                shipperBankSwift: '',
                consigneeName: '',
                consigneeAddress: '',
                consigneeInn: '',
                consigneeOgrn: '',
                consigneeBankName: '',
                consigneeBankAddress: '',
                consigneeBankAccount: '',
                consigneeBankSwift: '',
                deliveryTerms: '',
                paymentMethod: '',
                gln: '',
                supplierDirector: '',
                goodsReleasedBy: '',
                signatureUrl: '',
                sealUrl: '',
                companyLogoUrl: '',
                requirements: '',
                files: [],
              });
              setContractSaveAttempted(false);
              setShowContractForm(true);
            }}
            className="p-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-sm flex items-center justify-center shrink-0"
            title="Yangi shartnoma"
          >
            <Icon icon="solar:add-circle-bold-duotone" className="w-5 h-5" />
          </button>
        </div>
        {loadingContracts ? (
          <div className="text-center py-4 text-gray-500">Yuklanmoqda...</div>
        ) : contracts.length === 0 ? (
          <div className="text-center py-8 text-gray-400">Shartnomalar yo'q</div>
        ) : isMobile ? (
          <div className="space-y-4">
            {contracts.map((contract) => (
              <div key={contract.id} className="bg-gray-50 rounded-xl p-4 space-y-3 border border-gray-100">
                <div className="flex justify-between items-start">
                  <span className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-[11px] font-bold">
                      #{contract.contractNumber}
                    </span>
                    <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded text-[11px] font-semibold">
                      ID: {contract.id}
                    </span>
                  </span>
                  <span className="text-[11px] text-gray-500 font-medium">
                    {formatDate(contract.contractDate)}
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Sotuvchi / Sotib oluvchi</p>
                  <p className="text-xs font-semibold text-gray-800 line-clamp-1">{contract.sellerName}</p>
                  <p className="text-xs text-gray-600 line-clamp-1">{contract.buyerName}</p>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                  <button aria-label="Shartnomani tahrirlash"
                    onClick={() => handleEditContract(contract)}
                    className="p-2 text-blue-600 bg-blue-50 rounded-lg"
                  >
                    <Icon icon="solar:pen-bold-duotone" className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => handleDuplicateContract(contract)}
                    disabled={duplicatingContractId != null}
                    className="p-2 text-emerald-600 bg-emerald-50 rounded-lg disabled:opacity-50"
                    title="Nusxa olish"
                  >
                    <Icon
                      icon={duplicatingContractId === contract.id ? 'solar:refresh-bold-duotone' : 'solar:copy-bold-duotone'}
                      className={`w-5 h-5 ${duplicatingContractId === contract.id ? 'animate-spin' : ''}`}
                    />
                  </button>
                  <button aria-label="Shartnomani o'chirish"
                    onClick={() => handleDeleteContract(contract.id)}
                    className="p-2 text-red-600 bg-red-50 rounded-lg"
                  >
                    <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">ID</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Shartnoma raqami</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sana</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sotuvchi</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sotib oluvchi</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amallar</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {contracts.map((contract) => (
                  <tr key={contract.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-blue-600">{contract.id}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{contract.contractNumber}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{formatDate(contract.contractDate)}</td>
                    <td className="px-6 py-4 text-sm text-gray-900">{contract.sellerName}</td>
                    <td className="px-6 py-4 text-sm text-gray-900">{contract.buyerName}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditContract(contract)}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-blue-600 hover:bg-blue-100 transition-colors"
                          title="Tahrirlash"
                        >
                          <Icon icon="solar:pen-bold-duotone" className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateContract(contract)}
                          disabled={duplicatingContractId != null}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-emerald-600 hover:bg-emerald-100 transition-colors disabled:opacity-50"
                          title="Nusxa olish"
                        >
                          <Icon
                            icon={duplicatingContractId === contract.id ? 'solar:refresh-bold-duotone' : 'solar:copy-bold-duotone'}
                            className={`w-4 h-4 ${duplicatingContractId === contract.id ? 'animate-spin' : ''}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteContract(contract.id)}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-600 hover:bg-red-100 transition-colors"
                          title="O'chirish"
                        >
                          <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Xizmat shartnomalari (ServiceAgreement) — yuqoridagi bo'lim tashqi savdo kontraktlari */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold">Xizmat shartnomalari ({agreements.length})</h2>
          {canManageAgreements && <Link to="/shartnomalar/yangi" className="text-sm text-blue-600 hover:underline">Yangi</Link>}
        </div>
        {agreements.length === 0 ? (
          <div className="text-center py-6 text-gray-400">Xizmat shartnomasi yo'q</div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {agreements.map((a) => (
              <li key={a.id} className="flex items-center justify-between py-2">
                {canManageAgreements ? (
                  <Link to={`/shartnomalar/${a.id}`} className="text-blue-600 hover:underline">
                    {a.agreementNumber}
                  </Link>
                ) : (
                  <span>{a.agreementNumber}</span>
                )}
                <span className="text-sm text-gray-500">
                  {new Date(a.agreementDate).toLocaleDateString('ru-RU')} · {STATUS_LABEL[a.status]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Stats by Branch - MANAGER uchun ko'rinmasin */}
      {client.stats && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Filial bo'yicha statistika</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.entries(client.stats.tasksByBranch || {}).map(([branch, count]) => (
              <div key={branch} className="text-center p-4 bg-gray-50 rounded-lg">
                <div className="text-2xl font-bold text-gray-800">{count}</div>
                <div className="text-sm text-gray-500">{branch}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tasks - MANAGER uchun ko'rinmasin */}
      {!isManagerOnly && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Buyurtmalar ({client.tasks?.length ?? 0})</h2>
          {(client.tasks?.length ?? 0) === 0 ? (
            <div className="text-center py-8 text-gray-400">Buyurtmalar yo'q</div>
          ) : isMobile ? (
            <div className="space-y-4">
              {(client.tasks || []).map((task) => (
                <div key={task.id} className="bg-gray-50 rounded-xl p-4 space-y-3 border border-gray-100">
                  <div className="flex justify-between items-start">
                    <h3 className="text-sm font-bold text-gray-800">{task.title}</h3>
                    <span
                      className={`px-2 py-0.5 text-[11px] rounded-full font-bold ${task.status === 'TAYYOR'
                        ? 'bg-green-100 text-green-800'
                        : task.status === 'JARAYONDA'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-gray-100 text-gray-800'
                        }`}
                    >
                      {task.status}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <Icon icon="solar:buildings-2-bold-duotone" className="w-3.5 h-3.5" />
                      {task.branch.name}
                    </span>
                    <span>{formatDate(task.createdAt)}</span>
                  </div>
                  <div className="flex gap-2 pt-2 border-t border-gray-100">
                    <button
                      onClick={() => navigate(`/invoices?task=${task.id}`)}
                      className="flex-1 flex justify-center items-center gap-2 py-2 bg-blue-50 text-blue-600 rounded-lg text-xs font-bold"
                    >
                      <Icon icon="solar:eye-bold-duotone" className="w-4 h-4" />
                      Ko'rish
                    </button>
                    <button
                      onClick={() => navigate(`/invoices/task/${task.id}`)}
                      className="flex-1 flex justify-center items-center gap-2 py-2 bg-emerald-50 text-emerald-600 rounded-lg text-xs font-bold"
                    >
                      <Icon icon="solar:document-text-bold-duotone" className="w-4 h-4" />
                      Invoice
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Task
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Filial
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Sana
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {(client.tasks || []).map((task) => (
                    <tr key={task.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {task.title}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {task.branch.name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 text-xs rounded-full ${task.status === 'TAYYOR'
                            ? 'bg-green-100 text-green-800'
                            : task.status === 'JARAYONDA'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-gray-100 text-gray-800'
                            }`}
                        >
                          {task.status === 'TAYYOR'
                            ? 'Completed'
                            : task.status === 'JARAYONDA'
                              ? 'In Progress'
                              : 'Not Started'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatDate(task.createdAt)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <div className="flex gap-1 sm:gap-2">
                          <button
                            onClick={() => navigate(`/invoices?task=${task.id}`)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors flex items-center justify-center"
                            title="Ko'rish"
                          >
                            <Icon icon="solar:eye-bold-duotone" className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => navigate(`/invoices/task/${task.id}`)}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors flex items-center justify-center"
                            title="Invoys"
                          >
                            <Icon icon="solar:document-text-bold-duotone" className="w-5 h-5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Transactions - MANAGER uchun ko'rinmasin */}
      {!isManagerOnly && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4">To'lovlar ({(client.transactions || []).length})</h2>
          {(client.transactions?.length ?? 0) === 0 ? (
            <div className="text-center py-8 text-gray-400">To'lovlar yo'q</div>
          ) : isMobile ? (
            <div className="space-y-4">
              {(client.transactions || []).map((t) => (
                <div key={t.id} className="bg-gray-50 rounded-xl p-4 space-y-3 border border-gray-100">
                  <div className="flex justify-between items-center">
                    <CurrencyDisplay
                      amount={Number(t.amount)}
                      originalCurrency={t.currency as 'USD' | 'UZS'}
                      className="text-sm font-bold text-gray-900"
                    />
                    <span className="text-[11px] text-gray-500">{formatDate(t.date)}</span>
                  </div>
                  {t.comment && (
                    <p className="text-[11px] text-gray-600 italic bg-white p-2 rounded border border-gray-50">
                      {t.comment}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Summa
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Sana
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Comment
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {(client.transactions || []).map((t) => (
                    <tr key={t.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        <CurrencyDisplay amount={Number(t.amount)} originalCurrency={t.currency as 'USD' | 'UZS'} />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatDate(t.date)}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900"><EmptyValue value={t.comment} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Contract Form Modal */}
      {showContractForm && (
        <ModalOverlay
          onClose={() => { setShowContractForm(false); setEditingContract(null); }}
          label={editingContract ? 'Shartnomani tahrirlash' : 'Yangi shartnoma'}
          guardInput
          className={`z-[100] ${isMobile ? 'p-0' : 'overflow-y-auto p-4'}`}
        >
          <div className={`bg-white shadow-2xl p-6 w-full overflow-y-auto relative ${isMobile ? 'h-full rounded-none pt-16 pb-32 px-4' : 'rounded-lg max-w-4xl mx-4 my-auto max-h-[90vh]'}`}>
            {isMobile && (
              <button aria-label="Yopish"
                onClick={() => {
                  setShowContractForm(false);
                  setEditingContract(null);
                }}
                className="fixed top-4 right-4 z-[110] p-2 bg-white/80 backdrop-blur-md rounded-full shadow-lg border border-gray-200 text-gray-500 hover:text-gray-900 transition-all"
              >
                <Icon icon="solar:close-circle-bold-duotone" className="w-6 h-6" />
              </button>
            )}
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-800">
                {editingContract ? 'Shartnoma tahrirlash' : 'Yangi shartnoma'}
              </h3>
              <button aria-label="Yopish"
                onClick={() => {
                  setShowContractForm(false);
                  setEditingContract(null);
                }}
                className="text-gray-400 hover:text-gray-600 text-2xl font-bold"
              >
                ×
              </button>
            </div>

            {/* Tabs Header */}
            <div className="flex border-b border-gray-200 mb-6 bg-white z-10 pt-2 flex-wrap">
              <button
                type="button"
                onClick={() => setContractTab('main')}
                className={`px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
                  contractTab === 'main' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Asosiy
              </button>
              <button
                type="button"
                onClick={() => setContractTab('parties')}
                className={`px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
                  contractTab === 'parties' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Tomonlar
              </button>
              <button
                type="button"
                onClick={() => setContractTab('additional')}
                className={`px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
                  contractTab === 'additional' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Qo'shimcha
              </button>
              <button
                type="button"
                onClick={() => setContractTab('files')}
                className={`px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
                  contractTab === 'files' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Fayllar
              </button>
            </div>

            <form onSubmit={handleContractSubmit} className="space-y-6">
              {contractSaveAttempted && missingContractFields.length > 0 && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  <p className="font-semibold">Saqlash uchun {missingContractFields.length} ta maydonni to'ldiring:</p>
                  <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                    {missingContractFields.map((item) => (
                      <li key={item.label}>
                        <button type="button" onClick={() => setContractTab(item.tab)} className="underline underline-offset-2 hover:no-underline">{item.label}</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              
              {/* ASOSIY TAB */}
              {contractTab === 'main' && (
                <div className="space-y-6">
                  {/* Shartnoma asosiy ma'lumotlari */}
                  <div className="border-b pb-4">
                    <h4 className="font-semibold text-gray-700 mb-3">Shartnoma ma'lumotlari</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <label htmlFor="client-detail-1" className="block text-sm font-medium text-gray-700">Shartnoma raqami *</label>
                          <ContractFieldHint field="contractNumber" />
                        </div>
                        <input id="client-detail-1"
                          type="text"
                          value={contractForm.contractNumber}
                          onChange={(e) => setContractForm({ ...contractForm, contractNumber: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <label htmlFor="client-detail-2" className="block text-sm font-medium text-gray-700">Shartnoma sanasi *</label>
                          <ContractFieldHint field="contractDate" />
                        </div>
                        <DateInput id="client-detail-2"
                          value={contractForm.contractDate}
                          onChange={(value) => setContractForm({ ...contractForm, contractDate: value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        />
                      </div>
                      <div className="col-span-2">
                        <div className="flex items-center gap-1.5 mb-1">
                          <label htmlFor="client-detail-3" className="block text-sm font-medium text-gray-700">Eksport davlati *</label>
                          <ContractFieldHint field="destinationCountry" />
                        </div>
                        <select id="client-detail-3"
                          value={contractForm.destinationCountry}
                          onChange={(e) => setContractForm({ ...contractForm, destinationCountry: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        >
                          <option value="">Tanlang...</option>
                          {destinationCountryOptions.map((country) => (
                            <option key={country} value={country}>
                              {country}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Shartnoma talablari — invoysda ko'rinadigan eslatmalar */}
                  <div className="border-b pb-4 bg-amber-50 border border-amber-200 rounded-lg p-4">
                    <h4 className="font-semibold text-amber-800 mb-2 flex items-center gap-2">
                      📋 Shartnoma talablari / Eslatmalar
                    </h4>
                    <textarea
                      value={contractForm.requirements}
                      onChange={(e) => setContractForm({ ...contractForm, requirements: e.target.value })}
                      className="w-full px-3 py-2 border border-amber-300 rounded-lg resize-y bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                      rows={4}
                      placeholder={"Masalan:\n- Tovar sertifikati talab qilinadi\n- Har bir qutida belgilash bo'lishi kerak"}
                    />
                    <p className="text-xs text-amber-700 mt-1">
                      Bu eslatmalar invoys yaratilayotganda o'ng tomonda ko'rinadi 📌
                    </p>
                  </div>
                </div>
              )}

              {/* TOMONLAR TAB */}
              {contractTab === 'parties' && (
                <div className="space-y-6">

              {/* Sotuvchi ma'lumotlari */}
              <div className="border-b pb-4">
                <h4 className="font-semibold text-gray-700 mb-3">Sotuvchi ma'lumotlari *</h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-4" className="block text-sm font-medium text-gray-700">Nomi *</label>
                      <ContractFieldHint field="sellerName" />
                    </div>
                    <input id="client-detail-4"
                      type="text"
                      value={contractForm.sellerName}
                      onChange={(e) => setContractForm({ ...contractForm, sellerName: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-5" className="block text-sm font-medium text-gray-700">Yuridik manzil *</label>
                      <ContractFieldHint field="sellerLegalAddress" />
                    </div>
                    <textarea id="client-detail-5"
                      value={contractForm.sellerLegalAddress}
                      onChange={(e) => setContractForm({ ...contractForm, sellerLegalAddress: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      rows={2}
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-6" className="block text-sm font-medium text-gray-700">Qolgan rekvizitlar</label>
                      <ContractFieldHint field="sellerDetails" />
                    </div>
                    <textarea id="client-detail-6"
                      value={contractForm.sellerDetails}
                      onChange={(e) => setContractForm({ ...contractForm, sellerDetails: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-y min-h-[120px]"
                      rows={8}
                      style={{ minHeight: '120px' }}
                      placeholder="INN: 123456789&#10;OGRN: 1234567890123&#10;Bank: Bank nomi&#10;Bank manzili: Manzil&#10;Hisob: 12345678901234567890&#10;SWIFT: ABCDUS33&#10;Kor. bank: Korrespondent bank nomi&#10;Kor. hisob: 12345678901234567890&#10;Kor. SWIFT: ABCDUS33"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Har bir qatorga alohida ma'lumot kiriting. Format: "Maydon nomi: Qiymat" (masalan: "INN: 123456789")
                    </p>
                  </div>
                </div>
              </div>

              {/* Sotib oluvchi ma'lumotlari */}
              <div className="border-b pb-4">
                <h4 className="font-semibold text-gray-700 mb-3">Sotib oluvchi ma'lumotlari *</h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-7" className="block text-sm font-medium text-gray-700">Nomi *</label>
                      <ContractFieldHint field="buyerName" />
                    </div>
                    <input id="client-detail-7"
                      type="text"
                      value={contractForm.buyerName}
                      onChange={(e) => setContractForm({ ...contractForm, buyerName: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-8" className="block text-sm font-medium text-gray-700">Manzil *</label>
                      <ContractFieldHint field="buyerAddress" />
                    </div>
                    <textarea id="client-detail-8"
                      value={contractForm.buyerAddress}
                      onChange={(e) => setContractForm({ ...contractForm, buyerAddress: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      rows={2}
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-9" className="block text-sm font-medium text-gray-700">Qolgan rekvizitlar</label>
                      <ContractFieldHint field="buyerDetails" />
                    </div>
                    <textarea id="client-detail-9"
                      value={contractForm.buyerDetails}
                      onChange={(e) => setContractForm({ ...contractForm, buyerDetails: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-y min-h-[120px]"
                      rows={8}
                      style={{ minHeight: '120px' }}
                      placeholder="INN: 123456789&#10;OGRN: 1234567890123&#10;Bank: Bank nomi&#10;Bank manzili: Manzil&#10;Hisob: 12345678901234567890&#10;SWIFT: ABCDUS33&#10;Kor. bank: Korrespondent bank nomi&#10;Kor. hisob: 12345678901234567890&#10;Kor. SWIFT: ABCDUS33"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Har bir qatorga alohida ma'lumot kiriting. Format: "Maydon nomi: Qiymat" (masalan: "INN: 123456789")
                    </p>
                  </div>
                </div>
              </div>

              {/* Yuk jo'natuvchi ma'lumotlari (ixtiyoriy) */}
              <div className="border-b pb-4">
                <h4 className="font-semibold text-gray-700 mb-3">Yuk jo'natuvchi ma'lumotlari (ixtiyoriy)</h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-10" className="block text-sm font-medium text-gray-700">Nomi</label>
                      <ContractFieldHint field="shipperName" />
                    </div>
                    <input id="client-detail-10"
                      type="text"
                      value={contractForm.shipperName}
                      onChange={(e) => setContractForm({ ...contractForm, shipperName: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-11" className="block text-sm font-medium text-gray-700">Manzil</label>
                      <ContractFieldHint field="shipperAddress" />
                    </div>
                    <textarea id="client-detail-11"
                      value={contractForm.shipperAddress}
                      onChange={(e) => setContractForm({ ...contractForm, shipperAddress: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      rows={2}
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-12" className="block text-sm font-medium text-gray-700">Qolgan rekvizitlar</label>
                      <ContractFieldHint field="shipperDetails" />
                    </div>
                    <textarea id="client-detail-12"
                      value={contractForm.shipperDetails}
                      onChange={(e) => setContractForm({ ...contractForm, shipperDetails: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-y min-h-[100px]"
                      rows={6}
                      style={{ minHeight: '100px' }}
                      placeholder="INN: 123456789&#10;OGRN: 1234567890123&#10;Bank: Bank nomi&#10;Bank manzili: Manzil&#10;Hisob: 12345678901234567890&#10;SWIFT: ABCDUS33"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Har bir qatorga alohida ma'lumot kiriting. Format: "Maydon nomi: Qiymat"
                    </p>
                  </div>
                </div>
              </div>

              {/* Yuk qabul qiluvchi ma'lumotlari (ixtiyoriy) */}
              <div className="border-b pb-4">
                <h4 className="font-semibold text-gray-700 mb-3">Yuk qabul qiluvchi ma'lumotlari (ixtiyoriy)</h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-13" className="block text-sm font-medium text-gray-700">Nomi</label>
                      <ContractFieldHint field="consigneeName" />
                    </div>
                    <input id="client-detail-13"
                      type="text"
                      value={contractForm.consigneeName}
                      onChange={(e) => setContractForm({ ...contractForm, consigneeName: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-14" className="block text-sm font-medium text-gray-700">Manzil</label>
                      <ContractFieldHint field="consigneeAddress" />
                    </div>
                    <textarea id="client-detail-14"
                      value={contractForm.consigneeAddress}
                      onChange={(e) => setContractForm({ ...contractForm, consigneeAddress: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      rows={2}
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-15" className="block text-sm font-medium text-gray-700">Qolgan rekvizitlar</label>
                      <ContractFieldHint field="consigneeDetails" />
                    </div>
                    <textarea id="client-detail-15"
                      value={contractForm.consigneeDetails}
                      onChange={(e) => setContractForm({ ...contractForm, consigneeDetails: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-y min-h-[100px]"
                      rows={6}
                      style={{ minHeight: '100px' }}
                      placeholder="INN: 123456789&#10;OGRN: 1234567890123&#10;Bank: Bank nomi&#10;Bank manzili: Manzil&#10;Hisob: 12345678901234567890&#10;SWIFT: ABCDUS33"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Har bir qatorga alohida ma'lumot kiriting. Format: "Maydon nomi: Qiymat"
                    </p>
                  </div>
                </div>
              </div>
              </div>
              )}

              {/* QO'SHIMCHA TAB */}
              {contractTab === 'additional' && (
              <div className="space-y-6">
                <div>
                  <h4 className="font-semibold text-gray-700 mb-3">Qo'shimcha ma'lumotlar</h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-16" className="block text-sm font-medium text-gray-700">Yetkazib berish sharti</label>
                      <ContractFieldHint field="deliveryTerms" />
                    </div>
                    <input id="client-detail-16"
                      type="text"
                      value={contractForm.deliveryTerms}
                      onChange={(e) => setContractForm({ ...contractForm, deliveryTerms: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      placeholder="DAP - г. Москва"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-17" className="block text-sm font-medium text-gray-700">To'lov usuli</label>
                      <ContractFieldHint field="paymentMethod" />
                    </div>
                    <input id="client-detail-17"
                      type="text"
                      value={contractForm.paymentMethod}
                      onChange={(e) => setContractForm({ ...contractForm, paymentMethod: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-18" className="block text-sm font-medium text-gray-700">
                        Глобальный идентификационный номер GS1 (GLN)
                      </label>
                      <ContractFieldHint field="gln" />
                    </div>
                    <input id="client-detail-18"
                      type="text"
                      value={contractForm.gln}
                      onChange={(e) => setContractForm({ ...contractForm, gln: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      placeholder="GLN raqami"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-19" className="block text-sm font-medium text-gray-700">
                        Руководитель Поставщика
                      </label>
                      <ContractFieldHint field="supplierDirector" />
                    </div>
                    <input id="client-detail-19"
                      type="text"
                      value={contractForm.supplierDirector}
                      onChange={(e) => setContractForm({ ...contractForm, supplierDirector: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      placeholder="ФИО руководителя"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-20" className="block text-sm font-medium text-gray-700">
                        Товар отпустил
                      </label>
                      <ContractFieldHint field="goodsReleasedBy" />
                    </div>
                    <input id="client-detail-20"
                      type="text"
                      value={contractForm.goodsReleasedBy}
                      onChange={(e) => setContractForm({ ...contractForm, goodsReleasedBy: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      placeholder="ФИО лица, отпустившего товар"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-21" className="block text-sm font-medium text-gray-700">
                        Имзо (PNG/JPG)
                      </label>
                      <ContractFieldHint field="signatureUrl" />
                    </div>
                    <input id="client-detail-21"
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          await uploadContractImage(file, 'signatureUrl');
                        } catch (error) {
                          console.error('Error uploading signature:', error);
                          toast.error('Imzoni yuklashda xatolik yuz berdi');
                        } finally {
                          e.currentTarget.value = '';
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                    {contractForm.signatureUrl && (
                      <div className="mt-2 flex items-center gap-3">
                        <SecureImage
                          src={contractForm.signatureUrl}
                          alt="Imzo"
                          className="h-[90px] w-auto object-contain border border-gray-200 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => setContractForm({ ...contractForm, signatureUrl: '' })}
                          className="text-sm text-red-600 hover:text-red-800"
                        >
                          O'chirish
                        </button>
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-22" className="block text-sm font-medium text-gray-700">
                        Muhr (PNG/JPG)
                      </label>
                      <ContractFieldHint field="sealUrl" />
                    </div>
                    <input id="client-detail-22"
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          await uploadContractImage(file, 'sealUrl');
                        } catch (error) {
                          console.error('Error uploading seal:', error);
                          toast.error('Muhrni yuklashda xatolik yuz berdi');
                        } finally {
                          e.currentTarget.value = '';
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                    {contractForm.sealUrl && (
                      <div className="mt-2 flex items-center gap-3">
                        <SecureImage
                          src={contractForm.sealUrl}
                          alt="Muhr"
                          className="h-[215px] w-auto object-contain border border-gray-200 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => setContractForm({ ...contractForm, sealUrl: '' })}
                          className="text-sm text-red-600 hover:text-red-800"
                        >
                          O'chirish
                        </button>
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-23" className="block text-sm font-medium text-gray-700">
                        Kompaniya logotipi (PNG/JPG)
                      </label>
                      <ContractFieldHint field="companyLogoUrl" />
                    </div>
                    <input id="client-detail-23"
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          await uploadContractImage(file, 'companyLogoUrl');
                        } catch (error) {
                          console.error('Error uploading logo:', error);
                          toast.error('Logotipni yuklashda xatolik yuz berdi');
                        } finally {
                          e.currentTarget.value = '';
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                    {contractForm.companyLogoUrl && (
                      <div className="mt-2 flex items-center gap-3">
                        <SecureImage
                          src={contractForm.companyLogoUrl}
                          alt="Kompaniya logotipi"
                          className="h-[90px] w-auto object-contain border border-gray-200 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => setContractForm({ ...contractForm, companyLogoUrl: '' })}
                          className="text-sm text-red-600 hover:text-red-800"
                        >
                          O'chirish
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              </div>
              )}

              {/* FAYLLAR TAB */}
              {contractTab === 'files' && (
              <div className="space-y-6">
                <div className="border-b pb-4">
                  <h4 className="font-semibold text-gray-700 mb-3">Shartnoma fayllari</h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label htmlFor="client-detail-24" className="block text-sm font-medium text-gray-700">
                        Fayllarni yuklash (ko'p fayl yuklash mumkin)
                      </label>
                      <ContractFieldHint field="files" />
                    </div>
                    <input id="client-detail-24"
                      type="file"
                      multiple
                      accept={DOCUMENT_ACCEPT}
                      onChange={uploadContractFiles}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                  {contractForm.files && contractForm.files.length > 0 && (
                    <div className="mt-4">
                      <h5 className="text-sm font-medium text-gray-700 mb-2">Yuklangan fayllar:</h5>
                      <ul className="space-y-2">
                        {contractForm.files.map((file, index) => (
                          <li key={index} className="flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-lg">
                            <div className="flex items-center gap-3 overflow-hidden">
                              <Icon icon="solar:file-bold-duotone" className="w-5 h-5 text-gray-500 shrink-0" />
                              <span className="text-sm text-gray-800 truncate" title={file.name}>{file.name}</span>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <SecureFileButton
                                fileUrl={file.fileUrl}
                                fileName={file.name || "document"}
                                mode="view"
                                className="text-blue-600 hover:text-blue-800"
                                title="Ko'rish"
                              >
                                <Icon icon="solar:eye-bold-duotone" className="w-4 h-4" />
                              </SecureFileButton>
                              <SecureFileButton
                                fileUrl={file.fileUrl}
                                fileName={file.name || "document"}
                                mode="download"
                                className="text-green-600 hover:text-green-800"
                                title="Ko'chirib olish"
                              >
                                <Icon icon="solar:download-bold-duotone" className="w-4 h-4" />
                              </SecureFileButton>
                              <button
                                type="button"
                                onClick={() => {
                                  const newFiles = [...(contractForm.files || [])];
                                  newFiles.splice(index, 1);
                                  setContractForm({ ...contractForm, files: newFiles });
                                }}
                                className="text-red-600 hover:text-red-800"
                                title="O'chirish"
                              >
                                <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-4 h-4" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  </div>
                </div>
              </div>
              )}

              <div className="flex gap-3 pt-4">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                >
                  {editingContract ? 'Yangilash' : 'Yaratish'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowContractForm(false);
                    setEditingContract(null);
                  }}
                  className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
                >
                  Bekor qilish
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
};

export default ClientDetail;

