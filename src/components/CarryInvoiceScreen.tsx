import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Box,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Download,
  Eye,
  FileText,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Phone,
  Plane,
  Plus,
  Printer,
  Search,
  Ship,
  Tag,
  Trash2,
  Truck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  ABMSDatabase,
  CarryInvoice,
  CarryInvoiceItem,
  ConsignmentService,
  FreightMode,
  PartyRecord,
  ShipmentPartyEntry,
  ShipmentRecord,
  UserAccount,
} from '../types/abms';
import QRCode from 'qrcode';
import {
  buildCarryInvoiceQrUrl,
  computeShipmentPartyBoxWeight,
  formatPKR,
  generateNextCarryInvoiceNo,
  generateNextCarryShipmentNo,
  getCarryInvoiceForShipmentParty,
  getShipmentCode,
  resolveCarryInvoiceCustomer,
  resolveCarryInvoiceShipment,
  resolveShipmentPartyItemBoxWeight,
  type ResolvedCarryShipment,
} from '../utils/calculations';
import {
  formatDateDDMMYYYY,
  formatPKTDateTime,
  fromInputDateValue,
  isDateInRange,
  parseDDMMYYYY,
  toInputDateValue,
} from '../utils/dateUtils';
import { usePopupBackGuard, useUI, useUnsavedGuard } from '../utils/i18n';
import {
  downloadBlobFile,
  generateCarryInvoicePdf,
  shareInvoicePdfOnWhatsApp,
} from '../utils/invoicePdf';
import { getConsignmentServices } from '../utils/seedData';

interface CarryInvoiceScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onAddCarryInvoice: (invoice: CarryInvoice) => void;
  onUpdateCarryInvoice: (invoice: CarryInvoice) => void;
  onDeleteCarryInvoice: (id: string) => void;
  onAddCustomer: (customer: PartyRecord) => void;
  onAddConsignmentService: (service: ConsignmentService) => void;
}

function makeItem(source: CarryInvoiceItem['source'], overrides?: Partial<CarryInvoiceItem>): CarryInvoiceItem {
  return {
    id: `ci_item_${source}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    source,
    invoiceNumber: '',
    description: '',
    boxCount: 1,
    totalWeightKg: 0,
    ratePerKg: 0,
    amount: 0,
    received: true,
    locked: false,
    ...overrides,
  };
}

function calcItemAmount(weight: number, rate: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(rate) || weight <= 0 || rate <= 0) return 0;
  return Math.round(weight * rate * 100) / 100;
}

function getInitials(name: string): string {
  const parts = (name || 'C').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'C').slice(0, 2).toUpperCase();
}

function getServiceBadgeColor(name: string): string {
  const n = (name || '').toLowerCase();
  if (n.includes('tcs')) return 'bg-red-600 text-white';
  if (n.includes('leopard')) return 'bg-amber-500 text-slate-950';
  if (n.includes('m&p')) return 'bg-orange-600 text-white';
  if (n.includes('train') || n.includes('rail')) return 'bg-emerald-700 text-white';
  if (n.includes('shalimar')) return 'bg-indigo-700 text-white';
  if (n.includes('daewoo')) return 'bg-sky-600 text-white';
  return 'bg-[#0B42B0] text-white';
}

function formatRs(val: number): string {
  const rounded = Math.round(Number(val) || 0);
  return `Rs. ${rounded.toLocaleString('en-PK')}`;
}

/** Deterministic crisp SVG barcode for invoice number in footer */
const InvoiceBarcode: React.FC<{ value: string }> = ({ value }) => {
  const text = (value || 'INV-0001').toUpperCase();
  const bars = useMemo(() => {
    const out: { x: number; w: number }[] = [];
    let x = 0;
    for (let i = 0; i < text.length * 4 + 8; i++) {
      const code = text.charCodeAt(i % text.length) + i * 17;
      const w = code % 3 === 0 ? 2.4 : 1.2;
      if (i % 2 === 0 || code % 5 === 0) {
        out.push({ x, w });
      }
      x += w + (code % 2 === 0 ? 1.5 : 2.1);
    }
    return { out, width: Math.max(120, x) };
  }, [text]);

  return (
    <div className="flex flex-col items-center">
      <svg
        width={Math.min(180, bars.width)}
        height="26"
        viewBox={`0 0 ${bars.width} 26`}
        className="text-[#0C1E45]"
        aria-hidden="true"
      >
        {bars.out.map((b, idx) => (
          <rect key={idx} x={b.x} y={0} width={b.w} height={26} fill="currentColor" />
        ))}
      </svg>
      <span className="mt-0.5 text-[10px] font-mono-num font-bold tracking-wider text-[#0C1E45]">
        {text}
      </span>
    </div>
  );
};

export interface PrintableCardProps {
  invoice: {
    invoiceNo: string;
    shipmentNumber: string;
    linkedShipment?: ResolvedCarryShipment | null;
    linkedInvoiceNo: string;
    invoiceMatchedLocked: boolean;
    actualInvoiceNo: string;
    date: string;
    deliveredDate: string;
    customerName: string;
    customerPhone: string;
    customerCity?: string;
    via: FreightMode;
    rows: CarryInvoiceItem[];
    subTotal: number;
    cargoFreightCharges: number;
    totalAmount: number;
    paidAmount?: number;
    dueAmount?: number;
    consignmentServiceName: string;
    consignmentUan: string;
    trackingId: string;
    expectedDeliveryDate: string;
    note?: string;
  };
  companyName: string;
  companyLogoUrl: string;
  ownerMobile: string;
  ptclNumber: string;
  assignedPersonNumber: string;
  companyEmail: string;
  isUr?: boolean;
  isPrintMode?: boolean;
}

/** Shared customer-facing WhatsApp message builder (NEVER includes Supplier name, rate, or hisaab) */
export function buildCarryWhatsAppText(
  inv: CarryInvoice,
  companyName: string,
  parties: PartyRecord[],
  shipments: ShipmentRecord[],
  isUr = false,
): string {
  const live = resolveCarryInvoiceCustomer(inv, parties);
  const liveShp = resolveCarryInvoiceShipment(inv, shipments || []);
  const paid = Number(inv.paidAmount) || 0;
  const due = Math.max(0, (Number(inv.amount) || 0) - paid);
  const detailLines = (inv.lineItems || [])
    .filter((li) => li.received !== false && li.description?.trim())
    .map(
      (li) =>
        `- ${li.description} (${li.boxCount || 0} Box, ${li.totalWeightKg} KG × ${formatPKR(
          li.ratePerKg,
        )} = ${formatPKR(li.amount)})`,
    )
    .join('\n');
  const shipCode = inv.shipmentNumber || liveShp?.shipmentCode || '';
  const modeLabel = isUr ? (inv.via === 'By Sea' ? 'بذریعہ سمندر' : 'بذریعہ ہوا') : inv.via;
  return isUr
    ? [
        `*${companyName}* — کیری انوائس`,
        `انوائس نمبر: ${inv.invoiceNo}`,
        shipCode ? `شپمنٹ نمبر: ${shipCode}` : '',
        `تاریخ: ${inv.deliveredDate || inv.date}`,
        `ذریعہ: ${modeLabel}`,
        `پارٹی: ${live.name}${live.phone ? ` (${live.phone})` : ''}`,
        detailLines ? `تفصیل:\n${detailLines}` : '',
        `کل رقم: ${formatPKR(inv.amount)}`,
        `ادا شدہ: ${formatPKR(paid)}`,
        `باقی: ${formatPKR(due)}`,
        inv.consignmentServiceName
          ? `سروس: ${inv.consignmentServiceName}${inv.consignmentUan ? ` (UAN: ${inv.consignmentUan})` : ''}`
          : '',
        inv.trackingId ? `ٹریکنگ آئی ڈی: ${inv.trackingId}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : [
        `*${companyName}* — Carry Invoice`,
        `Invoice No: ${inv.invoiceNo}`,
        shipCode ? `Shipment No: ${shipCode}` : '',
        `Date: ${inv.deliveredDate || inv.date}`,
        `Mode: ${inv.via}`,
        `Party: ${live.name}${live.phone ? ` (${live.phone})` : ''}`,
        detailLines ? `Detail:\n${detailLines}` : '',
        `Total Amount: ${formatPKR(inv.amount)}`,
        `Paid: ${formatPKR(paid)}`,
        `Due: ${formatPKR(due)}`,
        inv.consignmentServiceName
          ? `Service: ${inv.consignmentServiceName}${inv.consignmentUan ? ` (UAN: ${inv.consignmentUan})` : ''}`
          : '',
        inv.trackingId ? `Tracking ID: ${inv.trackingId}` : '',
      ]
        .filter(Boolean)
        .join('\n');
}

/** Exact right-side Print Carry Invoice design matching the reference image */
export const PrintableCarryInvoiceSheet: React.FC<PrintableCardProps> = ({
  invoice,
  companyName,
  companyLogoUrl,
  ownerMobile,
  ptclNumber,
  assignedPersonNumber,
  companyEmail,
  isUr = false,
  isPrintMode = false,
}) => {
  const isSea = invoice.via === 'By Sea';
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const qrPayload = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://abms.local';
    return buildCarryInvoiceQrUrl(origin, {
      invoiceNo: invoice.invoiceNo,
      customerName: invoice.customerName,
      amount: invoice.totalAmount,
      shipmentNumber: invoice.shipmentNumber,
    });
  }, [invoice.invoiceNo, invoice.customerName, invoice.totalAmount, invoice.shipmentNumber]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 112,
      margin: 1,
      color: { dark: '#0C1E45', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrPayload]);

  const displayRows =
    invoice.rows.length > 0
      ? invoice.rows
      : [
          makeItem('shipment', {
            description: 'Box / Ball (Packets)',
            boxCount: 0,
            totalWeightKg: 0,
            ratePerKg: 0,
            amount: 0,
          }),
        ];

  return (
    <div
      className={`abms-print-surface relative overflow-hidden bg-white text-[#0C1E45] ${
        isPrintMode
          ? 'rounded-xl border border-[#DCE4F2] p-5 sm:p-7 shadow-2xl print:rounded-none print:border-0 print:shadow-none print:p-6'
          : 'rounded-2xl border border-[#DCE4F2] p-4 sm:p-6 shadow-[0_10px_30px_-10px_rgba(11,66,176,0.14)]'
      }`}
    >
      {/* Subtle company logo watermark centered behind invoice (updates automatically when logo changes) */}
      {companyLogoUrl && (
        <img
          src={companyLogoUrl}
          alt=""
          aria-hidden="true"
          className="invoice-watermark pointer-events-none select-none absolute inset-0 m-auto h-72 w-72 sm:h-80 sm:w-80 object-contain opacity-[0.08] z-0"
        />
      )}

      <div className="relative z-10 space-y-4">
        {/* TOP HEADER: Company Logo box | LARGE Company Name + smaller Carry Invoice (ONCE) | Large BY SEA / BY AIR badge */}
        <div className="flex items-start justify-between gap-3 border-b border-[#DCE4F2] pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dashed border-[#B7C7E6] bg-[#F7FAFF] p-1 overflow-hidden">
              {companyLogoUrl ? (
                <img
                  src={companyLogoUrl}
                  alt={companyName}
                  className="h-full w-full object-contain rounded-lg"
                />
              ) : (
                <Truck className="w-7 h-7 text-[#0B42B0]" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-tight text-[#0C1E45] leading-tight break-words">
                {companyName}
              </h2>
              <p className="text-xs sm:text-sm font-medium text-[#475569] mt-0.5">
                Carry Invoice
              </p>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-[#475569]">
                {ownerMobile && (
                  <span className="inline-flex items-center gap-1 font-mono-num">
                    <Phone className="w-2.5 h-2.5 text-[#0B42B0]" />
                    {ownerMobile}
                  </span>
                )}
                {ptclNumber && (
                  <span className="inline-flex items-center gap-1 font-mono-num">
                    <Phone className="w-2.5 h-2.5 text-[#0B42B0]" />
                    PTCL: {ptclNumber}
                  </span>
                )}
                {assignedPersonNumber && (
                  <span className="inline-flex items-center gap-1 font-mono-num">
                    <Phone className="w-2.5 h-2.5 text-[#0B42B0]" />
                    {assignedPersonNumber}
                  </span>
                )}
                {companyEmail && (
                  <span className="inline-flex items-center gap-1 font-mono-num">
                    <Mail className="w-2.5 h-2.5 text-[#0B42B0]" />
                    {companyEmail}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Large Royal-Blue BY SEA / BY AIR badge matching reference image */}
          <div className="keep-white-text inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-[#0E56D9] to-[#083593] px-3.5 py-2.5 text-white shadow-md shrink-0">
            {isSea ? (
              <Ship className="w-6 h-6 text-white shrink-0" />
            ) : (
              <Plane className="w-6 h-6 text-white shrink-0" />
            )}
            <span className="text-xs font-extrabold leading-tight tracking-wider text-center whitespace-pre-line text-white">
              {isSea ? 'BY\nSEA' : 'BY\nAIR'}
            </span>
          </div>
        </div>

        {/* 2x2 METADATA GRID: Shipment No | Customer | Invoice No (+ Matched pill) | Delivered Date */}
        <div className="grid grid-cols-2 rounded-xl border border-[#DCE4F2] bg-[#FAFBFD]/75 overflow-hidden text-xs">
          {/* Top Left: Shipment Number */}
          <div className="p-3 border-b border-e border-[#DCE4F2] flex items-start gap-2.5">
            <Truck className="w-4 h-4 text-[#0B42B0] mt-0.5 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-medium text-[#64748B]">Shipment Number</div>
              <div className="font-mono-num font-extrabold text-[#0C1E45] text-xs sm:text-sm truncate">
                {invoice.shipmentNumber || '—'}
              </div>
            </div>
          </div>

          {/* Top Right: Customer + Initials Badge */}
          <div className="p-3 border-b border-[#DCE4F2] flex items-center justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <User className="w-4 h-4 text-[#0B42B0] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-[#64748B]">Customer</div>
                <div className="font-extrabold text-[#0C1E45] text-xs sm:text-sm truncate">
                  {invoice.customerName || 'Select Customer'}
                </div>
                <div className="text-[10px] text-[#64748B] truncate">
                  {[invoice.customerPhone, invoice.customerCity].filter(Boolean).join(' • ') || 'Customer'}
                </div>
              </div>
            </div>
            <div className="keep-white-text flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#6D5DF6] via-[#0B42B0] to-[#0EA5E9] text-[11px] font-extrabold text-white shadow-sm">
              {getInitials(invoice.customerName || 'CU')}
            </div>
          </div>

          {/* Bottom Left: Invoice Number (no "Auto-filled"!) */}
          <div className="p-3 border-e border-[#DCE4F2] flex items-start gap-2.5">
            <FileText className="w-4 h-4 text-[#0B42B0] mt-0.5 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-medium text-[#64748B]">Invoice Number</div>
              <div className="font-mono-num font-extrabold text-[#0C1E45] text-xs sm:text-sm truncate">
                {invoice.linkedInvoiceNo || invoice.invoiceNo}
              </div>
              {invoice.invoiceMatchedLocked && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                  <Check className="w-2.5 h-2.5" />
                  Matched
                </span>
              )}
              {invoice.actualInvoiceNo && invoice.actualInvoiceNo !== invoice.linkedInvoiceNo && (
                <div className="mt-0.5 text-[10px] font-mono-num text-[#475569]">
                  Actual Inv: {invoice.actualInvoiceNo}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Right: Delivered Date */}
          <div className="p-3 flex items-start gap-2.5">
            <Calendar className="w-4 h-4 text-[#0B42B0] mt-0.5 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-medium text-[#64748B]">Delivered Date</div>
              <div className="font-mono-num font-extrabold text-[#0C1E45] text-xs sm:text-sm">
                {invoice.deliveredDate || invoice.date}
              </div>
            </div>
          </div>
        </div>

        {/* Customer Print/PDF never shows internal Supplier name, rate, or hisaab */}

        {/* GOODS DETAIL CARD */}
        <div className="rounded-xl border border-[#DCE4F2] bg-[#FAFBFD]/75 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#DCE4F2] bg-[#F1F5FC]/80 px-3.5 py-2.5">
            <Box className="w-4 h-4 text-[#0B42B0]" />
            <h3 className="text-xs sm:text-sm font-extrabold text-[#0C1E45]">Goods Detail</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-[#DCE4F2] bg-[#F7FAFF]/80 text-[#475569]">
                  <th className="px-3 py-2 text-start font-semibold">Description</th>
                  <th className="px-2 py-2 text-end font-semibold">Box</th>
                  <th className="px-2 py-2 text-end font-semibold">Quantity (KG)</th>
                  <th className="px-2 py-2 text-end font-semibold">Rate / KG (PKR)</th>
                  <th className="px-3 py-2 text-end font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {displayRows.map((row) => (
                  <tr key={row.id} className="border-b border-[#E7EEF8] last:border-b-0">
                    <td className="px-3 py-2.5 max-w-[260px]">
                      <div className="flex items-start gap-2">
                        <Box className="w-4 h-4 text-[#0B42B0] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-bold text-[#0C1E45] leading-snug whitespace-pre-wrap break-words">
                            {row.description || 'Box / Ball (Packets)'}
                          </div>
                          <div className="text-[10px] text-[#64748B]">
                            Box / Ball (Packets)
                            {row.source !== 'shipment' ? ` · ${row.source === 'actual' ? 'Actual' : 'Manual'}` : ''}
                            {row.invoiceNumber ? ` · #${row.invoiceNumber}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-end font-mono-num font-bold text-[#0C1E45]">
                      {row.boxCount}
                    </td>
                    <td className="px-2 py-2.5 text-end font-mono-num font-bold text-[#0C1E45]">
                      {row.totalWeightKg} kg
                    </td>
                    <td className="px-2 py-2.5 text-end font-mono-num font-semibold text-[#0C1E45]">
                      {formatRs(row.ratePerKg)}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono-num font-extrabold text-[#0C1E45]">
                      {formatRs(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Right-aligned Totals Box matching attached image */}
          <div className="border-t border-[#DCE4F2] bg-white/75 px-3.5 py-3 flex justify-end">
            <div className="w-full sm:w-72 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-[#334155]">
                <span className="font-semibold">Sub Total</span>
                <span className="font-mono-num font-extrabold text-[#0C1E45]">
                  {formatRs(invoice.subTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#64748B]">
                <span>Cargo Freight Charges</span>
                <span className="font-mono-num font-semibold">
                  {formatRs(invoice.cargoFreightCharges)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between rounded-lg border border-[#0B42B0]/40 bg-[#EDF3FC] px-3 py-2">
                <span className="font-extrabold text-[#0C1E45]">Total Amount</span>
                <span className="font-mono-num text-base font-extrabold text-[#0C1E45]">
                  {formatRs(invoice.totalAmount)}{' '}
                  <span className="text-[10px] font-bold text-[#0B42B0]">PKR</span>
                </span>
              </div>
              <div className="flex items-center justify-between px-1 text-[#15803D]">
                <span className="font-semibold">Paid</span>
                <span className="font-mono-num font-bold">
                  {formatRs(invoice.paidAmount ?? 0)}
                </span>
              </div>
              <div className="flex items-center justify-between px-1 text-[#B91C1C]">
                <span className="font-bold">Due</span>
                <span className="font-mono-num font-extrabold">
                  {formatRs(
                    invoice.dueAmount ??
                      Math.max(0, (invoice.totalAmount || 0) - (invoice.paidAmount || 0)),
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* CONSIGNMENT SERVICE CARD */}
        <div className="rounded-xl border border-[#DCE4F2] bg-[#FAFBFD]/75 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#DCE4F2] bg-[#F1F5FC]/80 px-3.5 py-2.5">
            <Truck className="w-4 h-4 text-[#0B42B0]" />
            <h3 className="text-xs sm:text-sm font-extrabold text-[#0C1E45]">
              Consignment Service
            </h3>
          </div>
          <div className="p-3.5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`keep-white-text inline-flex h-7 min-w-[42px] items-center justify-center rounded-md px-2 text-[11px] font-extrabold ${getServiceBadgeColor(
                  invoice.consignmentServiceName,
                )}`}
              >
                {(invoice.consignmentServiceName || 'SVC').split(/\s+/)[0].slice(0, 6).toUpperCase()}
              </span>
              <span className="text-sm font-extrabold text-[#0C1E45]">
                {invoice.consignmentServiceName || '—'}
              </span>
            </div>
            <div className="grid grid-cols-2 rounded-lg border border-[#DCE4F2] bg-white/75 text-[11px] overflow-hidden">
              <div className="p-2.5 border-b border-e border-[#DCE4F2]">
                <div className="text-[10px] text-[#64748B]">UAN Number</div>
                <div className="font-mono-num font-bold text-[#0C1E45] mt-0.5">
                  {invoice.consignmentUan || '—'}
                </div>
              </div>
              <div className="p-2.5 border-b border-[#DCE4F2]">
                <div className="text-[10px] text-[#64748B]">Tracking ID</div>
                <div className="font-mono-num font-bold text-[#0C1E45] mt-0.5">
                  {invoice.trackingId || '—'}
                </div>
              </div>
              <div className="p-2.5 col-span-2">
                <div className="text-[10px] text-[#64748B]">Expected Delivery Date</div>
                <div className="font-mono-num font-bold text-[#0C1E45] mt-0.5">
                  {invoice.expectedDeliveryDate || '—'}
                </div>
              </div>
            </div>
            {invoice.note && (
              <div className="text-[11px] text-[#475569] bg-white rounded-lg border border-[#DCE4F2] px-3 py-2">
                <span className="font-bold text-[#0C1E45]">Note:</span> {invoice.note}
              </div>
            )}
          </div>
        </div>

        {/* FOOTER: Mini Company Logo + Name | Barcode | Authorized Signature */}
        <div className="border-t border-[#DCE4F2] pt-3.5 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5">
              {companyLogoUrl ? (
                <img src={companyLogoUrl} alt="" className="h-5 w-5 rounded object-contain" />
              ) : (
                <Truck className="w-4 h-4 text-[#0B42B0]" />
              )}
              <span className="text-[11px] font-extrabold uppercase text-[#0C1E45] truncate">
                {companyName}
              </span>
            </div>
            <div className="inline-flex items-center gap-1 rounded-full bg-[#F1F5FC] border border-[#DCE4F2] px-2.5 py-0.5 text-[10px] font-bold text-[#0B42B0]">
              <CheckCircle2 className="w-3 h-3 text-[#15803D]" />
              Thank You
            </div>
            <p className="text-[9.5px] text-[#64748B]">Note: Please pay this bill in cash.</p>
          </div>

          <div className="flex items-end gap-3">
            {qrDataUrl && (
              <div className="flex flex-col items-center">
                <img
                  src={qrDataUrl}
                  alt={`QR ${invoice.invoiceNo}`}
                  className="h-14 w-14 rounded border border-[#DCE4F2] bg-white p-0.5"
                />
                <span className="mt-0.5 text-[8.5px] font-mono-num font-bold text-[#475569]">
                  {isUr ? 'اسکین کریں' : 'Scan QR'}
                </span>
              </div>
            )}
            <InvoiceBarcode value={invoice.linkedInvoiceNo || invoice.invoiceNo} />
          </div>

          <div className="text-center min-w-[120px]">
            <div className="h-7 border-b border-[#94A3B8]" />
            <span className="text-[10px] font-semibold text-[#475569]">Authorized Signature</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const CarryInvoiceScreen: React.FC<CarryInvoiceScreenProps> = ({
  db,
  currentUser,
  onAddCarryInvoice,
  onUpdateCarryInvoice,
  onDeleteCarryInvoice,
  onAddCustomer,
  onAddConsignmentService,
}) => {
  const { language, t } = useUI();
  const isUr = language === 'ur';
  const isOwner = currentUser.role === 'Owner';
  const today = formatDateDDMMYYYY();

  const existingInvoices = useMemo(() => db.carryInvoices || [], [db.carryInvoices]);
  const customers = useMemo(
    () => db.parties.filter((p) => p.type === 'customer'),
    [db.parties],
  );
  const services = useMemo(
    () => getConsignmentServices(db.consignmentServices),
    [db.consignmentServices],
  );

  // Company branding (auto-updates whenever Owner updates Company Profile)
  const companyLogoUrl =
    db.settings.showLogoOnInvoice === false ? '' : db.settings.logoUrl || '';
  const companyName = db.settings.companyName || '';
  const phoneParts = useMemo(
    () =>
      (db.settings.phone || '')
        .split(/[,|/]/)
        .map((s) => s.trim())
        .filter(Boolean),
    [db.settings.phone],
  );
  const ownerMobile = db.settings.ownerMobile || phoneParts[0] || '';
  const ptclNumber = db.settings.ptclNumber || phoneParts[1] || '';
  const assignedPersonNumber = db.settings.assignedPersonNumber || phoneParts[2] || '';
  const companyEmail = db.settings.email || db.settings.ownerEmail || '';

  const autoShipmentNo = useMemo(
    () => generateNextCarryShipmentNo(existingInvoices),
    [existingInvoices],
  );

  // All Shipments sorted newest first (including old shipments)
  const allShipmentsSorted = useMemo(() => {
    return [...(db.shipments || [])].sort((a, b) => {
      const da = parseDDMMYYYY(a.date)?.getTime() || 0;
      const dbDate = parseDDMMYYYY(b.date)?.getTime() || 0;
      if (dbDate !== da) return dbDate - da;
      return b.id.localeCompare(a.id);
    });
  }, [db.shipments]);

  const availableShipments = useMemo(() => {
    const map = new Map<
      string,
      {
        shipmentNo: string;
        shipmentId?: string;
        mode: FreightMode;
        date: string;
        partyNames: string[];
        boxCount: number;
        weight: number;
        detail: string;
      }
    >();
    map.set(autoShipmentNo, {
      shipmentNo: autoShipmentNo,
      mode: 'By Sea',
      date: today,
      partyNames: [],
      boxCount: 0,
      weight: 0,
      detail: '',
    });
    for (const s of allShipmentsSorted) {
      const code = getShipmentCode(s);
      if (!map.has(code)) {
        map.set(code, {
          shipmentNo: code,
          shipmentId: s.id,
          mode: s.mode || 'By Sea',
          date: s.date,
          partyNames: s.supplier ? [s.supplier] : [],
          boxCount: Number(s.box) || 0,
          weight: Number(s.weight) || 0,
          detail: s.detail || '',
        });
      }
    }
    for (const ci of existingInvoices) {
      if (!ci.shipmentNumber) continue;
      const prev = map.get(ci.shipmentNumber);
      const liveCust = resolveCarryInvoiceCustomer(ci, db.parties).name;
      if (prev) {
        if (liveCust && !prev.partyNames.includes(liveCust)) prev.partyNames.push(liveCust);
      } else {
        map.set(ci.shipmentNumber, {
          shipmentNo: ci.shipmentNumber,
          shipmentId: ci.linkedShipmentId,
          mode: ci.via,
          date: ci.date,
          partyNames: liveCust ? [liveCust] : [],
          boxCount: ci.boxCount,
          weight: ci.totalWeightKg,
          detail: ci.shipmentDetail || '',
        });
      }
    }
    return Array.from(map.values());
  }, [autoShipmentNo, allShipmentsSorted, existingInvoices, db.parties, today]);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [invoiceNo, setInvoiceNo] = useState(() => generateNextCarryInvoiceNo(existingInvoices));
  const [date, setDate] = useState(today);

  // Live Shipment Link state (top "Select Shipment" dropdown)
  const [linkedShipmentId, setLinkedShipmentId] = useState<string>('');
  const [linkedShipmentPartyId, setLinkedShipmentPartyId] = useState<string>('');
  const [linkedShipmentPartyName, setLinkedShipmentPartyName] = useState<string>('');
  const [shipmentSearch, setShipmentSearch] = useState('');
  const [shipmentDropdownOpen, setShipmentDropdownOpen] = useState(false);
  const shipmentDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!shipmentDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (shipmentDropdownRef.current && !shipmentDropdownRef.current.contains(e.target as Node)) {
        setShipmentDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShipmentDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [shipmentDropdownOpen]);

  // Section 1: Shipment Number + BY SEA / BY AIR
  const [shipmentNumber, setShipmentNumber] = useState(() =>
    generateNextCarryShipmentNo(existingInvoices),
  );
  const [via, setVia] = useState<FreightMode>('By Sea');

  // Section 2: Customers / Parties in Shipment + Searchable Select
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);

  // Section 3: Selected Customer Detail (Auto-filled on screen ONLY)
  const [linkedInvoiceNo, setLinkedInvoiceNo] = useState('');
  const [invoiceMatchedLocked, setInvoiceMatchedLocked] = useState(false);
  const [deliveredDate, setDeliveredDate] = useState(today);
  const [lineItems, setLineItems] = useState<CarryInvoiceItem[]>([
    makeItem('shipment', { description: 'Box / Ball (Packets)', boxCount: 1, totalWeightKg: 0, ratePerKg: 0 }),
  ]);

  // Section 4: Actual Goods Received + Manual Entry (always #4!)
  const [actualInvoiceNo, setActualInvoiceNo] = useState('');
  const [actualGoods, setActualGoods] = useState<CarryInvoiceItem[]>([]);
  const [manualEntries, setManualEntries] = useState<CarryInvoiceItem[]>([]);

  // Section 5: Consignment Service
  const [consignmentServiceId, setConsignmentServiceId] = useState(services[0]?.id || '');
  const [consignmentUan, setConsignmentUan] = useState(services[0]?.uanNumber || '');
  const [trackingId, setTrackingId] = useState('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');

  // Freight Charges, Paid Amount & Note
  const [cargoFreightCharges, setCargoFreightCharges] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Modals
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustCity, setNewCustCity] = useState('');
  const [newCustError, setNewCustError] = useState('');

  const [showAddService, setShowAddService] = useState(false);
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcUan, setNewSvcUan] = useState('');
  const [newSvcError, setNewSvcError] = useState('');

  const [previewInvoice, setPreviewInvoice] = useState<CarryInvoice | null>(null);
  const [carryPdfBusy, setCarryPdfBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CarryInvoice | null>(null);

  // Saved list filters
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  usePopupBackGuard('carry_invoice_preview', Boolean(previewInvoice), () => setPreviewInvoice(null));
  usePopupBackGuard('carry_invoice_delete', Boolean(deleteTarget), () => setDeleteTarget(null));
  usePopupBackGuard('carry_invoice_add_customer', showAddCustomer, () => setShowAddCustomer(false));
  usePopupBackGuard('carry_invoice_add_service', showAddService, () => setShowAddService(false));

  const isDirty = Boolean(
    selectedCustomerId ||
      linkedInvoiceNo.trim() ||
      actualGoods.length > 0 ||
      manualEntries.length > 0 ||
      trackingId.trim() ||
      note.trim() ||
      editingId,
  );
  useUnsavedGuard('carry_invoice_form', isDirty);

  const selectedCustomerLive = useMemo(
    () => (selectedCustomerId ? customers.find((c) => c.id === selectedCustomerId) || null : null),
    [customers, selectedCustomerId],
  );

  const activeService = useMemo(
    () => services.find((s) => s.id === consignmentServiceId) || services[0] || null,
    [services, consignmentServiceId],
  );

  const shipmentCustomers = useMemo(() => {
    const names = new Set<string>();
    const ids = new Set<string>();
    for (const ci of existingInvoices) {
      if (ci.shipmentNumber === shipmentNumber) {
        if (ci.customerId) ids.add(ci.customerId);
        if (ci.customerName) names.add(ci.customerName.toLowerCase());
      }
    }
    const shp = availableShipments.find((s) => s.shipmentNo === shipmentNumber);
    if (shp) {
      for (const pn of shp.partyNames) names.add(pn.toLowerCase());
    }
    return customers.filter((c) => ids.has(c.id) || names.has(c.name.toLowerCase()));
  }, [existingInvoices, shipmentNumber, availableShipments, customers]);

  // Live resolution of currently selected Shipment (auto-updates immediately when edited in Shipments screen!)
  const editingTargetInvoice = useMemo(
    () => (editingId ? existingInvoices.find((i) => i.id === editingId) || null : null),
    [editingId, existingInvoices],
  );

  const selectedShipmentLive = useMemo<ShipmentRecord | null>(() => {
    if (!linkedShipmentId) return null;
    return (db.shipments || []).find((s) => s.id === linkedShipmentId) || null;
  }, [db.shipments, linkedShipmentId]);

  const activeResolvedShipment = useMemo<ResolvedCarryShipment | null>(() => {
    if (selectedShipmentLive) {
      return {
        linked: true,
        shipment: selectedShipmentLive,
        shipmentId: selectedShipmentLive.id,
        shipmentCode: getShipmentCode(selectedShipmentLive),
        supplier: selectedShipmentLive.supplier || '',
        date: selectedShipmentLive.date || '',
        mode: selectedShipmentLive.mode || via,
        box: Number(selectedShipmentLive.box) || 0,
        weight: Number(selectedShipmentLive.weight) || 0,
        days: Number(selectedShipmentLive.days) || 0,
        detail: selectedShipmentLive.detail || '',
        rate: Number(selectedShipmentLive.rate) || 0,
        amount: Number(selectedShipmentLive.amount) || 0,
        paid: Number(selectedShipmentLive.paid) || 0,
      };
    }
    if (editingTargetInvoice) {
      return resolveCarryInvoiceShipment(editingTargetInvoice, db.shipments || []);
    }
    return null;
  }, [selectedShipmentLive, editingTargetInvoice, db.shipments, via]);

  const filteredShipmentOptions = useMemo(() => {
    const q = shipmentSearch.trim().toLowerCase();
    if (!q) return allShipmentsSorted;
    return allShipmentsSorted.filter((s) => {
      const partyNames = (s.parties || []).map((p) => p.partyName).join(' ');
      const dashDate = (s.date || '').replace(/\./g, '-');
      return `${getShipmentCode(s)} ${s.shipmentNumber || ''} ${s.supplier || ''} ${s.date || ''} ${dashDate} ${s.detail || ''} ${s.mode || ''} ${partyNames}`
        .toLowerCase()
        .includes(q);
    });
  }, [allShipmentsSorted, shipmentSearch]);

  const matchingCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 25);
    return customers.filter((c) =>
      `${c.name} ${c.phone || ''} ${c.city || ''}`.toLowerCase().includes(q),
    );
  }, [customers, customerSearch]);

  // Selecting a Shipment loads its parties cleanly; NEVER mixes other parties into the invoice
  const handlePickShipmentRecord = (sh: ShipmentRecord) => {
    const code = getShipmentCode(sh);
    setLinkedShipmentId(sh.id);
    setShipmentNumber(code);
    setVia(sh.mode || 'By Sea');
    setShipmentDropdownOpen(false);
    setShipmentSearch('');
    setLinkedShipmentPartyId('');
    setLinkedShipmentPartyName('');
    setFormError('');

    if (sh.parties && sh.parties.length > 0) {
      // Multi-party consignment: clear customer & wait for user to pick ONE party in Section 2
      setSelectedCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setLineItems([
        makeItem('shipment', {
          description: 'Select a party from Section 2',
          boxCount: 0,
          totalWeightKg: 0,
          ratePerKg: 0,
          amount: 0,
          received: true,
        }),
      ]);
      return;
    }

    // Legacy single-detail shipment fallback: fill Box & Weight KG only.
    // Carrier Rate NEVER enters Carry Invoice — user enters Party Rate / KG manually.
    setLineItems([
      makeItem('shipment', {
        description: sh.detail || 'Box / Ball (Packets)',
        boxCount: Number(sh.box) || 0,
        totalWeightKg: Number(sh.weight) || 0,
        qty: Number(sh.weight) || 0,
        ratePerKg: 0,
        amount: 0,
        invoiceNumber: linkedInvoiceNo,
        locked: invoiceMatchedLocked,
        received: true,
      }),
    ]);
  };

  // Selecting a Party inside a multi-party Shipment auto-fills ONLY that party's Box & Weight KG.
  // Party Rate / KG starts at 0 so Carrier Rate NEVER mixes into Carry Invoice!
  const handleSelectShipmentParty = (sh: ShipmentRecord, party: ShipmentPartyEntry) => {
    const existingInv = getCarryInvoiceForShipmentParty(existingInvoices, sh, party);
    if (existingInv && existingInv.id !== editingId) {
      setFormError(`Invoice Ban Gaya - ${existingInv.invoiceNo}`);
      return;
    }
    setLinkedShipmentPartyId(party.id);
    setLinkedShipmentPartyName(party.partyName);
    const matchedCust = customers.find(
      (c) =>
        (party.partyId && c.id === party.partyId) ||
        c.name.trim().toLowerCase() === party.partyName.trim().toLowerCase(),
    );
    setSelectedCustomerId(matchedCust?.id || party.partyId || '');
    setCustomerName(matchedCust?.name || party.partyName);
    setCustomerPhone(matchedCust?.phone || '');
    setCustomerSearch('');
    setCustomerDropdownOpen(false);
    setFormError('');

    const partyItems = (party.items || []).map((it) => {
      const bw = resolveShipmentPartyItemBoxWeight(it);
      return makeItem('shipment', {
        description: it.remarks ? `${it.detail} (${it.remarks})` : it.detail || 'Box / Ball (Packets)',
        boxCount: bw.box || 1,
        totalWeightKg: bw.weightKg,
        qty: bw.weightKg,
        ratePerKg: 0,
        amount: 0,
        remarks: it.remarks,
        itemId: it.itemId,
        sku: it.sku,
        invoiceNumber: linkedInvoiceNo,
        locked: false,
        received: true,
      });
    });

    setLineItems(
      partyItems.length > 0
        ? partyItems
        : [
            makeItem('shipment', {
              description: party.partyName || 'Box / Ball (Packets)',
              boxCount: 1,
              totalWeightKg: 0,
              qty: 0,
              ratePerKg: 0,
              amount: 0,
              received: true,
            }),
          ],
    );
  };

  const handleClearSelectedShipment = () => {
    setLinkedShipmentId('');
    setLinkedShipmentPartyId('');
    setLinkedShipmentPartyName('');
    setShipmentNumber(autoShipmentNo);
    setShipmentDropdownOpen(false);
    setShipmentSearch('');
  };

  const handleSelectShipment = (shpNo: string) => {
    setShipmentNumber(shpNo);
    const matchedRecord = allShipmentsSorted.find((s) => getShipmentCode(s) === shpNo);
    if (matchedRecord) {
      handlePickShipmentRecord(matchedRecord);
      return;
    }
    setLinkedShipmentId('');
    const meta = availableShipments.find((s) => s.shipmentNo === shpNo);
    if (meta && meta.shipmentNo !== autoShipmentNo) {
      setVia(meta.mode);
      if (meta.boxCount > 0 || meta.weight > 0) {
        setLineItems([
          makeItem('shipment', {
            description: meta.detail || 'Box / Ball (Packets)',
            boxCount: meta.boxCount || 1,
            totalWeightKg: meta.weight || 0,
            ratePerKg: 0,
          }),
        ]);
      }
    }
  };

  const handleSelectCustomer = (c: PartyRecord) => {
    setSelectedCustomerId(c.id);
    setCustomerName(c.name);
    setCustomerPhone(c.phone || '');
    setCustomerSearch('');
    setCustomerDropdownOpen(false);
    setFormError('');

    const matchingInv = existingInvoices.find(
      (ci) =>
        ci.shipmentNumber === shipmentNumber &&
        (ci.customerId === c.id || ci.customerName.toLowerCase() === c.name.toLowerCase()),
    );
    const shpMeta = availableShipments.find((s) => s.shipmentNo === shipmentNumber);

    // Keep auto-filled Shipment values intact if a real Shipment is already linked!
    if (selectedShipmentLive && !editingId) {
      setLineItems((prev) => {
        if (prev.length > 0 && (prev[0].totalWeightKg > 0 || prev[0].ratePerKg > 0 || prev[0].description === selectedShipmentLive.detail)) {
          return prev;
        }
        return [
          makeItem('shipment', {
            description: selectedShipmentLive.detail || 'Box / Ball (Packets)',
            boxCount: Number(selectedShipmentLive.box) || 0,
            totalWeightKg: Number(selectedShipmentLive.weight) || 0,
            qty: Number(selectedShipmentLive.weight) || 0,
            ratePerKg: 0,
            amount: 0,
            invoiceNumber: linkedInvoiceNo,
          }),
        ];
      });
      return;
    }

    if (matchingInv && matchingInv.lineItems && matchingInv.lineItems.length > 0 && !editingId) {
      setLineItems(
        matchingInv.lineItems.map((li) => ({
          ...li,
          id: `ci_item_ship_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          received: true,
        })),
      );
      if (matchingInv.linkedInvoiceNo) setLinkedInvoiceNo(matchingInv.linkedInvoiceNo);
    } else if (!editingId) {
      setLineItems([
        makeItem('shipment', {
          description: shpMeta?.detail || 'Box / Ball (Packets)',
          boxCount: shpMeta?.boxCount && shpMeta.boxCount > 0 ? shpMeta.boxCount : 1,
          totalWeightKg: shpMeta?.weight && shpMeta.weight > 0 ? shpMeta.weight : 0,
          ratePerKg: 0,
          invoiceNumber: linkedInvoiceNo,
        }),
      ]);
    }
  };

  const handleCreateNewCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCustName.trim();
    if (!cleanName) {
      setNewCustError(t.customerRequiredError);
      return;
    }
    const created: PartyRecord = {
      id: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      type: 'customer',
      name: cleanName,
      phone: newCustPhone.trim(),
      city: newCustCity.trim(),
      billingAddress: '',
      openingBalance: 0,
    };
    onAddCustomer(created);
    handleSelectCustomer(created);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustCity('');
    setNewCustError('');
    setShowAddCustomer(false);
    setStatusMessage(
      isUr
        ? `نیا گاہک شامل کر کے منتخب کر لیا گیا: ${created.name}`
        : `New customer added and selected: ${created.name}`,
    );
  };

  const handleSelectService = (svcId: string) => {
    setConsignmentServiceId(svcId);
    const svc = services.find((s) => s.id === svcId);
    setConsignmentUan(svc?.uanNumber || '');
  };

  const handleCreateNewService = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newSvcName.trim();
    const cleanUan = newSvcUan.trim();
    if (!cleanName) {
      setNewSvcError(isUr ? 'سروس کا نام لکھیں۔' : 'Service name is required.');
      return;
    }
    const created: ConsignmentService = {
      id: `svc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      uanNumber: cleanUan,
      isDefault: false,
    };
    onAddConsignmentService(created);
    setConsignmentServiceId(created.id);
    setConsignmentUan(created.uanNumber);
    setNewSvcName('');
    setNewSvcUan('');
    setNewSvcError('');
    setShowAddService(false);
  };

  const handleMatchAndLockInvoice = () => {
    const clean = linkedInvoiceNo.trim();
    if (!clean) {
      setFormError(
        isUr ? 'لاک کرنے سے پہلے انوائس نمبر لکھیں۔' : 'Enter an Invoice Number before locking.',
      );
      return;
    }
    setInvoiceMatchedLocked(true);
    setLineItems((prev) => prev.map((item) => ({ ...item, invoiceNumber: clean, locked: true })));
    setFormError('');
  };

  const updateItemList = (
    setter: React.Dispatch<React.SetStateAction<CarryInvoiceItem[]>>,
    id: string,
    patch: Partial<CarryInvoiceItem>,
  ) => {
    setter((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...patch };
        next.amount = calcItemAmount(Number(next.totalWeightKg), Number(next.ratePerKg));
        return next;
      }),
    );
  };

  // Totals (EXCLUDES deselected / Not Received items!)
  const totals = useMemo(() => {
    const activeShipment = lineItems.filter((i) => i.received);
    const activeActual = actualGoods.filter((i) => i.received);
    const activeManual = manualEntries.filter((i) => i.received);
    const allActive = [...activeShipment, ...activeActual, ...activeManual];

    const totalBoxes = allActive.reduce((s, i) => s + (Number(i.boxCount) || 0), 0);
    const totalWeight =
      Math.round(allActive.reduce((s, i) => s + (Number(i.totalWeightKg) || 0), 0) * 100) / 100;
    const subTotal =
      Math.round(allActive.reduce((s, i) => s + (Number(i.amount) || 0), 0) * 100) / 100;
    const freight = Math.max(0, Number(cargoFreightCharges) || 0);
    const grandTotal = Math.round((subTotal + freight) * 100) / 100;
    return {
      allActive,
      totalBoxes,
      totalWeight,
      subTotal,
      freight,
      grandTotal,
      notReceivedCount: lineItems.filter((i) => !i.received).length,
    };
  }, [lineItems, actualGoods, manualEntries, cargoFreightCharges]);

  // Saved invoices filter
  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...existingInvoices]
      .filter((inv) => {
        if (!isDateInRange(inv.date, dateFrom || undefined, dateTo || undefined)) return false;
        if (q) {
          const live = resolveCarryInvoiceCustomer(inv, db.parties);
          const liveShp = resolveCarryInvoiceShipment(inv, db.shipments || []);
          const hay = [
            inv.invoiceNo,
            inv.shipmentNumber || '',
            inv.linkedInvoiceNo || '',
            inv.actualInvoiceNo || '',
            live.name,
            live.phone,
            inv.customerName,
            liveShp?.supplier || '',
            liveShp?.detail || '',
            inv.via,
            inv.consignmentServiceName || '',
            inv.trackingId || '',
            inv.note || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const da = parseDDMMYYYY(a.date)?.getTime() || 0;
        const dbDate = parseDDMMYYYY(b.date)?.getTime() || 0;
        if (dbDate !== da) return dbDate - da;
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
      });
  }, [existingInvoices, db.parties, db.shipments, searchQuery, dateFrom, dateTo]);

  const totalFilteredAmount = useMemo(
    () => filteredInvoices.reduce((s, inv) => s + (Number(inv.amount) || 0), 0),
    [filteredInvoices],
  );
  const totalFilteredWeight = useMemo(
    () => Math.round(filteredInvoices.reduce((s, inv) => s + (Number(inv.totalWeightKg) || 0), 0) * 100) / 100,
    [filteredInvoices],
  );

  const resetForm = (nextList?: CarryInvoice[]) => {
    const list = nextList ?? existingInvoices;
    setEditingId(null);
    setInvoiceNo(generateNextCarryInvoiceNo(list));
    setDate(today);
    setLinkedShipmentId('');
    setLinkedShipmentPartyId('');
    setLinkedShipmentPartyName('');
    setShipmentSearch('');
    setShipmentDropdownOpen(false);
    setShipmentNumber(generateNextCarryShipmentNo(list));
    setVia('By Sea');
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerSearch('');
    setCustomerDropdownOpen(false);
    setLinkedInvoiceNo('');
    setInvoiceMatchedLocked(false);
    setDeliveredDate(today);
    setLineItems([
      makeItem('shipment', { description: 'Box / Ball (Packets)', boxCount: 1, totalWeightKg: 0, ratePerKg: 0 }),
    ]);
    setActualInvoiceNo('');
    setActualGoods([]);
    setManualEntries([]);
    setConsignmentServiceId(services[0]?.id || '');
    setConsignmentUan(services[0]?.uanNumber || '');
    setTrackingId('');
    setExpectedDeliveryDate('');
    setCargoFreightCharges('0');
    setPaidAmount('0');
    setNote('');
    setFormError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setStatusMessage(null);

    const resolvedName =
      selectedCustomerLive?.name || linkedShipmentPartyName.trim() || customerName.trim();
    const resolvedPhone = selectedCustomerLive?.phone || customerPhone.trim();

    if (!editingId) {
      if (!linkedShipmentId && !shipmentNumber.trim()) {
        setFormError('Pehle Shipment Number Dalo, Phir Party Select Karo!');
        return;
      }
      if (selectedShipmentLive?.parties && selectedShipmentLive.parties.length > 0 && !linkedShipmentPartyId && !linkedShipmentPartyName) {
        setFormError('Pehle Shipment Number Dalo, Phir Party Select Karo!');
        return;
      }
      if (!selectedCustomerId && !resolvedName) {
        setFormError('Pehle Shipment Number Dalo, Phir Party Select Karo!');
        return;
      }
      if (selectedShipmentLive && linkedShipmentPartyName) {
        const dup = getCarryInvoiceForShipmentParty(existingInvoices, selectedShipmentLive, {
          id: linkedShipmentPartyId,
          partyName: linkedShipmentPartyName,
        });
        if (dup) {
          setFormError(`Invoice Ban Gaya - ${dup.invoiceNo}`);
          return;
        }
      }
    }

    if (!resolvedName) {
      setFormError('Pehle Shipment Number Dalo, Phir Party Select Karo!');
      return;
    }
    if (totals.totalWeight <= 0) {
      setFormError(t.weightRequiredError);
      return;
    }
    if (totals.subTotal <= 0 && totals.grandTotal <= 0) {
      setFormError(
        isUr
          ? 'براہ کرم کم از کم ایک آئٹم کا ریٹ درج کریں۔'
          : 'Please enter a rate for at least one active item.',
      );
      return;
    }

    const effectiveRate =
      totals.totalWeight > 0 ? Math.round((totals.subTotal / totals.totalWeight) * 100) / 100 : 0;

    const existingTarget = editingId ? existingInvoices.find((i) => i.id === editingId) : null;
    const isMultiPartySelected = Boolean(
      linkedShipmentPartyId ||
        linkedShipmentPartyName ||
        (selectedShipmentLive?.parties && selectedShipmentLive.parties.length > 0),
    );
    const liveDetailForSave = isMultiPartySelected ? '' : activeResolvedShipment?.detail || '';
    const numericPaid = Math.max(0, Number(paidAmount) || 0);

    const saved: CarryInvoice = {
      id: editingId || `carry_inv_${Date.now()}`,
      invoiceNo: invoiceNo.trim() || generateNextCarryInvoiceNo(existingInvoices),
      shipmentNumber:
        activeResolvedShipment?.shipmentCode || shipmentNumber.trim() || autoShipmentNo,
      ...(activeResolvedShipment
        ? {
            linkedShipmentId: activeResolvedShipment.shipmentId || existingTarget?.linkedShipmentId,
            linkedShipmentPartyId: linkedShipmentPartyId || existingTarget?.linkedShipmentPartyId,
            linkedShipmentPartyName:
              linkedShipmentPartyName || existingTarget?.linkedShipmentPartyName || resolvedName,
            shipmentSupplier: activeResolvedShipment.supplier,
            shipmentDate: activeResolvedShipment.date,
            shipmentDays: activeResolvedShipment.days,
            shipmentDetail: activeResolvedShipment.detail,
            shipmentRate: activeResolvedShipment.rate,
            shipmentAmount: activeResolvedShipment.amount,
            shipmentPaid: activeResolvedShipment.paid,
          }
        : {}),
      linkedInvoiceNo: linkedInvoiceNo.trim(),
      invoiceMatchedLocked,
      actualInvoiceNo: actualInvoiceNo.trim(),
      date,
      deliveredDate,
      customerId: selectedCustomerId || existingTarget?.customerId,
      customerName: resolvedName,
      customerPhone: resolvedPhone,
      boxCount: totals.totalBoxes,
      via,
      totalWeightKg: totals.totalWeight,
      ratePerKg: effectiveRate,
      subTotal: totals.subTotal,
      cargoFreightCharges: totals.freight,
      amount: totals.grandTotal,
      paidAmount: numericPaid,
      lineItems: lineItems.map((i, idx) => ({
        ...i,
        description:
          idx === 0 && i.source === 'shipment' && liveDetailForSave
            ? liveDetailForSave
            : i.description,
        qty: i.qty ?? i.totalWeightKg,
        amount: calcItemAmount(i.totalWeightKg, i.ratePerKg),
      })),
      actualGoodsReceived: actualGoods.map((i) => ({
        ...i,
        invoiceNumber: i.invoiceNumber || actualInvoiceNo.trim(),
        amount: calcItemAmount(i.totalWeightKg, i.ratePerKg),
      })),
      manualEntries: manualEntries.map((i) => ({
        ...i,
        amount: calcItemAmount(i.totalWeightKg, i.ratePerKg),
      })),
      consignmentServiceId: activeService?.id || '',
      consignmentServiceName: activeService?.name || '',
      consignmentUan: consignmentUan.trim() || activeService?.uanNumber || '',
      trackingId: trackingId.trim(),
      expectedDeliveryDate,
      note: note.trim(),
      createdAt: existingTarget?.createdAt || formatPKTDateTime(),
      createdAtMs: existingTarget?.createdAtMs || Date.now(),
      createdBy: existingTarget?.createdBy || currentUser.name,
      createdByEmail: existingTarget?.createdByEmail || currentUser.email,
      ...(existingTarget?.stockDeducted ? { stockDeducted: existingTarget.stockDeducted } : {}),
      ...(existingTarget?.deductedItems ? { deductedItems: existingTarget.deductedItems } : {}),
      ...(editingId ? { updatedAt: formatPKTDateTime() } : {}),
    };

    if (editingId && isOwner) {
      onUpdateCarryInvoice(saved);
      setStatusMessage(t.carryInvoiceUpdated);
      resetForm(existingInvoices.map((ci) => (ci.id === saved.id ? saved : ci)));
    } else {
      onAddCarryInvoice(saved);
      setStatusMessage(t.carryInvoiceSaved);
      resetForm([...existingInvoices, saved]);
    }
    setPreviewInvoice(saved);
  };

  const handleStartEdit = (inv: CarryInvoice) => {
    if (!isOwner) return;
    const live = resolveCarryInvoiceCustomer(inv, db.parties);
    const liveShp = resolveCarryInvoiceShipment(inv, db.shipments || []);
    const isMultiParty = Boolean(
      inv.linkedShipmentPartyId ||
        inv.linkedShipmentPartyName ||
        (liveShp?.shipment?.parties && liveShp.shipment.parties.length > 0),
    );
    setEditingId(inv.id);
    setInvoiceNo(inv.invoiceNo);
    setDate(inv.date);
    setLinkedShipmentId(liveShp?.shipmentId || inv.linkedShipmentId || '');
    setLinkedShipmentPartyId(inv.linkedShipmentPartyId || '');
    setLinkedShipmentPartyName(inv.linkedShipmentPartyName || '');
    setShipmentNumber(inv.shipmentNumber || liveShp?.shipmentCode || autoShipmentNo);
    setVia(inv.via);
    setSelectedCustomerId(inv.customerId || live.party?.id || '');
    setCustomerName(live.name);
    setCustomerPhone(live.phone);
    setLinkedInvoiceNo(inv.linkedInvoiceNo || '');
    setInvoiceMatchedLocked(Boolean(inv.invoiceMatchedLocked));
    setDeliveredDate(inv.deliveredDate || inv.date);
    if (inv.lineItems && inv.lineItems.length > 0) {
      setLineItems(
        inv.lineItems.map((li, idx) =>
          !isMultiParty && idx === 0 && li.source === 'shipment' && liveShp?.detail
            ? { ...li, description: liveShp.detail }
            : li,
        ),
      );
    } else {
      setLineItems([
        makeItem('shipment', {
          description: 'Box / Ball (Packets)',
          boxCount: inv.boxCount,
          totalWeightKg: inv.totalWeightKg,
          ratePerKg: inv.ratePerKg,
          amount: inv.subTotal ?? inv.amount,
          invoiceNumber: inv.linkedInvoiceNo || '',
          received: true,
        }),
      ]);
    }
    setActualInvoiceNo(inv.actualInvoiceNo || '');
    setActualGoods(inv.actualGoodsReceived || []);
    setManualEntries(inv.manualEntries || []);
    setConsignmentServiceId(inv.consignmentServiceId || services[0]?.id || '');
    setConsignmentUan(inv.consignmentUan || '');
    setTrackingId(inv.trackingId || '');
    setExpectedDeliveryDate(inv.expectedDeliveryDate || '');
    setCargoFreightCharges(String(inv.cargoFreightCharges || 0));
    setPaidAmount(String(inv.paidAmount || 0));
    setNote(inv.note || '');
    setFormError('');
    setStatusMessage(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // WhatsApp text NEVER includes Supplier name, rate, or hisaab!
  const buildWhatsAppText = (inv: CarryInvoice) =>
    buildCarryWhatsAppText(inv, companyName, db.parties, db.shipments || [], isUr);

  // Live preview object synchronized with the left-side Create Carry Invoice form
  const livePreviewData = useMemo(() => {
    const isMultiParty = Boolean(
      linkedShipmentPartyId ||
        linkedShipmentPartyName ||
        (selectedShipmentLive?.parties && selectedShipmentLive.parties.length > 0),
    );
    const syncedRows = totals.allActive.map((row, idx) =>
      !isMultiParty && idx === 0 && row.source === 'shipment' && activeResolvedShipment?.detail
        ? { ...row, description: activeResolvedShipment.detail }
        : row,
    );
    const numericPaid = Math.max(0, Number(paidAmount) || 0);
    return {
      invoiceNo,
      shipmentNumber: activeResolvedShipment?.shipmentCode || shipmentNumber,
      linkedShipment: activeResolvedShipment,
      linkedInvoiceNo,
      invoiceMatchedLocked,
      actualInvoiceNo,
      date,
      deliveredDate,
      customerName: selectedCustomerLive?.name || linkedShipmentPartyName || customerName,
      customerPhone: selectedCustomerLive?.phone || customerPhone,
      customerCity: selectedCustomerLive?.city || '',
      via,
      rows: syncedRows,
      subTotal: totals.subTotal,
      cargoFreightCharges: totals.freight,
      totalAmount: totals.grandTotal,
      paidAmount: numericPaid,
      dueAmount: Math.max(0, totals.grandTotal - numericPaid),
      consignmentServiceName: activeService?.name || '',
      consignmentUan: consignmentUan || activeService?.uanNumber || '',
      trackingId,
      expectedDeliveryDate,
      note,
    };
  }, [
    invoiceNo,
    shipmentNumber,
    activeResolvedShipment,
    selectedShipmentLive,
    linkedShipmentPartyId,
    linkedShipmentPartyName,
    linkedInvoiceNo,
    invoiceMatchedLocked,
    actualInvoiceNo,
    date,
    deliveredDate,
    selectedCustomerLive,
    customerName,
    customerPhone,
    via,
    totals,
    paidAmount,
    activeService,
    consignmentUan,
    trackingId,
    expectedDeliveryDate,
    note,
  ]);

  // Full-modal print preview object from saved invoice (isolated per party; NEVER mixes other parties!)
  const modalPreviewData = useMemo(() => {
    if (!previewInvoice) return null;
    const live = resolveCarryInvoiceCustomer(previewInvoice, db.parties);
    const liveShp = resolveCarryInvoiceShipment(previewInvoice, db.shipments || []);
    const isMultiParty = Boolean(
      previewInvoice.linkedShipmentPartyId ||
        previewInvoice.linkedShipmentPartyName ||
        (liveShp?.shipment?.parties && liveShp.shipment.parties.length > 0),
    );
    const activeShip = (previewInvoice.lineItems || []).filter((i) => i.received);
    const activeAct = (previewInvoice.actualGoodsReceived || []).filter((i) => i.received);
    const activeMan = (previewInvoice.manualEntries || []).filter((i) => i.received);
    const combined = [...activeShip, ...activeAct, ...activeMan];
    const baseRows =
      combined.length > 0
        ? combined
        : [
            makeItem('shipment', {
              description: !isMultiParty && liveShp?.detail ? liveShp.detail : 'Box / Ball (Packets)',
              boxCount: previewInvoice.boxCount,
              totalWeightKg: previewInvoice.totalWeightKg,
              ratePerKg: previewInvoice.ratePerKg,
              amount: previewInvoice.subTotal ?? previewInvoice.amount,
              invoiceNumber: previewInvoice.linkedInvoiceNo || previewInvoice.invoiceNo,
            }),
          ];
    const rows = baseRows.map((row, idx) =>
      !isMultiParty && idx === 0 && row.source === 'shipment' && liveShp?.detail
        ? { ...row, description: liveShp.detail }
        : row,
    );
    const paid = Math.max(0, Number(previewInvoice.paidAmount) || 0);
    return {
      invoiceNo: previewInvoice.invoiceNo,
      shipmentNumber: previewInvoice.shipmentNumber || liveShp?.shipmentCode || '',
      linkedShipment: liveShp,
      linkedInvoiceNo: previewInvoice.linkedInvoiceNo || '',
      invoiceMatchedLocked: Boolean(previewInvoice.invoiceMatchedLocked),
      actualInvoiceNo: previewInvoice.actualInvoiceNo || '',
      date: previewInvoice.date,
      deliveredDate: previewInvoice.deliveredDate || previewInvoice.date,
      customerName: live.name,
      customerPhone: live.phone,
      customerCity: live.party?.city || '',
      via: previewInvoice.via,
      rows,
      subTotal: previewInvoice.subTotal ?? previewInvoice.amount,
      cargoFreightCharges: previewInvoice.cargoFreightCharges || 0,
      totalAmount: previewInvoice.amount,
      paidAmount: paid,
      dueAmount: Math.max(0, previewInvoice.amount - paid),
      consignmentServiceName: previewInvoice.consignmentServiceName || '',
      consignmentUan: previewInvoice.consignmentUan || '',
      trackingId: previewInvoice.trackingId || '',
      expectedDeliveryDate: previewInvoice.expectedDeliveryDate || '',
      note: previewInvoice.note || '',
    };
  }, [previewInvoice, db.parties, db.shipments]);

  const cardShell =
    'rounded-2xl border border-[#DCE4F2] bg-white p-4 shadow-[0_4px_16px_-6px_rgba(12,30,69,0.08)] text-[#0C1E45]';
  const inputBox =
    'w-full rounded-xl border border-[#D4DFEF] bg-[#F3F6FB] px-3 py-2.5 text-sm font-semibold text-[#0C1E45] placeholder:text-[#94A3B8] focus:border-[#0B42B0] focus:outline-none focus:ring-2 focus:ring-[#0B42B0]/15 min-h-[42px]';
  const numBadge =
    'keep-white-text flex h-7 w-6 shrink-0 items-center justify-center rounded-md bg-[#0B42B0] text-xs font-extrabold text-white shadow-sm';

  return (
    <div className="space-y-5 rounded-2xl bg-[#EEF3FA] p-3 sm:p-5 text-[#0C1E45]">
      {/* VERY TOP OF CARRY INVOICE PAGE: "Select Shipment" searchable wrapping dropdown linked live to Shipments */}
      <div
        ref={shipmentDropdownRef}
        className={`${cardShell} space-y-3 border-2 border-[#0B42B0]/30 bg-gradient-to-r from-white to-[#F5F9FF] print:hidden`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="keep-white-text flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B42B0] text-white shadow-sm">
              <Truck className="w-4 h-4 text-white" />
            </span>
            <div>
              <label
                htmlFor="carry-select-shipment-btn"
                className="block text-sm sm:text-base font-extrabold text-[#0C1E45]"
              >
                {isUr ? 'شپمنٹ منتخب کریں' : 'Select Shipment'}
              </label>
              <p className="text-[11px] text-[#475569]">
                {isUr
                  ? 'سپلائر، تاریخ اور مکمل تفصیل کے ساتھ تمام شپمنٹس'
                  : 'All shipments with Supplier, Date & full Detail — auto-fills Carry Invoice'}
              </p>
            </div>
          </div>
          {activeResolvedShipment && (
            <button
              type="button"
              onClick={handleClearSelectedShipment}
              className="inline-flex items-center gap-1 rounded-lg border border-[#CBD8EC] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#334155] hover:bg-[#F3F6FB]"
            >
              <X className="w-3.5 h-3.5" />
              {isUr ? 'صاف کریں' : 'Clear'}
            </button>
          )}
        </div>

        {/* Custom Wrapping Dropdown Trigger */}
        <div className="relative">
          <button
            id="carry-select-shipment-btn"
            type="button"
            aria-haspopup="listbox"
            aria-expanded={shipmentDropdownOpen}
            onClick={() => setShipmentDropdownOpen((o) => !o)}
            className="w-full rounded-xl border-2 border-[#CBD8EC] bg-white px-3.5 py-3 text-start shadow-sm transition hover:border-[#0B42B0] focus:border-[#0B42B0] focus:outline-none focus:ring-2 focus:ring-[#0B42B0]/15 flex items-start justify-between gap-3"
          >
            {activeResolvedShipment ? (
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="keep-white-text inline-flex items-center gap-1 rounded-md bg-[#0B42B0] px-2 py-0.5 text-[10px] font-extrabold text-white">
                    {activeResolvedShipment.mode === 'By Sea' ? (
                      <Ship className="w-3 h-3 text-white" />
                    ) : (
                      <Plane className="w-3 h-3 text-white" />
                    )}
                    {activeResolvedShipment.mode === 'By Sea' ? 'BY SEA' : 'BY AIR'}
                  </span>
                  <span className="font-extrabold text-[#0C1E45]">
                    {isUr ? 'سپلائر:' : 'Supplier:'}{' '}
                    {activeResolvedShipment.supplier || '—'}
                  </span>
                  <span className="font-mono-num text-[#475569] font-semibold">
                    {activeResolvedShipment.date || '—'}
                  </span>
                  <span className="font-mono-num text-[#0B42B0] font-bold">
                    {activeResolvedShipment.box} Box · {activeResolvedShipment.weight} kg ·{' '}
                    {activeResolvedShipment.days} {isUr ? 'دن' : 'Days'}
                  </span>
                </div>
                <div className="text-xs sm:text-sm font-bold text-[#0C1E45] leading-snug whitespace-pre-wrap break-words">
                  <span className="text-[#475569] font-semibold me-1">
                    {isUr ? 'تفصیل:' : 'Detail:'}
                  </span>
                  {activeResolvedShipment.detail || '—'}
                </div>
              </div>
            ) : (
              <span className="text-sm font-semibold text-[#64748B]">
                {allShipmentsSorted.length > 0
                  ? isUr
                    ? `شپمنٹ منتخب کریں (${allShipmentsSorted.length} شپمنٹس دستیاب)`
                    : `Select Shipment (${allShipmentsSorted.length} available — Supplier + Date + Detail)`
                  : isUr
                  ? 'ابھی کوئی شپمنٹ محفوظ نہیں ہے'
                  : 'No shipments found yet'}
              </span>
            )}
            <ChevronDown
              className={`w-5 h-5 text-[#0B42B0] shrink-0 mt-0.5 transition-transform ${
                shipmentDropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* Dropdown Panel with Search + FULL WRAPPED Detail (NO truncate!) */}
          {shipmentDropdownOpen && (
            <div
              role="listbox"
              aria-label={isUr ? 'شپمنٹ منتخب کریں' : 'Select Shipment'}
              className="mt-1.5 w-full rounded-xl border-2 border-[#0B42B0]/40 bg-white shadow-2xl overflow-hidden z-40"
            >
              <div className="p-2.5 border-b border-[#DCE4F2] bg-[#F5F9FF]">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                  <input
                    type="text"
                    value={shipmentSearch}
                    onChange={(e) => setShipmentSearch(e.target.value)}
                    placeholder={
                      isUr
                        ? 'BS/BA نمبر، سپلائر، تاریخ یا پارٹی تلاش کریں...'
                        : 'Search by BS/BA number, date, party or supplier...'
                    }
                    className="w-full rounded-lg border border-[#CBD8EC] bg-white ps-9 pe-3 py-2 text-xs font-medium text-[#0C1E45] focus:border-[#0B42B0] focus:outline-none"
                    autoFocus
                  />
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#EDF2FA]">
                {filteredShipmentOptions.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#64748B]">
                    {isUr ? 'کوئی شپمنٹ نہیں ملی' : 'No matching shipments found'}
                  </div>
                ) : (
                  filteredShipmentOptions.map((sh) => {
                    const isSelected = linkedShipmentId === sh.id;
                    const code = getShipmentCode(sh);
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handlePickShipmentRecord(sh)}
                        className={`w-full text-start px-3.5 py-3 transition hover:bg-[#EDF3FC] flex items-start justify-between gap-3 ${
                          isSelected ? 'bg-[#E6F0FF] ring-1 ring-inset ring-[#0B42B0]/30' : 'bg-white'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                            <span className="keep-white-text font-mono-num rounded bg-[#0B42B0] px-2 py-0.5 text-[11px] font-extrabold text-white">
                              {code}
                            </span>
                            <span className="font-extrabold text-[#0C1E45]">
                              {isUr ? 'سپلائر:' : 'Supplier:'} {sh.supplier || '—'}
                            </span>
                            <span className="font-mono-num text-[#475569] font-semibold">
                              {sh.date}
                            </span>
                            <span className="rounded bg-[#F1F5FC] border border-[#DCE4F2] px-1.5 py-0.5 text-[10px] font-bold text-[#0B42B0]">
                              {sh.mode}
                            </span>
                            {sh.parties && sh.parties.length > 0 && (
                              <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                {sh.parties.length} {isUr ? 'پارٹیز' : 'Parties'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs sm:text-[13px] font-bold text-[#0C1E45] leading-snug whitespace-pre-wrap break-words">
                            <span className="text-[#475569] font-semibold me-1">
                              {isUr ? 'تفصیل:' : 'Detail:'}
                            </span>
                            {sh.detail}
                          </div>
                        </div>
                        {isSelected && (
                          <span className="keep-white-text flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B42B0] text-white mt-0.5">
                            <Check className="w-3 h-3 text-white" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Auto-filled Linked Shipment Summary Card (full wrapped Detail, NEVER truncated) */}
        {activeResolvedShipment && (
          <div className="rounded-xl border border-[#B7CDEE] bg-[#F2F7FF] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-extrabold text-[#0B42B0]">
                <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                {isOwner ? (
                  <span>
                    {isUr ? 'سپلائر (اندرونی):' : 'Supplier (Internal):'}{' '}
                    <span className="text-[#0C1E45]">{activeResolvedShipment.supplier || '—'}</span>
                  </span>
                ) : (
                  <span className="text-[#0C1E45]">
                    {isUr ? 'شپمنٹ منسلک' : 'Shipment Linked'}
                  </span>
                )}
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#475569]">
                {activeResolvedShipment.shipmentCode} · {activeResolvedShipment.date}
              </span>
            </div>

            <div className="rounded-lg border border-[#DCE4F2] bg-white px-3 py-2 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#64748B] mb-0.5">
                {isUr ? 'تفصیل' : 'Detail'}
              </div>
              <div className="font-bold text-[#0C1E45] leading-relaxed whitespace-pre-wrap break-words">
                {activeResolvedShipment.detail || '—'}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-[#64748B]">Box</div>
                <div className="font-mono-num font-extrabold text-[#0C1E45]">
                  {activeResolvedShipment.box}
                </div>
              </div>
              <div className="rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-[#64748B]">Weight (kg)</div>
                <div className="font-mono-num font-extrabold text-[#0C1E45]">
                  {activeResolvedShipment.weight} kg
                </div>
              </div>
              <div className="rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-[#64748B]">{isUr ? 'دن' : 'Days'}</div>
                <div className="font-mono-num font-extrabold text-[#0C1E45]">
                  {activeResolvedShipment.days}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SIDE-BY-SIDE LAYOUT: LEFT = Create Carry Invoice (1–5) | RIGHT = Live Print Carry Invoice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: CREATE CARRY INVOICE FORM (Sections 1–5 matching attached image) */}
        <form onSubmit={handleSubmit} className="lg:col-span-5 space-y-3.5">
          {/* App Top Bar matching image */}
          <div className={`${cardShell} space-y-3`}>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#475569]">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#DCE4F2] bg-[#F3F6FB] overflow-hidden">
                {companyLogoUrl ? (
                  <img src={companyLogoUrl} alt={companyName} className="h-full w-full object-contain" />
                ) : (
                  <Truck className="w-3.5 h-3.5 text-[#0B42B0]" />
                )}
              </div>
              <span className="truncate text-[#0C1E45]">{companyName}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => resetForm()}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DCE4F2] bg-[#F3F6FB] text-[#0C1E45] hover:bg-[#E6EEF9]"
                  title={isUr ? 'نیا فارم' : 'Reset Form'}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <h1 className="text-lg font-extrabold text-[#0C1E45] truncate">
                  {isUr ? 'کیری انوائس بنائیں' : 'Create Carry Invoice'}
                </h1>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE4F2] bg-[#F3F6FB] text-[#475569]">
                <MoreHorizontal className="w-4 h-4" />
              </span>
            </div>

            {/* SECTION 1: Shipment Number (synced with top Select Shipment) + BY SEA / BY AIR toggle */}
            <div className="space-y-2.5">
              <div className="relative">
                <Truck className="w-4 h-4 text-[#0B42B0] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <select
                  value={shipmentNumber}
                  onChange={(e) => handleSelectShipment(e.target.value)}
                  className={`${inputBox} appearance-none ps-9 pe-8 font-mono-num text-sm font-extrabold`}
                >
                  {availableShipments.map((s) => (
                    <option key={s.shipmentNo} value={s.shipmentNo}>
                      {s.shipmentNo}
                      {s.partyNames[0] ? ` — ${s.partyNames[0]}` : ''}
                      {s.date ? ` (${s.date})` : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 end-3 pointer-events-none" />
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F2FF] px-3 py-1 text-[11px] font-bold text-[#0B42B0]">
                <Check className="w-3.5 h-3.5 text-[#0E56D9]" />
                <span>
                  {isUr
                    ? `شپمنٹ دستیاب • ${shipmentCustomers.length || customers.length} گاہک`
                    : `Shipment found • ${shipmentCustomers.length || customers.length} customers`}
                </span>
              </div>

              {/* Segmented BY SEA / BY AIR toggle directly under Shipment Number */}
              <div className="grid grid-cols-2 rounded-xl border border-[#D4DFEF] bg-[#F3F6FB] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setVia('By Sea')}
                  className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-extrabold transition min-h-[44px] ${
                    via === 'By Sea'
                      ? 'keep-white-text bg-[#0B42B0] text-white shadow-md'
                      : 'bg-transparent text-[#334155] hover:bg-white/70'
                  }`}
                >
                  <Ship className="w-5 h-5" />
                  <span>BY SEA</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVia('By Air')}
                  className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-extrabold transition min-h-[44px] ${
                    via === 'By Air'
                      ? 'keep-white-text bg-[#0B42B0] text-white shadow-md'
                      : 'bg-transparent text-[#334155] hover:bg-white/70'
                  }`}
                >
                  <Plane className="w-5 h-5" />
                  <span>BY AIR</span>
                </button>
              </div>
            </div>
          </div>

          {/* SECTION 2: Customers in Shipment */}
          <div className={`${cardShell} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className={numBadge}>2</span>
                <h2 className="text-sm sm:text-base font-extrabold text-[#0C1E45]">
                  {isUr ? 'اس شپمنٹ کے گاہک' : 'Customers in Shipment'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewCustName(customerSearch.trim());
                  setNewCustPhone('');
                  setNewCustCity('');
                  setNewCustError('');
                  setShowAddCustomer(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#0B42B0]/40 bg-[#EDF3FC] px-2.5 py-1 text-[11px] font-bold text-[#0B42B0] hover:bg-[#DCE8FA]"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {isUr ? 'نیا گاہک شامل کریں' : 'Add New Customer'}
              </button>
            </div>

            {/* Multi-Party Selector inside the selected Shipment Number */}
            {selectedShipmentLive?.parties && selectedShipmentLive.parties.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#CBD8EC] bg-[#F5F9FF] p-3">
                <div className="text-[11px] font-extrabold text-[#0B42B0]">
                  {isUr
                    ? `اس شپمنٹ (${getShipmentCode(selectedShipmentLive)}) کی پارٹیز:`
                    : `Parties in ${getShipmentCode(selectedShipmentLive)}:`}
                </div>
                <div className="space-y-1.5">
                  {selectedShipmentLive.parties.map((party, pIdx) => {
                    const existingInv = getCarryInvoiceForShipmentParty(
                      existingInvoices,
                      selectedShipmentLive,
                      party,
                    );
                    const isLockedByInvoice = Boolean(existingInv && existingInv.id !== editingId);
                    const isPicked =
                      linkedShipmentPartyId === party.id ||
                      (!linkedShipmentPartyId &&
                        linkedShipmentPartyName &&
                        linkedShipmentPartyName.toLowerCase() === party.partyName.toLowerCase());
                    const partyTotals = computeShipmentPartyBoxWeight(party);
                    return (
                      <button
                        key={party.id}
                        type="button"
                        disabled={isLockedByInvoice}
                        onClick={() => handleSelectShipmentParty(selectedShipmentLive, party)}
                        className={`w-full rounded-lg border p-2.5 text-start flex items-center justify-between gap-2 transition ${
                          isLockedByInvoice
                            ? 'border-amber-300 bg-amber-50/70 opacity-75 cursor-not-allowed'
                            : isPicked
                            ? 'border-2 border-[#0B42B0] bg-[#E6F0FF]'
                            : 'border-[#DCE4F2] bg-white hover:border-[#0B42B0]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#0C1E45]">
                            {pIdx + 1}. {party.partyName || '—'}
                          </div>
                          <div className="text-[11px] text-[#64748B] font-mono-num">
                            {partyTotals.totalBox} Box · {partyTotals.totalWeightKg} KG ({party.items.length}{' '}
                            item{party.items.length === 1 ? '' : 's'})
                          </div>
                        </div>
                        {isLockedByInvoice ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800 whitespace-nowrap shrink-0">
                            <Lock className="w-3 h-3" />
                            {`Invoice Ban Gaya - ${existingInv!.invoiceNo}`}
                          </span>
                        ) : isPicked ? (
                          <span className="keep-white-text flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B42B0] text-white">
                            <Check className="w-3 h-3 text-white" />
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#EDF3FC] px-2 py-0.5 text-[10px] font-bold text-[#0B42B0] shrink-0">
                            {isUr ? 'منتخب کریں' : 'Select'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Searchable customer input (NO free-text customer name typing!) */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={customerSearch}
                onFocus={() => setCustomerDropdownOpen(true)}
                onChange={(e) => {
                  setCustomerSearch(e.target.value);
                  setCustomerDropdownOpen(true);
                }}
                placeholder={
                  isUr ? 'گاہک تلاش کریں (نام یا موبائل)' : 'Search Customer by name or mobile...'
                }
                className={`${inputBox} ps-9 text-xs font-medium`}
              />
              {customerDropdownOpen && (
                <div className="mt-1 rounded-xl border border-[#CBD8EC] bg-white shadow-xl max-h-48 overflow-y-auto z-20 relative">
                  {matchingCustomers.length === 0 ? (
                    <div className="p-3 flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span>{isUr ? 'کوئی گاہک نہیں ملا' : 'No matching customer found'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setNewCustName(customerSearch.trim());
                          setShowAddCustomer(true);
                          setCustomerDropdownOpen(false);
                        }}
                        className="font-bold text-[#0B42B0]"
                      >
                        {isUr ? 'نیا گاہک شامل کریں' : 'Add New Customer'}
                      </button>
                    </div>
                  ) : (
                    matchingCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleSelectCustomer(c)}
                        className={`w-full text-start px-3 py-2 text-xs border-b border-[#EDF2FA] hover:bg-[#F3F6FB] flex items-center justify-between gap-2 ${
                          selectedCustomerId === c.id ? 'bg-[#EDF3FC] text-[#0B42B0]' : 'text-[#0C1E45]'
                        }`}
                      >
                        <span className="font-bold">{c.name}</span>
                        <span className="font-mono-num text-[#64748B]">
                          {c.phone || c.city || '—'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Selected Customer Card matching exact reference image */}
            {(selectedCustomerLive || customerName) && (
              <div className="rounded-xl border-2 border-[#0B42B0] bg-[#F7FAFF] p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="keep-white-text flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#6D5DF6] via-[#0B42B0] to-[#0EA5E9] text-sm font-extrabold text-white shadow-sm">
                    {getInitials(selectedCustomerLive?.name || customerName)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#0C1E45] truncate">
                      {selectedCustomerLive?.name || customerName}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-[#64748B] truncate">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>
                        Customer
                        {selectedCustomerLive?.city ? ` • ${selectedCustomerLive.city}` : ''}
                        {(selectedCustomerLive?.phone || customerPhone)
                          ? ` • ${selectedCustomerLive?.phone || customerPhone}`
                          : ''}
                      </span>
                    </div>
                  </div>
                </div>
                <span className="keep-white-text flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B42B0] text-white">
                  <Check className="w-3.5 h-3.5 text-white" />
                </span>
              </div>
            )}

            {/* Quick chips for other customers in this shipment */}
            {shipmentCustomers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {shipmentCustomers
                  .filter((c) => c.id !== selectedCustomerId)
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectCustomer(c)}
                      className="rounded-full border border-[#D4DFEF] bg-[#F3F6FB] px-2.5 py-1 text-[11px] font-semibold text-[#334155] hover:border-[#0B42B0]"
                    >
                      {c.name}
                    </button>
                  ))}
              </div>
            )}
          </div>

          {/* SECTION 3: Selected Customer + Green Matched Pill */}
          <div className={`${cardShell} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className={numBadge}>3</span>
                <h2 className="text-sm sm:text-base font-extrabold text-[#0C1E45]">
                  {isUr ? 'منتخب گاہک' : 'Selected Customer'}
                </h2>
              </div>
              {invoiceMatchedLocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-extrabold text-[#15803D]">
                  <Lock className="w-3 h-3" />
                  Matched
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleMatchAndLockInvoice}
                  className="inline-flex items-center gap-1 rounded-full border border-[#15803D]/40 bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-bold text-[#15803D]"
                >
                  <Lock className="w-3 h-3" />
                  {isUr ? 'میچ اور لاک' : 'Match & Lock'}
                </button>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                {t.invoiceNo}
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  dir="ltr"
                  disabled={invoiceMatchedLocked}
                  value={linkedInvoiceNo}
                  onChange={(e) => setLinkedInvoiceNo(e.target.value)}
                  placeholder="INV-2026-0847"
                  className={`${inputBox} font-mono-num text-base font-extrabold pe-16 disabled:opacity-85`}
                />
                <div className="absolute end-3 flex items-center gap-1.5">
                  <Lock
                    className={`w-4 h-4 ${
                      invoiceMatchedLocked ? 'text-[#0E7490]' : 'text-[#94A3B8]'
                    }`}
                  />
                  {invoiceMatchedLocked && <Check className="w-4 h-4 text-[#15803D]" />}
                </div>
              </div>
              {invoiceMatchedLocked && (
                <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-[#15803D]">
                  <Check className="w-3.5 h-3.5" />
                  {isUr ? 'شپمنٹ سے میچ ہو کر لاک ہو گیا' : 'Matched with shipment'}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                {isUr ? 'ڈیلیوری تاریخ' : 'Delivered Date'}
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <input
                  type="date"
                  value={toInputDateValue(deliveredDate)}
                  onChange={(e) => setDeliveredDate(fromInputDateValue(e.target.value) || today)}
                  className={`${inputBox} ps-9 font-mono-num`}
                />
              </div>
            </div>

            {/* Shipment Goods rows (Box / Ball (Packets), Weight, Rate + Deselect/Not Received!) */}
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-bold text-[#475569]">
                {isUr ? 'وزن اور ریٹ (بکس / بال پیکٹس)' : 'Box / Ball (Packets), Weight & Rate'}
              </div>
              {lineItems.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-2.5 space-y-2 ${
                    item.received
                      ? 'border-[#D4DFEF] bg-[#F8FAFE]'
                      : 'border-red-300 bg-red-50 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.received}
                        onChange={(e) =>
                          updateItemList(setLineItems, item.id, { received: e.target.checked })
                        }
                        className="h-3.5 w-3.5 accent-[#0B42B0]"
                      />
                      <span className={item.received ? 'text-[#0C1E45]' : 'text-red-700 line-through'}>
                        {item.received
                          ? isUr
                            ? 'وصول شدہ (ٹوٹل میں شامل)'
                            : 'Received (Included)'
                          : isUr
                          ? 'غیر منتخب / نہیں ملا'
                          : 'Deselected / Not Received'}
                      </span>
                    </label>
                    {lineItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLineItems((p) => p.filter((x) => x.id !== item.id))}
                        className="text-red-500 p-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-[#64748B] mb-0.5">
                        Box / Ball
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={item.boxCount}
                        onChange={(e) =>
                          updateItemList(setLineItems, item.id, {
                            boxCount: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-lg border border-[#D4DFEF] bg-white px-2 py-1.5 text-xs font-mono-num font-bold text-[#0C1E45]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#64748B] mb-0.5">
                        {isUr ? 'وزن / مقدار (KG)' : 'Weight / Qty (KG)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.totalWeightKg || ''}
                        onChange={(e) => {
                          const w = Number(e.target.value) || 0;
                          updateItemList(setLineItems, item.id, {
                            totalWeightKg: w,
                            qty: w,
                          });
                        }}
                        placeholder="0"
                        className="w-full rounded-lg border border-[#D4DFEF] bg-white px-2 py-1.5 text-xs font-mono-num font-bold text-[#0C1E45]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#0B42B0] mb-0.5">
                        {isUr ? 'پارٹی ریٹ / KG' : 'Party Rate / KG'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.ratePerKg || ''}
                        onChange={(e) =>
                          updateItemList(setLineItems, item.id, {
                            ratePerKg: Number(e.target.value) || 0,
                          })
                        }
                        placeholder="0"
                        className="w-full rounded-lg border-2 border-[#0B42B0]/40 bg-white px-2 py-1.5 text-xs font-mono-num font-bold text-[#0C1E45]"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] px-0.5">
                    <span className="text-[#64748B]">
                      {isUr
                        ? 'پارٹی ریٹ الگ درج کریں (کیریئر ریٹ شامل نہیں)'
                        : 'Party Rate / KG (Carrier Rate alag hai)'}
                    </span>
                    <span className="font-mono-num font-extrabold text-[#0B42B0]">
                      {item.totalWeightKg || 0} KG × {formatRs(item.ratePerKg || 0)} ={' '}
                      {formatRs(item.amount || 0)}
                    </span>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setLineItems((prev) => [
                    ...prev,
                    makeItem('shipment', {
                      description: 'Box / Ball (Packets)',
                      invoiceNumber: linkedInvoiceNo,
                      locked: invoiceMatchedLocked,
                    }),
                  ])
                }
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B42B0]"
              >
                <Plus className="w-3.5 h-3.5" />
                {isUr ? 'مزید شپمنٹ آئٹم' : 'Add Shipment Row'}
              </button>
            </div>
          </div>

          {/* SECTION 4: Actual Goods Received (ALWAYS #4 matching attached image!) */}
          <div className={`${cardShell} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className={numBadge}>4</span>
                <h2 className="text-sm sm:text-base font-extrabold text-[#0C1E45]">
                  {isUr ? 'اصل موصول شدہ سامان' : 'Actual Goods Received'}
                </h2>
              </div>
              <Box className="w-5 h-5 text-[#0B42B0]" />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                {t.invoiceNo}
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 text-[#0B42B0] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <input
                  type="text"
                  dir="ltr"
                  value={actualInvoiceNo}
                  onChange={(e) => setActualInvoiceNo(e.target.value)}
                  placeholder="INV-2026-0847"
                  className={`${inputBox} ps-9 pe-9 font-mono-num`}
                />
                <Lock className="w-4 h-4 text-[#0B42B0] absolute top-1/2 -translate-y-1/2 end-3 pointer-events-none" />
              </div>
            </div>

            {actualGoods.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#D4DFEF] bg-[#F8FAFE] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) =>
                      updateItemList(setActualGoods, item.id, { description: e.target.value })
                    }
                    placeholder="Box / Ball (Packets)"
                    className="flex-1 rounded-lg border border-[#D4DFEF] bg-white px-2 py-1 text-xs font-semibold text-[#0C1E45]"
                  />
                  <button
                    type="button"
                    onClick={() => setActualGoods((p) => p.filter((x) => x.id !== item.id))}
                    className="text-red-500 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#64748B] mb-0.5 flex items-center gap-1">
                      <Box className="w-3 h-3 text-[#0B42B0]" />
                      No. of Box / Ball
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={item.boxCount}
                      onChange={(e) =>
                        updateItemList(setActualGoods, item.id, {
                          boxCount: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded-lg border border-[#D4DFEF] bg-white px-2 py-1.5 text-xs font-mono-num font-bold text-[#0C1E45]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#64748B] mb-0.5">
                      Weight (kg)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.totalWeightKg || ''}
                      onChange={(e) =>
                        updateItemList(setActualGoods, item.id, {
                          totalWeightKg: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded-lg border border-[#D4DFEF] bg-white px-2 py-1.5 text-xs font-mono-num font-bold text-[#0C1E45]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#64748B] mb-0.5 flex items-center gap-1">
                      <Tag className="w-3 h-3 text-[#0B42B0]" />
                      Rate
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.ratePerKg || ''}
                      onChange={(e) =>
                        updateItemList(setActualGoods, item.id, {
                          ratePerKg: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded-lg border border-[#D4DFEF] bg-white px-2 py-1.5 text-xs font-mono-num font-bold text-[#0C1E45]"
                    />
                  </div>
                </div>
              </div>
            ))}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setActualGoods((prev) => [
                    ...prev,
                    makeItem('actual', {
                      invoiceNumber: actualInvoiceNo,
                      description: 'Box / Ball (Packets)',
                    }),
                  ])
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4DFEF] bg-[#F3F6FB] py-2 text-xs font-bold text-[#0B42B0] hover:bg-[#E7EFFB]"
              >
                <Plus className="w-3.5 h-3.5" />
                {isUr ? 'اصل سامان شامل کریں' : 'Add Actual Goods'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setManualEntries((prev) => [
                    ...prev,
                    makeItem('manual', { description: 'Manual Entry — Box / Ball (Packets)' }),
                  ])
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4DFEF] bg-[#F3F6FB] py-2 text-xs font-bold text-[#334155] hover:bg-[#E7EFFB]"
              >
                <Plus className="w-3.5 h-3.5" />
                {isUr ? 'دستی اندراج' : 'Manual Entry'}
              </button>
            </div>

            {manualEntries.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-dashed border-[#0B42B0]/40 bg-[#F3F6FB] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) =>
                      updateItemList(setManualEntries, item.id, { description: e.target.value })
                    }
                    placeholder="Manual Entry description"
                    className="flex-1 rounded-lg border border-[#D4DFEF] bg-white px-2 py-1 text-xs font-semibold text-[#0C1E45]"
                  />
                  <button
                    type="button"
                    onClick={() => setManualEntries((p) => p.filter((x) => x.id !== item.id))}
                    className="text-red-500 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min="0"
                    value={item.boxCount}
                    onChange={(e) =>
                      updateItemList(setManualEntries, item.id, {
                        boxCount: Number(e.target.value) || 0,
                      })
                    }
                    placeholder="Box / Ball"
                    className="rounded-lg border border-[#D4DFEF] bg-white px-2 py-1 text-xs font-mono-num font-bold text-[#0C1E45]"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.totalWeightKg || ''}
                    onChange={(e) =>
                      updateItemList(setManualEntries, item.id, {
                        totalWeightKg: Number(e.target.value) || 0,
                      })
                    }
                    placeholder="Weight (kg)"
                    className="rounded-lg border border-[#D4DFEF] bg-white px-2 py-1 text-xs font-mono-num font-bold text-[#0C1E45]"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.ratePerKg || ''}
                    onChange={(e) =>
                      updateItemList(setManualEntries, item.id, {
                        ratePerKg: Number(e.target.value) || 0,
                      })
                    }
                    placeholder="Rate"
                    className="rounded-lg border border-[#D4DFEF] bg-white px-2 py-1 text-xs font-mono-num font-bold text-[#0C1E45]"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* SECTION 5: Consignment Service */}
          <div className={`${cardShell} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className={numBadge}>5</span>
                <h2 className="text-sm sm:text-base font-extrabold text-[#0C1E45]">
                  {isUr ? 'کنسائنمنٹ سروس' : 'Consignment Service'}
                </h2>
              </div>
              <Truck className="w-5 h-5 text-[#0B42B0]" />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                {isUr ? 'سروس' : 'Service'}
              </label>
              <div className="relative flex items-center">
                <span
                  className={`absolute start-2.5 rounded px-1.5 py-0.5 text-[10px] font-extrabold pointer-events-none ${getServiceBadgeColor(
                    activeService?.name || '',
                  )}`}
                >
                  {(activeService?.name || 'SVC').split(/\s+/)[0].slice(0, 5).toUpperCase()}
                </span>
                <select
                  value={consignmentServiceId}
                  onChange={(e) => handleSelectService(e.target.value)}
                  className={`${inputBox} appearance-none ps-16 pe-8`}
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#475569] absolute end-3 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                UAN Number
              </label>
              <div className="relative flex items-center">
                <Phone className="w-4 h-4 text-[#0B42B0] absolute start-3 pointer-events-none" />
                <input
                  type="text"
                  dir="ltr"
                  value={consignmentUan}
                  onChange={(e) => setConsignmentUan(e.target.value)}
                  className={`${inputBox} ps-9 pe-24 font-mono-num`}
                />
                {/* Screen-only Auto-filled pill (NEVER shown on print invoice!) */}
                <span className="absolute end-2.5 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-extrabold text-[#15803D]">
                  Auto-filled
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Tracking ID
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={trackingId}
                  onChange={(e) => setTrackingId(e.target.value)}
                  placeholder="Enter tracking ID"
                  className={`${inputBox} font-mono-num text-xs`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Expected Delivery Date
                </label>
                <input
                  type="date"
                  value={expectedDeliveryDate ? toInputDateValue(expectedDeliveryDate) : ''}
                  onChange={(e) => setExpectedDeliveryDate(fromInputDateValue(e.target.value))}
                  className={`${inputBox} font-mono-num text-xs`}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setNewSvcName('');
                setNewSvcUan('');
                setNewSvcError('');
                setShowAddService(true);
              }}
              className="w-full rounded-xl border border-[#CBD8EC] bg-white py-2.5 text-xs font-extrabold text-[#0B42B0] hover:bg-[#F3F6FB] transition"
            >
              {isUr ? '+ نئی سروس شامل کریں' : 'Add New Service'}
            </button>
          </div>

          {/* Freight Charges, Note, Total Amount & Generate Carry Invoice CTA */}
          <div className={`${cardShell} space-y-3 bg-gradient-to-b from-white to-[#F1F6FF]`}>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-[#475569] mb-0.5">
                  Cargo Freight
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={cargoFreightCharges}
                  onChange={(e) => setCargoFreightCharges(e.target.value)}
                  className="w-full rounded-lg border border-[#D4DFEF] bg-white px-2 py-1.5 text-xs font-mono-num font-bold text-[#0C1E45]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#15803D] mb-0.5">
                  {isUr ? 'وصول رقم (Paid)' : 'Paid (PKR)'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="w-full rounded-lg border border-emerald-300 bg-white px-2 py-1.5 text-xs font-mono-num font-bold text-[#15803D]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#475569] mb-0.5">
                  {isUr ? 'نوٹ (اختیاری)' : 'Note'}
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg border border-[#D4DFEF] bg-white px-2 py-1.5 text-xs text-[#0C1E45]"
                />
              </div>
            </div>

            <div className="flex items-end justify-between gap-2 pt-1">
              <div>
                <div className="text-xs font-bold text-[#334155]">Total Amount</div>
                <div className="text-[11px] font-bold text-[#B91C1C] font-mono-num">
                  Due: {formatRs(Math.max(0, totals.grandTotal - (Number(paidAmount) || 0)))}
                </div>
              </div>
              <div className="text-end font-mono-num">
                <span className="text-2xl font-extrabold text-[#0C1E45]">
                  {formatRs(totals.grandTotal)}
                </span>{' '}
                <span className="text-xs font-bold text-[#0B42B0]">PKR</span>
              </div>
            </div>

            {formError && <p className="text-xs font-semibold text-red-600">{formError}</p>}
            {statusMessage && <p className="text-xs font-semibold text-emerald-700">{statusMessage}</p>}

            <button
              type="submit"
              className="keep-white-text w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0E56D9] to-[#083593] hover:brightness-110 py-3.5 text-sm font-extrabold text-white shadow-lg transition min-h-[48px]"
            >
              <FileText className="w-4 h-4 text-white" />
              <span>
                {editingId
                  ? isUr
                    ? 'کیری انوائس اپ ڈیٹ کریں'
                    : 'Update Carry Invoice'
                  : isUr
                  ? 'کیری انوائس بنائیں'
                  : 'Generate Carry Invoice'}
              </span>
              <ArrowRight className="w-4 h-4 text-white" />
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => resetForm()}
                className="w-full rounded-xl border border-[#CBD8EC] bg-white py-2 text-xs font-bold text-[#334155]"
              >
                {t.cancel}
              </button>
            )}
          </div>
        </form>

        {/* RIGHT COLUMN: LIVE PRINT CARRY INVOICE PREVIEW (EXACT REFERENCE IMAGE DESIGN!) */}
        <div className="lg:col-span-7 lg:sticky lg:top-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B42B0]">
              {isUr ? 'لائیو پرنٹ انوائس پیش نظارہ' : 'Live Print Invoice Preview'}
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="keep-white-text inline-flex items-center gap-1.5 rounded-lg bg-[#0B42B0] px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[#093590]"
            >
              <Printer className="w-3.5 h-3.5 text-white" />
              {t.printDownloadPdf}
            </button>
          </div>
          <PrintableCarryInvoiceSheet
            invoice={livePreviewData}
            companyName={companyName}
            companyLogoUrl={companyLogoUrl}
            ownerMobile={ownerMobile}
            ptclNumber={ptclNumber}
            assignedPersonNumber={assignedPersonNumber}
            companyEmail={companyEmail}
            isUr={isUr}
          />
        </div>
      </div>

      {/* SAVED CARRY INVOICES TABLE */}
      <div className={`${cardShell} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-extrabold text-[#0C1E45]">
            {isUr ? 'محفوظ شدہ کیری انوائسز' : 'Saved Carry Invoices'} ({filteredInvoices.length})
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-[#DCE4F2] bg-[#F3F6FB] px-3 py-1.5 font-mono-num text-[#0C1E45]">
              {t.totalWeightKg}: <strong>{totalFilteredWeight} kg</strong>
            </span>
            <span className="rounded-lg border border-[#0B42B0]/30 bg-[#EDF3FC] px-3 py-1.5 font-mono-num text-[#0B42B0]">
              {t.totalAmount}: <strong>{formatRs(totalFilteredAmount)}</strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isUr
                  ? 'گاہک، موبائل، شپمنٹ یا دونوں انوائس نمبر سے تلاش کریں'
                  : 'Search customer, phone, shipment, both invoice nos, tracking...'
              }
              className={`${inputBox} ps-9 text-xs`}
            />
          </div>
          <input
            type="date"
            value={dateFrom ? toInputDateValue(dateFrom) : ''}
            onChange={(e) => setDateFrom(fromInputDateValue(e.target.value))}
            className={`${inputBox} font-mono-num text-xs`}
          />
          <input
            type="date"
            value={dateTo ? toInputDateValue(dateTo) : ''}
            onChange={(e) => setDateTo(fromInputDateValue(e.target.value))}
            className={`${inputBox} font-mono-num text-xs`}
          />
        </div>

        {filteredInvoices.length === 0 ? (
          <p className="text-xs text-[#64748B] py-6 text-center">{t.noCarryInvoices}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-[#DCE4F2] bg-[#F3F6FB] text-[#0C1E45]">
                  <th className="py-2.5 px-3 text-start">{t.invoiceNo}</th>
                  <th className="py-2.5 px-3 text-start">{isUr ? 'شپمنٹ نمبر' : 'Shipment No'}</th>
                  <th className="py-2.5 px-3 text-start min-w-[180px]">{isUr ? 'سپلائر / تفصیل' : 'Supplier / Detail'}</th>
                  <th className="py-2.5 px-3 text-start">{t.date}</th>
                  <th className="py-2.5 px-3 text-start">{t.customer}</th>
                  <th className="py-2.5 px-3 text-start">{t.via}</th>
                  <th className="py-2.5 px-3 text-end">Box / Ball (Packets)</th>
                  <th className="py-2.5 px-3 text-end">{t.totalWeightKg}</th>
                  <th className="py-2.5 px-3 text-end">{t.totalAmount}</th>
                  <th className="py-2.5 px-3 text-end">{isUr ? 'عمل' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((inv) => {
                  const live = resolveCarryInvoiceCustomer(inv, db.parties);
                  const liveShp = resolveCarryInvoiceShipment(inv, db.shipments || []);
                  return (
                    <tr key={inv.id} className="border-b border-[#EDF2FA] hover:bg-[#F7FAFF]">
                      <td className="py-2.5 px-3 font-mono-num font-bold text-[#0C1E45]">
                        <div>{inv.invoiceNo}</div>
                        {(inv.linkedInvoiceNo || inv.actualInvoiceNo) && (
                          <div className="text-[10px] text-[#64748B]">
                            {inv.linkedInvoiceNo ? `Ref: ${inv.linkedInvoiceNo}` : ''}
                            {inv.linkedInvoiceNo && inv.actualInvoiceNo ? ' · ' : ''}
                            {inv.actualInvoiceNo ? `Act: ${inv.actualInvoiceNo}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-[#334155]">
                        {inv.shipmentNumber || liveShp?.shipmentCode || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[#0C1E45] max-w-[260px]">
                        {liveShp ? (
                          <div className="space-y-0.5">
                            {liveShp.supplier && (
                              <div className="text-[10px] font-bold text-[#0B42B0]">
                                {liveShp.supplier}
                              </div>
                            )}
                            <div className="text-[11px] font-medium text-[#0C1E45] leading-snug whitespace-pre-wrap break-words">
                              {liveShp.detail || '—'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-[#334155] whitespace-nowrap">{inv.date}</td>
                      <td className="py-2.5 px-3 text-[#0C1E45]">
                        <div className="font-bold">{live.name}</div>
                        {live.phone && (
                          <div className="text-[10px] font-mono-num text-[#64748B]">
                            {live.phone}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="keep-white-text inline-flex items-center gap-1 rounded-md bg-[#0B42B0] px-2 py-0.5 text-[10px] font-extrabold text-white whitespace-nowrap">
                          {inv.via === 'By Sea' ? (
                            <Ship className="w-3 h-3 text-white" />
                          ) : (
                            <Plane className="w-3 h-3 text-white" />
                          )}
                          {inv.via === 'By Sea' ? 'BY SEA' : 'BY AIR'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-num font-semibold text-[#0C1E45]">
                        {inv.boxCount}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-num font-semibold text-[#0C1E45]">
                        {inv.totalWeightKg}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-num font-extrabold text-[#0B42B0] whitespace-nowrap">
                        {formatRs(inv.amount)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewInvoice(inv)}
                            className="rounded-lg border border-[#0B42B0]/40 bg-[#EDF3FC] p-1.5 text-[#0B42B0]"
                            title="Preview / Print"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {isOwner && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartEdit(inv)}
                                className="rounded-lg border border-sky-400/60 bg-sky-50 p-1.5 text-sky-700"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(inv)}
                                className="rounded-lg border border-red-300 bg-red-50 p-1.5 text-red-600"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add New Customer Modal */}
      {showAddCustomer && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreateNewCustomer}
            className="w-full max-w-sm rounded-2xl border border-[#DCE4F2] bg-white p-5 space-y-3 shadow-2xl text-[#0C1E45]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#0B42B0]">
                {isUr ? 'نیا گاہک شامل کریں' : 'Add New Customer'}
              </h3>
              <button type="button" onClick={() => setShowAddCustomer(false)} className="text-[#64748B]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={newCustName}
              onChange={(e) => setNewCustName(e.target.value)}
              placeholder={isUr ? 'گاہک کا نام *' : 'Customer Name *'}
              className={inputBox}
              required
            />
            <input
              type="text"
              dir="ltr"
              value={newCustPhone}
              onChange={(e) => setNewCustPhone(e.target.value)}
              placeholder={isUr ? 'موبائل نمبر' : 'Mobile Number'}
              className={`${inputBox} font-mono-num`}
            />
            <input
              type="text"
              value={newCustCity}
              onChange={(e) => setNewCustCity(e.target.value)}
              placeholder={isUr ? 'شہر' : 'City'}
              className={inputBox}
            />
            {newCustError && <p className="text-xs text-red-600">{newCustError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddCustomer(false)}
                className="rounded-xl border border-[#D4DFEF] px-3 py-2 text-xs font-bold text-[#334155]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="keep-white-text rounded-xl bg-[#0B42B0] px-4 py-2 text-xs font-extrabold text-white"
              >
                {isUr ? 'محفوظ اور منتخب کریں' : 'Save & Select'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add New Consignment Service Modal */}
      {showAddService && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreateNewService}
            className="w-full max-w-sm rounded-2xl border border-[#DCE4F2] bg-white p-5 space-y-3 shadow-2xl text-[#0C1E45]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#0B42B0]">
                {isUr ? 'نئی کنسائنمنٹ سروس شامل کریں' : 'Add New Consignment Service'}
              </h3>
              <button type="button" onClick={() => setShowAddService(false)} className="text-[#64748B]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={newSvcName}
              onChange={(e) => setNewSvcName(e.target.value)}
              placeholder={isUr ? 'سروس کا نام *' : 'Service Name (e.g. Pak Cargo) *'}
              className={inputBox}
              required
            />
            <input
              type="text"
              dir="ltr"
              value={newSvcUan}
              onChange={(e) => setNewSvcUan(e.target.value)}
              placeholder={isUr ? 'UAN نمبر' : 'UAN Number (e.g. 111-000-111)'}
              className={`${inputBox} font-mono-num`}
            />
            {newSvcError && <p className="text-xs text-red-600">{newSvcError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddService(false)}
                className="rounded-xl border border-[#D4DFEF] px-3 py-2 text-xs font-bold text-[#334155]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="keep-white-text rounded-xl bg-[#0B42B0] px-4 py-2 text-xs font-extrabold text-white"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Invoice Full Modal */}
      {previewInvoice && modalPreviewData && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto print:static print:bg-white print:p-0"
        >
          <div className="w-full max-w-2xl space-y-3 my-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE4F2] bg-white px-4 py-2.5 print:hidden">
              <span className="text-xs font-extrabold text-[#0C1E45] font-mono-num">
                {previewInvoice.invoiceNo}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={carryPdfBusy}
                  onClick={async () => {
                    const msg = buildWhatsAppText(previewInvoice);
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
                        title: `Carry Invoice ${previewInvoice.invoiceNo}`,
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
                  className="keep-white-text inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-white" />
                  {t.shareWhatsApp}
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B42B0]/40 bg-[#EDF3FC] px-3 py-1.5 text-xs font-bold text-[#0B42B0] disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  {carryPdfBusy ? 'PDF...' : 'PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="keep-white-text inline-flex items-center gap-1.5 rounded-lg bg-[#0B42B0] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  <Printer className="w-3.5 h-3.5 text-white" />
                  {isUr ? 'پرنٹ' : 'Print'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  className="rounded-lg border border-[#D4DFEF] px-2.5 py-1.5 text-xs text-[#334155]"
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

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-red-300 bg-white p-5 space-y-3 shadow-2xl text-[#0C1E45]">
            <h3 className="text-sm font-extrabold text-red-700">
              {isUr ? 'کیری انوائس حذف کریں؟' : 'Delete Carry Invoice?'}
            </h3>
            <p className="text-xs text-[#334155]">
              {deleteTarget.invoiceNo} —{' '}
              {resolveCarryInvoiceCustomer(deleteTarget, db.parties).name} (
              {formatRs(deleteTarget.amount)})
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-[#D4DFEF] px-3 py-1.5 text-xs font-bold text-[#334155]"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteCarryInvoice(deleteTarget.id);
                  setDeleteTarget(null);
                  setStatusMessage(t.carryInvoiceDeleted);
                }}
                className="keep-white-text rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
              >
                {isUr ? 'حذف کریں' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
