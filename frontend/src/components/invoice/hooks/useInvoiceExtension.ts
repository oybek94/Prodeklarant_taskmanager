import { useEffect } from 'react';
import type { InvoiceItem, Contract } from '../types';
import type { InvoiceServiceAgreement } from './useInvoiceServiceAgreement';
import { loadLocalFss } from './localFss';

interface ExtensionForm {
  [key: string]: any;
}


/**
 * Chrome extension (AutoFill) integratsiyasi.
 * Extension `PRODEKLARANT_REQUEST_INVOICE` postMessage yuborganda,
 * javob sifatida PRODEKLARANT_INVOICE_DATA qaytaradi. So'rovda `include: ['localFss']`
 * bo'lsa, mos ichki sertifikat ham qo'shiladi (faqat Singlewindow arizasiga kerak).
 */
export function useInvoiceExtension(
  form: ExtensionForm | null,
  items: InvoiceItem[],
  contracts: Contract[],
  selectedContractId: string,
  invoiceId?: number,
  clientInn?: string,
  serviceAgreements?: InvoiceServiceAgreement[] | null,
) {
  useEffect(() => {
    const handleExtensionRequest = async (event: MessageEvent) => {
      // Faqat shu sahifaning o'zidan (kengaytma content-script'i) kelgan so'rov — iframe/boshqa oyna emas
      if (event.source !== window) return;
      if (event.data?.type !== 'PRODEKLARANT_REQUEST_INVOICE') return;
      if (!form || items.length === 0) return;

      const selectedContract = contracts.find(c => c.id.toString() === selectedContractId);

      const isSellerShipper = !selectedContract?.shipperName || selectedContract.shipperName.trim() === selectedContract.sellerName.trim();
      const exppnNm = isSellerShipper ? (selectedContract?.sellerName || '') : (selectedContract?.shipperName || selectedContract?.sellerName || '');
      // Kengaytma ariza to'ldirishdan oldin saytda ochiq korxonaning INN ini shu
      // qiymat bilan solishtiradi. Yuk jo'natuvchi sotuvchidan boshqa korxona
      // bo'lsa, saytda AYNAN yuk jo'natuvchi ochiq bo'lishi kerak — shu sababli
      // bunday holatda sotuvchining INN iga qaytilmaydi (aks holda tekshiruv
      // ma'nosini yo'qotadi).
      const exppnInn = (isSellerShipper
        ? (selectedContract?.sellerInn || clientInn || '')
        : (selectedContract?.shipperInn || '')).trim();
      const exppnAddr = isSellerShipper 
        ? (selectedContract?.sellerLegalAddress || '') 
        : [selectedContract?.shipperAddress || '', `по поручению ${selectedContract?.sellerName || ''}`].filter(Boolean).join('. ');
      const exppnAddrClean = isSellerShipper ? (selectedContract?.sellerLegalAddress || '') : (selectedContract?.shipperAddress || '');
      const st1GrzAddr = isSellerShipper
        ? (selectedContract?.sellerLegalAddress || '')
        : [selectedContract?.shipperAddress || '', `по поручению ${selectedContract?.sellerName || ''} ${selectedContract?.sellerLegalAddress || ''}`.trim()].filter(Boolean).join('\n');

      // Sotib oluvchi (buyer) va yuk qabul qiluvchi (consignee) boshqa-boshqa korxona bo'lsa,
      // IMPPN maydonlariga yuk qabul qiluvchi ma'lumotlari + "по поручению" orqali sotib oluvchi qo'shiladi.
      const isBuyerConsignee = !selectedContract?.consigneeName
        || selectedContract.consigneeName.trim() === (selectedContract.buyerName || '').trim();
      const imppnNm = isBuyerConsignee
        ? (selectedContract?.buyerName || '')
        : (selectedContract?.consigneeName || selectedContract?.buyerName || '');
      // singlewindow.uz IMPPN_ADDR: yuk qabul qiluvchi manzili + " по поручению " + sotib oluvchi nomi
      const imppnAddr = isBuyerConsignee
        ? (selectedContract?.buyerAddress || '')
        : `${selectedContract?.consigneeAddress || ''} по поручению ${selectedContract?.buyerName || ''}`.replace(/\s+/g, ' ').trim();
      // expertiza.uz ГрузополучательАдрес: yuk qabul qiluvchi manzili + " по поручению " + sotib oluvchi nomi + sotib oluvchi manzili
      const imppnAddrSt1 = isBuyerConsignee
        ? (selectedContract?.buyerAddress || '')
        : `${selectedContract?.consigneeAddress || ''} по поручению ${selectedContract?.buyerName || ''} ${selectedContract?.buyerAddress || ''}`.replace(/\s+/g, ' ').trim();

      // Bir mijozning (masalan, vositachi/broker) bir nechta korxona uchun
      // shartnomasi bo'lishi mumkin — shu invoysning eksportyor INN iga mos
      // kelmasa, boshqa korxonaning shartnoma raqamini yozib qo'yishdan ko'ra
      // bo'sh qoldirish afzal (mos kelmasa cargoFillG54 ogohlantiradi).
      const normalizeInn = (value: string | null | undefined) => (value || '').replace(/\s+/g, '');
      const exppnInnNormalized = normalizeInn(exppnInn);
      const agreementsList = serviceAgreements || [];
      const innMatches = exppnInnNormalized
        ? agreementsList.filter((a) => normalizeInn(a.customerInn) === exppnInnNormalized)
        : [];
      const matchedServiceAgreement = innMatches.length > 0
        ? [...innMatches].sort((a, b) => (a.date < b.date ? 1 : -1))[0]
        : (agreementsList.length === 1 ? agreementsList[0] : null);

      const exportData = {
        // cargo.customs.uz 54-grafasidagi "БЮДга берилган рақам" shu ID dan
        // 6 xonali qilib olinadi — takrorlanmasligi shart
        INVOICE_ID: invoiceId ?? null,
        EXPPN_NM: exppnNm,
        EXPPN_ADDR: exppnAddr,
        EXPPN_ADDR_CLEAN: exppnAddrClean,
        ST1_GRZ_ADDR: st1GrzAddr,
        EXPPN_REGN_TP_NM: form.fssRegionName || '',
        EXPPN_INN: exppnInn,
        // Xato xabarida kimning INN i kutilganini aytish uchun
        EXPPN_INN_ROLE: isSellerShipper ? 'seller' : 'shipper',
        IMPPN_NM: imppnNm,
        IMPPN_ADDR: imppnAddr,
        IMPPN_ADDR_ST1: imppnAddrSt1,
        // app.expertiza.uz "Yuk qabul qiluvchi davlat" ro'yxati ruscha —
        // shartnomadagi davlat nomi shu ro'yxatga moslashtiriladi
        DESTINATION_COUNTRY: selectedContract?.destinationCountry || '',
        EXP_CTDC_NO: (selectedContract?.contractNumber || form.contractNumber || form.invoiceNumber) || '',
        // BYUD 54-grafasi ("Битим рақами") tashqi savdo shartnomasini emas,
        // mijoz bilan tuzilgan xizmat shartnomasini so'raydi. Bitta mijozda
        // (masalan, vositachi/broker) bir nechta korxona uchun alohida
        // shartnoma bo'lishi mumkin — shu sababli "eng oxirgisi" emas, AYNAN
        // shu invoysning eksportyor INN iga mos keladigani tanlanadi.
        SERVICE_AGREEMENT_NO: matchedServiceAgreement?.number || '',
        SERVICE_AGREEMENT_DT: matchedServiceAgreement?.date || '',
        EXP_CVNT_DT: (selectedContract?.contractDate ? String(selectedContract.contractDate).split('T')[0] : (form.date ? String(form.date).split('T')[0] : '')) || '',
        vehicleNumber: form.vehicleNumber || '',
        items: items.map(item => ({
          tnved: item.tnvedCode || '',
          name: item.name || '',
          net: item.netWeight || '',
          gross: item.grossWeight || '',
          quantity: item.quantity || 0,
          packagesCount: item.packagesCount || 0,
        })),
      };

      const include: unknown = event.data.include;
      const localFss = Array.isArray(include) && include.includes('localFss')
        ? await loadLocalFss(exppnInn, exportData.vehicleNumber)
        : {};

      window.postMessage({ type: 'PRODEKLARANT_INVOICE_DATA', payload: { ...exportData, ...localFss } }, '*');
    };

    window.addEventListener('message', handleExtensionRequest);
    return () => {
      window.removeEventListener('message', handleExtensionRequest);
      sessionStorage.removeItem('current_export_invoice');
    };
  }, [form, items, contracts, selectedContractId, invoiceId, clientInn, serviceAgreements]);
}
