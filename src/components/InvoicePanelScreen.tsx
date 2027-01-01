import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  FileText,
  MessageCircle,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import type {
  ABMSDatabase,
  CarryInvoice,
  SaleInvoice,
  SaleReturnInvoice,
} from '../types/abms';
import {
  formatPKR,
  getSaleBalanceDue,
  getSaleGrandTotal,
  getTotalReturnedAmountForInvoice,
  isSaleFullyReturned,
  parseScannedInvoiceCode,
  resolveCarryInvoiceCustomer,
  resolveCarryInvoiceShipment,
} from '../utils/calculations';
import { parseDDMMYYYY } from '../utils/dateUtils';
import { usePopupBackGuard, useUI } from '../utils/i18n';
import {
  downloadBlobFile,
  generateCarryInvoicePdf,
  shareInvoicePdfOnWhatsApp,
} from '../utils/invoicePdf';

import { buildCarryWhatsAppText, PrintableCarryInvoiceSheet } from './CarryInvoiceScreen';

interface InvoicePanelScreenProps {
  db: ABMSDatabase;
  onOpenSaleInvoice: (invoice: SaleInvoice) => void;
  onOpenSaleReturnInvoice?: (saleReturn: SaleReturnInvoice) => void;
  initialOpenCarryInvoiceNo?: string | null;
  onClearInitialCarryInvoice?: () => void;
}

type TypeFilter = 'all' | 'carry' | 'sale' | 'sale_return';
type StatusFilter = 'all' | 'paid' | 'unpaid';

interface UnifiedInvoiceRow {
  key: string;
  kind: 'sale' | 'carry' | 'sale_return';
  id: string;
  invoiceNo: string;
  date: string;
  sortTs: number;
  partyName: string;
  shipmentNo: string;
  amount: number;
  paid: number;
  due: number;
  status: 'Paid' | 'Unpaid';
  returned?: boolean;
  sale?: SaleInvoice;
  carry?: CarryInvoice;
  saleReturn?: SaleReturnInvoice;
}

export const InvoicePanelScreen: React.FC<InvoicePanelScreenProps> = ({
  db,
  onOpenSaleInvoice,
  onOpenSaleReturnInvoice,
  initialOpenCarryInvoiceNo,
  onClearInitialCarryInvoice,
}) => {
  const { language, t } = useUI();
  const isUr = language === 'ur';

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [queryText, setQueryText] = useState('');
  const [scanMessage, setScanMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [selectedCarry, setSelectedCarry] = useState<CarryInvoice | null>(null);
  const [carryPdfBusy, setCarryPdfBusy] = useState(false);
  const scannerRef = useRef<{ stop: () => Promise<void> } | null>(null);

  usePopupBackGuard('invoice_panel_carry_modal', Boolean(selectedCarry), () =>
    setSelectedCarry(null),
  );

  // Company branding (matches CarryInvoiceScreen & InvoiceModal)
  const companyLogoUrl =
    db.settings.showLogoOnInvoice === false ? '' : db.settings.logoUrl || '';
  const companyName = db.settings.companyName || '';
  const phoneParts = useMemo(
    () =>
      (db.settings.phone || '')
        .split('|')
        .map((p) => p.trim())
        .filter(Boolean),
    [db.settings.phone],
  );
  const ownerMobile = phoneParts[0] || '';
  const ptclNumber = phoneParts[1] || '';
  const assignedPersonNumber = phoneParts[2] || '';
  const companyEmail = db.settings.email || '';

  // Cleanup camera on unmount
  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, []);

  const rows = useMemo<UnifiedInvoiceRow[]>(() => {
    const saleReturns = db.saleReturns || [];
    const saleRows: UnifiedInvoiceRow[] = (db.sales || []).map((s) => {
      const returnedAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, saleReturns);
      const grandTotal = getSaleGrandTotal(s);
      const netTotal = Math.max(0, Math.round((grandTotal - returnedAmt) * 100) / 100);
      const paid = Math.max(0, Number(s.paidAmount) || 0);
      const due = getSaleBalanceDue(s, returnedAmt);
      const fullyReturned = isSaleFullyReturned(s, saleReturns);
      const isPaid = !fullyReturned && netTotal > 0 && due <= 0;
      const parsedDate = parseDDMMYYYY(s.date);
      return {
        key: `sale_${s.id}`,
        kind: 'sale',
        id: s.id,
        invoiceNo: s.invoiceNo,
        date: s.date,
        sortTs: parsedDate ? parsedDate.getTime() : 0,
        partyName: s.customerName || '—',
        shipmentNo: '—',
        amount: netTotal,
        paid,
        due,
        status: isPaid ? 'Paid' : 'Unpaid',
        returned: fullyReturned,
        sale: s,
      };
    });

    const carryRows: UnifiedInvoiceRow[] = (db.carryInvoices || []).map((ci) => {
      const liveCust = resolveCarryInvoiceCustomer(ci, db.parties);
      const liveShp = resolveCarryInvoiceShipment(ci, db.shipments || []);
      const amount = Math.max(0, Number(ci.amount) || 0);
      const paid = Math.max(0, Number(ci.paidAmount) || 0);
      const due = Math.max(0, Math.round((amount - paid) * 100) / 100);
      const isPaid = amount > 0 && due <= 0;
      const dateStr = ci.deliveredDate || ci.date;
      const parsedDate = parseDDMMYYYY(dateStr);
      return {
        key: `carry_${ci.id}`,
        kind: 'carry',
        id: ci.id,
        invoiceNo: ci.invoiceNo,
        date: dateStr,
        sortTs: parsedDate ? parsedDate.getTime() : ci.createdAtMs || 0,
        partyName: ci.linkedShipmentPartyName || liveCust.name || ci.customerName || '—',
        shipmentNo: ci.shipmentNumber || liveShp?.shipmentCode || '—',
        amount,
        paid,
        due,
        status: isPaid ? 'Paid' : 'Unpaid',
        carry: ci,
      };
    });

    const saleReturnRows: UnifiedInvoiceRow[] = (db.saleReturns || []).map((sr) => {
      const amount = Math.max(0, Number(sr.totalReturnAmount) || 0);
      const isPaid = Boolean(sr.ledgerCredited);
      const parsedDate = parseDDMMYYYY(sr.date);
      return {
        key: `sr_${sr.id}`,
        kind: 'sale_return',
        id: sr.id,
        invoiceNo: sr.returnNo,
        date: sr.date,
        sortTs: parsedDate ? parsedDate.getTime() : 0,
        partyName: sr.customerName || '—',
        shipmentNo: sr.originalInvoiceNo ? `Ref: ${sr.originalInvoiceNo}` : '—',
        amount,
        paid: isPaid ? amount : 0,
        due: isPaid ? 0 : amount,
        status: isPaid ? 'Paid' : 'Unpaid',
        saleReturn: sr,
      };
    });

    return [...carryRows, ...saleRows, ...saleReturnRows].sort((a, b) => b.sortTs - a.sortTs);
  }, [db.sales, db.saleReturns, db.carryInvoices, db.parties, db.shipments]);

  // Open Carry Invoice modal when redirected from QR deep-link or Dashboard scan
  useEffect(() => {
    if (!initialOpenCarryInvoiceNo) return;
    const match = (db.carryInvoices || []).find(
      (ci) => ci.invoiceNo.trim().toLowerCase() === initialOpenCarryInvoiceNo.trim().toLowerCase(),
    );
    if (match) {
      setSelectedCarry(match);
      setScanMessage({
        kind: 'info',
        text: isUr
          ? `کیری انوائس مل گئی: ${match.invoiceNo}`
          : `Carry Invoice opened: ${match.invoiceNo}`,
      });
    } else {
      setScanMessage({
        kind: 'error',
        text: isUr
          ? `کیری انوائس نہیں ملی: ${initialOpenCarryInvoiceNo}`
          : `Carry Invoice not found: ${initialOpenCarryInvoiceNo}`,
      });
    }
    onClearInitialCarryInvoice?.();
  }, [initialOpenCarryInvoiceNo, db.carryInvoices, isUr, onClearInitialCarryInvoice]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return rows.filter((r) => {
      if (typeFilter !== 'all' && r.kind !== typeFilter) return false;
      if (statusFilter === 'paid' && r.status !== 'Paid') return false;
      if (statusFilter === 'unpaid' && r.status !== 'Unpaid') return false;
      if (!q) return true;
      const typeLabel =
        r.kind === 'carry' ? 'carry invoice' : r.kind === 'sale_return' ? 'sale return invoice' : 'sale invoice';
      return `${r.invoiceNo} ${r.partyName} ${r.shipmentNo} ${r.date} ${r.kind} ${typeLabel}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, typeFilter, statusFilter, queryText]);

  const stats = useMemo(() => {
    const paidCount = filtered.filter((r) => r.status === 'Paid').length;
    const unpaidCount = filtered.length - paidCount;
    const totalAmount = filtered.reduce((sum, r) => sum + r.amount, 0);
    const totalDue = filtered.reduce((sum, r) => sum + r.due, 0);
    return { paidCount, unpaidCount, totalAmount, totalDue };
  }, [filtered]);

  const openRow = (row: UnifiedInvoiceRow) => {
    setScanMessage(null);
    if (row.kind === 'sale' && row.sale) {
      onOpenSaleInvoice(row.sale);
    } else if (row.kind === 'carry' && row.carry) {
      setSelectedCarry(row.carry);
    } else if (row.kind === 'sale_return' && row.saleReturn) {
      onOpenSaleReturnInvoice?.(row.saleReturn);
    }
  };

  const handleOpenByInput = (rawCode: string) => {
    const parsed = parseScannedInvoiceCode(rawCode);
    const target = (parsed.invoiceNo || rawCode).trim().toLowerCase();
    if (!target) return;

    const exact =
      rows.find((r) => {
        if (parsed.kind === 'carry' && r.kind !== 'carry') return false;
        if (parsed.kind === 'sale' && r.kind !== 'sale') return false;
        if (parsed.kind === 'sale_return' && r.kind !== 'sale_return') return false;
        return r.invoiceNo.trim().toLowerCase() === target;
      }) || rows.find((r) => r.invoiceNo.trim().toLowerCase() === target);

    if (!exact) {
      setScanMessage({
        kind: 'error',
        text: isUr
          ? `انوائس نمبر نہیں ملا: ${parsed.invoiceNo || rawCode}`
          : `${t.invoiceNotFound} (${parsed.invoiceNo || rawCode})`,
      });
      return;
    }

    openRow(exact);
    const labelEn =
      exact.kind === 'carry'
        ? 'Carry Invoice'
        : exact.kind === 'sale_return'
        ? 'Sale Return Invoice'
        : 'Sale Invoice';
    const labelUr =
      exact.kind === 'carry'
        ? 'کیری'
        : exact.kind === 'sale_return'
        ? 'واپسی فروخت'
        : 'سیل';
    setScanMessage({
      kind: 'info',
      text: isUr
        ? `انوائس کھل گئی: ${exact.invoiceNo} (${labelUr})`
        : `Opened ${labelEn}: ${exact.invoiceNo}`,
    });
  };

  const handleToggleCamera = async () => {
    if (cameraOpen) {
      if (scannerRef.current) {
        await scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
      setCameraOpen(false);
      return;
    }
    setScanMessage(null);
    setCameraOpen(true);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const qr = new Html5Qrcode('invoice-panel-qr-region');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await qr.stop().catch(() => {});
          scannerRef.current = null;
          setCameraOpen(false);
          setQueryText(parseScannedInvoiceCode(decodedText).invoiceNo || decodedText.trim());
          handleOpenByInput(decodedText);
        },
        () => {},
      );
    } catch {
      setCameraOpen(false);
      setScanMessage({
        kind: 'error',
        text: t.cameraUnavailable,
      });
    }
  };

  const modalPreviewData = useMemo(() => {
    if (!selectedCarry) return null;
    const live = resolveCarryInvoiceCustomer(selectedCarry, db.parties);
    const liveShp = resolveCarryInvoiceShipment(selectedCarry, db.shipments || []);
    const isMultiParty = Boolean(
      selectedCarry.linkedShipmentPartyId ||
        selectedCarry.linkedShipmentPartyName ||
        (liveShp?.shipment?.parties && liveShp.shipment.parties.length > 0),
    );
    const activeShip = (selectedCarry.lineItems || []).filter((i) => i.received !== false);
    const activeAct = (selectedCarry.actualGoodsReceived || []).filter((i) => i.received !== false);
    const activeMan = (selectedCarry.manualEntries || []).filter((i) => i.received !== false);
    const combined = [...activeShip, ...activeAct, ...activeMan];
    const rowsForSheet =
      combined.length > 0
        ? combined.map((r, idx) => ({
            ...r,
            description:
              idx === 0 && liveShp?.detail && !isMultiParty ? liveShp.detail : r.description,
          }))
        : [
            {
              id: `fallback_${selectedCarry.id}`,
              source: 'shipment' as const,
              description:
                !isMultiParty && liveShp?.detail
                  ? liveShp.detail
                  : selectedCarry.shipmentDetail || selectedCarry.note || 'Box / Ball (Packets)',
              boxCount: selectedCarry.boxCount,
              totalWeightKg: selectedCarry.totalWeightKg,
              ratePerKg: selectedCarry.ratePerKg,
              amount: selectedCarry.subTotal ?? selectedCarry.amount,
              invoiceNumber: selectedCarry.linkedInvoiceNo || selectedCarry.invoiceNo,
              received: true,
              locked: false,
            },
          ];
    const paid = Math.max(0, Number(selectedCarry.paidAmount) || 0);
    return {
      invoiceNo: selectedCarry.invoiceNo,
      shipmentNumber: selectedCarry.shipmentNumber || liveShp?.shipmentCode || '',
      linkedShipment: liveShp,
      linkedInvoiceNo: selectedCarry.linkedInvoiceNo || '',
      invoiceMatchedLocked: Boolean(selectedCarry.invoiceMatchedLocked),
      actualInvoiceNo: selectedCarry.actualInvoiceNo || '',
      date: selectedCarry.date,
      deliveredDate: selectedCarry.deliveredDate || selectedCarry.date,
      customerName: selectedCarry.linkedShipmentPartyName || live.name,
      customerPhone: live.phone,
      customerCity: live.party?.city || '',
      via: selectedCarry.via,
      rows: rowsForSheet,
      subTotal: selectedCarry.subTotal ?? selectedCarry.amount,
      cargoFreightCharges: selectedCarry.cargoFreightCharges || 0,
      totalAmount: selectedCarry.amount,
      paidAmount: paid,
      dueAmount: Math.max(0, selectedCarry.amount - paid),
      consignmentServiceName: selectedCarry.consignmentServiceName || '',
      consignmentUan: selectedCarry.consignmentUan || '',
      trackingId: selectedCarry.trackingId || '',
      expectedDeliveryDate: selectedCarry.expectedDeliveryDate || '',
      note: selectedCarry.note || '',
    };
  }, [selectedCarry, db.parties, db.shipments]);

  return (
    <div className="space-y-5">
      {/* Top Bar: Invoice Number Search/Open + QR Scan + Dual Combined Filters */}
      <div className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D4AF37]/50 bg-[#0A1628] text-[#D4AF37]">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                {isUr ? 'انوائسز' : 'Invoices'}
              </h2>
              <p className="text-xs text-slate-400">
                {isUr
                  ? 'تمام کیری، سیل اور واپسی فروخت انوائسز ایک جگہ — نمبر لکھیں یا QR اسکین کریں'
                  : 'All Carry, Sale & Sale Return Invoices in one place — search by Invoice No or scan QR'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggleCamera}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition min-h-[40px] ${
              cameraOpen
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#D4AF37] text-[#0A1628] hover:bg-[#c5a02e]'
            }`}
          >
            {cameraOpen ? <X className="w-4 h-4" /> : <QrCode className="w-4 h-4" />}
            {cameraOpen
              ? isUr
                ? 'کیمرہ بند کریں'
                : 'Stop Scanner'
              : isUr
              ? 'QR اسکین'
              : 'QR Scan'}
          </button>
        </div>

        {/* Invoice No input + Open */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleOpenByInput(queryText);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="ltr"
              value={queryText}
              onChange={(e) => {
                setQueryText(e.target.value);
                if (scanMessage) setScanMessage(null);
              }}
              placeholder={
                isUr
                  ? 'انوائس نمبر لکھیں (مثال: CI-1001، NA-1215 یا SR-1001) یا نام / حوالہ تلاش کریں...'
                  : 'Enter Invoice No (e.g. CI-1001, NA-1215, SR-1001), party name, or ref...'
              }
              aria-label="Invoice number or search"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-9 py-2.5 text-sm text-white placeholder-slate-400 focus:border-[#D4AF37] focus:outline-none min-h-[42px]"
            />
            {queryText && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQueryText('');
                  setScanMessage(null);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-5 py-2.5 text-sm font-bold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A1628] transition min-h-[42px] whitespace-nowrap"
          >
            <Receipt className="w-4 h-4" />
            {isUr ? 'انوائس کھولیں' : 'Open Invoice'}
          </button>
        </form>

        {/* Live Camera QR Scanner Region */}
        {cameraOpen && (
          <div className="rounded-xl border border-[#D4AF37]/50 bg-[#0A1628] p-3 space-y-2 max-w-sm">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
              <Camera className="w-4 h-4" />
              <span>
                {isUr
                  ? 'کیری، سیل یا واپسی فروخت انوائس کا QR کوڈ کیمرے کے سامنے رکھیں'
                  : 'Point camera at a Carry, Sale, or Sale Return Invoice QR code'}
              </span>
            </div>
            <div id="invoice-panel-qr-region" className="w-full overflow-hidden rounded-lg" />
          </div>
        )}

        {scanMessage && (
          <div
            role="status"
            className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
              scanMessage.kind === 'error'
                ? 'border-red-500/50 bg-red-950/50 text-red-200'
                : 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
            }`}
          >
            {scanMessage.text}
          </div>
        )}

        {/* Combined Dual Filters: Type (All | Sale | Carry) + Payment Status (All | Paid | Unpaid) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#243B61]/70">
          <div className="flex flex-wrap items-center gap-3">
            {/* Type Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400">
                {isUr ? 'قسم:' : 'Type:'}
              </span>
              <div className="inline-flex items-center rounded-lg border border-[#243B61] bg-[#0A1628] p-1 gap-0.5">
                {(
                  [
                    { id: 'all', label: isUr ? 'سب' : 'All' },
                    { id: 'carry', label: isUr ? 'کیری' : 'Carry' },
                    { id: 'sale', label: isUr ? 'سیل' : 'Sale' },
                    { id: 'sale_return', label: isUr ? 'واپسی فروخت' : 'Sale Return' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTypeFilter(opt.id)}
                    className={`px-3 py-1 rounded-md text-xs font-bold transition ${
                      typeFilter === opt.id
                        ? 'bg-[#D4AF37] text-[#0A1628]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Payment Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400">
                {isUr ? 'حیثیت:' : 'Status:'}
              </span>
              <div className="inline-flex items-center rounded-lg border border-[#243B61] bg-[#0A1628] p-1 gap-0.5">
                {(
                  [
                    { id: 'all', label: isUr ? 'سب' : 'All' },
                    { id: 'paid', label: isUr ? 'ادا شدہ' : 'Paid' },
                    { id: 'unpaid', label: isUr ? 'غیر ادا شدہ' : 'Unpaid' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`px-3 py-1 rounded-md text-xs font-bold transition ${
                      statusFilter === opt.id
                        ? opt.id === 'paid'
                          ? 'bg-emerald-500 text-[#0A1628]'
                          : opt.id === 'unpaid'
                          ? 'bg-red-500 text-white'
                          : 'bg-[#D4AF37] text-[#0A1628]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Filtered Totals */}
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
            <span className="text-slate-300">
              {isUr ? 'کل:' : 'Shown:'} <strong className="text-white">{filtered.length}</strong>
            </span>
            <span className="text-emerald-300">
              {isUr ? 'ادا:' : 'Paid:'} <strong>{stats.paidCount}</strong>
            </span>
            <span className="text-red-300">
              {isUr ? 'باقی:' : 'Unpaid:'} <strong>{stats.unpaidCount}</strong>
            </span>
            <span className="text-white">
              {isUr ? 'رقم:' : 'Total:'}{' '}
              <strong className="text-[#D4AF37]">{formatPKR(stats.totalAmount)}</strong>
            </span>
            <span className={stats.totalDue > 0 ? 'text-red-300' : 'text-slate-400'}>
              {isUr ? 'وصولی باقی:' : 'Due:'} <strong>{formatPKR(stats.totalDue)}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Unified Compact Table */}
      <div className="no-print rounded-xl border border-[#243B61] bg-[#13233F] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                <th className="py-2.5 px-3 text-start whitespace-nowrap">{isUr ? 'قسم' : 'Type'}</th>
                <th className="py-2.5 px-3 text-start whitespace-nowrap">
                  {isUr ? 'انوائس نمبر' : 'Invoice No'}
                </th>
                <th className="py-2.5 px-3 text-start whitespace-nowrap">{isUr ? 'تاریخ' : 'Date'}</th>
                <th className="py-2.5 px-3 text-start whitespace-nowrap">
                  {isUr ? 'پارٹی / کسٹمر' : 'Party / Customer'}
                </th>
                <th className="py-2.5 px-3 text-start whitespace-nowrap">
                  {isUr ? 'شپمنٹ / حوالہ' : 'Shipment / Ref'}
                </th>
                <th className="py-2.5 px-3 text-end whitespace-nowrap">{isUr ? 'کل رقم' : 'Amount'}</th>
                <th className="py-2.5 px-3 text-end whitespace-nowrap">{isUr ? 'ادا شدہ' : 'Paid'}</th>
                <th className="py-2.5 px-3 text-end whitespace-nowrap">{isUr ? 'باقی' : 'Due'}</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">
                  {isUr ? 'حیثیت' : 'Status'}
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    {isUr
                      ? 'اس فلٹر میں کوئی انوائس موجود نہیں۔'
                      : 'No invoices match the selected filters.'}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr
                    key={row.key}
                    onClick={() => openRow(row)}
                    className="border-b border-[#243B61]/70 hover:bg-[#0A1628]/60 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {row.kind === 'carry' ? (
                        <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold border border-sky-500/40 bg-sky-950/60 text-sky-200">
                          <FileText className="w-3 h-3" />
                          Carry Invoice
                        </span>
                      ) : row.kind === 'sale_return' ? (
                        <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold border border-violet-500/40 bg-violet-950/60 text-violet-200">
                          <RotateCcw className="w-3 h-3" />
                          Sale Return Invoice
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#D4AF37]">
                          <ShoppingCart className="w-3 h-3" />
                          Sale Invoice
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num font-bold text-white whitespace-nowrap">
                      {row.invoiceNo}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-300 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-2.5 px-3 text-slate-100 font-medium max-w-[200px] truncate">
                      {row.partyName}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-300 whitespace-nowrap">
                      {row.shipmentNo}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-end font-mono-num font-bold whitespace-nowrap ${
                        row.kind === 'sale_return' ? 'text-red-400' : 'text-white'
                      }`}
                    >
                      {formatPKR(row.amount)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono-num text-emerald-300 whitespace-nowrap">
                      {formatPKR(row.paid)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-end font-mono-num whitespace-nowrap ${
                        row.due > 0 ? 'text-red-300 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {formatPKR(row.due)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {row.status === 'Paid' ? (
                        <span className="inline-flex items-center rounded px-2 py-0.5 text-[10px] font-bold border border-emerald-500/40 bg-emerald-950/60 text-emerald-300">
                          {isUr ? 'ادا شدہ' : 'Paid'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded px-2 py-0.5 text-[10px] font-bold border border-red-500/40 bg-red-950/60 text-red-300">
                          {isUr ? 'غیر ادا شدہ' : 'Unpaid'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Carry Invoice Preview / Print / WhatsApp Modal (NEVER displays Supplier info) */}
      {selectedCarry && modalPreviewData && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[95] flex items-start justify-center bg-black/80 p-3 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0"
        >
          <div className="w-full max-w-2xl space-y-3 my-auto print:max-w-none print:my-0">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#243B61] bg-[#13233F] px-4 py-2.5">
              <div className="font-mono-num text-sm font-bold text-[#D4AF37]">
                {selectedCarry.invoiceNo}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={carryPdfBusy}
                  onClick={async () => {
                    const msg = buildCarryWhatsAppText(
                      selectedCarry,
                      companyName,
                      db.parties,
                      db.shipments || [],
                      isUr,
                    );
                    setCarryPdfBusy(true);
                    try {
                      const { blob, fileName } = await generateCarryInvoicePdf({
                        invoice: modalPreviewData,
                        companyName,
                        companyLogoUrl,
                        ownerMobile,
                        ptclNumber,
                        assignedPersonNumber,
                        companyEmail,
                      });
                      await shareInvoicePdfOnWhatsApp({
                        pdfBlob: blob,
                        fileName,
                        messageText: msg,
                        title: `Carry Invoice ${selectedCarry.invoiceNo}`,
                      });
                    } catch {
                      const a = document.createElement('a');
                      a.href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
                      a.target = '_blank';
                      a.rel = 'noopener noreferrer';
                      a.click();
                    } finally {
                      setCarryPdfBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-bold text-[#0A1628] hover:opacity-90 disabled:opacity-50"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  disabled={carryPdfBusy}
                  onClick={async () => {
                    setCarryPdfBusy(true);
                    try {
                      const { blob, fileName } = await generateCarryInvoicePdf({
                        invoice: modalPreviewData,
                        companyName,
                        companyLogoUrl,
                        ownerMobile,
                        ptclNumber,
                        assignedPersonNumber,
                        companyEmail,
                      });
                      downloadBlobFile(blob, fileName);
                    } finally {
                      setCarryPdfBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3 py-1.5 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  {carryPdfBusy ? 'PDF...' : 'PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {isUr ? 'پرنٹ' : 'Print'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCarry(null)}
                  className="inline-flex items-center justify-center rounded-lg border border-[#243B61] bg-[#0A1628] p-1.5 text-slate-200 hover:border-[#D4AF37]"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <PrintableCarryInvoiceSheet
              invoice={modalPreviewData}
              companyName={companyName}
              companyLogoUrl={companyLogoUrl}
              ownerMobile={ownerMobile}
              ptclNumber={ptclNumber}
              assignedPersonNumber={assignedPersonNumber}
              companyEmail={companyEmail}
              isUr={isUr}
              isPrintMode
            />
          </div>
        </div>
      )}
    </div>
  );
};
