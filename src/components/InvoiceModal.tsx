import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Download, Lock, MessageCircle, Printer, RotateCcw, Truck, X } from 'lucide-react';
import QRCode from 'qrcode';
import type {
  CompanySettings,
  PartyRecord,
  SaleInvoice,
  SaleReturnInvoice,
  UserAccount,
} from '../types/abms';
import {
  buildInvoiceQrUrl,
  canUserCreateSaleReturn,
  canUserDispatch,
  formatPKR,
  getInvoiceReturnSummary,
  resolveInvoiceAddresses,
} from '../utils/calculations';
import { fromInputDateValue, toInputDateValue } from '../utils/dateUtils';
import {
  downloadBlobFile,
  generateSaleInvoicePdf,
  shareInvoicePdfOnWhatsApp,
} from '../utils/invoicePdf';
import { isOwnerWorkspaceSettings } from '../utils/seedData';

interface InvoiceModalProps {
  invoice: SaleInvoice | null;
  companySettings?: CompanySettings;
  currentUser: UserAccount;
  parties?: PartyRecord[];
  saleReturns?: SaleReturnInvoice[];
  onDispatchInvoice?: (invoiceId: string) => { ok: boolean; error?: string };
  onUpdateDeliveryDate?: (invoiceId: string, deliveryDate: string) => { ok: boolean; error?: string };
  onOpenReturnInvoice?: (sr: SaleReturnInvoice) => void;
  onStartSaleReturn?: (invoiceNo: string) => void;
  onClose: () => void;
}

function formatInvoiceWeight(qty: number, unit: string): string {
  if (unit.toUpperCase() === 'KG' && !Number.isInteger(qty)) {
    return `${qty.toFixed(3).replace('.', ',')} kg`;
  }
  return `${qty} ${unit}`;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  invoice,
  companySettings,
  currentUser,
  parties = [],
  saleReturns = [],
  onDispatchInvoice,
  onUpdateDeliveryDate,
  onOpenReturnInvoice,
  onStartSaleReturn,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [deliveryDateInput, setDeliveryDateInput] = useState<string>('');
  const [confirmingDispatch, setConfirmingDispatch] = useState<boolean>(false);
  const [pdfBusy, setPdfBusy] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!invoice) {
      setQrDataUrl('');
      setDeliveryDateInput('');
      setConfirmingDispatch(false);
      setStatusMessage(null);
      return;
    }
    setDeliveryDateInput(invoice.expectedDelivery ? toInputDateValue(invoice.expectedDelivery) : '');
    setConfirmingDispatch(false);
    setStatusMessage(null);
    const qrLink = buildInvoiceQrUrl(window.location.origin, invoice);
    QRCode.toDataURL(qrLink, {
      width: 140,
      margin: 1,
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [invoice]);

  if (!invoice) return null;

  const companyName = companySettings?.companyName || '';
  const companyOwner = companySettings?.ownerName || '';
  const companyAddress = companySettings?.address || '';
  const companyCity = companySettings?.city || '';
  const companyPhone = companySettings?.phone || '';
  const companyEmail = companySettings?.email || '';
  const companyNtnGst = companySettings?.ntnGst || '';
  const companyLogo = companySettings?.logoUrl || '';
  const isOwnerWs = isOwnerWorkspaceSettings(companySettings);

  const canDispatch = canUserDispatch(currentUser);
  const canReturn = canUserCreateSaleReturn(currentUser);
  const canEditDate =
    currentUser.role === 'Owner' || currentUser.permissions.canEdit || canDispatch;

  const returnSummary = getInvoiceReturnSummary(invoice, saleReturns);
  const netGrandTotal = Math.max(0, invoice.grandTotal - returnSummary.totalReturnedAmount);
  const balance = Math.max(0, netGrandTotal - invoice.paidAmount);
  const addr = resolveInvoiceAddresses(invoice, parties);

  const handlePrint = () => {
    window.print();
  };

  const handleSaveDeliveryDate = () => {
    if (!onUpdateDeliveryDate) return;
    const formatted = deliveryDateInput ? fromInputDateValue(deliveryDateInput) : '';
    const res = onUpdateDeliveryDate(invoice.id, formatted);
    if (res.ok) {
      setStatusMessage({
        kind: 'ok',
        text: formatted ? `Delivery Date saved: ${formatted}` : 'Delivery Date cleared.',
      });
    } else {
      setStatusMessage({ kind: 'err', text: res.error || 'Could not update delivery date.' });
    }
  };

  const handleMarkDispatched = () => {
    if (!onDispatchInvoice || !canDispatch || invoice.dispatched) return;
    setConfirmingDispatch(false);
    const res = onDispatchInvoice(invoice.id);
    if (res.ok) {
      setStatusMessage({
        kind: 'ok',
        text: `Invoice ${invoice.invoiceNo} marked as Dispatched. Stock deducted once.`,
      });
    } else {
      setStatusMessage({ kind: 'err', text: res.error || 'Failed to mark invoice dispatched.' });
    }
  };

  const buildPdfFile = () =>
    generateSaleInvoicePdf({
      invoice,
      companyName,
      companyOwner,
      companyAddress,
      companyCity,
      companyPhone,
      companyEmail,
      companyNtnGst,
      companyLogoUrl: companyLogo,
      customerName: addr.customerName,
      customerPhone: addr.customerPhone,
      billingAddress: addr.billingAddress,
      shippingAddress: addr.shippingAddress,
      showShipTo: addr.showShipTo,
      city: addr.city,
      totalReturnedAmount: returnSummary.totalReturnedAmount,
      showOwnerPaymentDetails: isOwnerWs,
    });

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      const { blob, fileName } = await buildPdfFile();
      downloadBlobFile(blob, fileName);
      setStatusMessage({ kind: 'ok', text: `Downloaded ${fileName} with company logo watermark.` });
    } catch {
      setStatusMessage({ kind: 'err', text: 'Could not generate PDF. Try Print / PDF.' });
    } finally {
      setPdfBusy(false);
    }
  };

  const handleWhatsApp = async () => {
    const qrLink = buildInvoiceQrUrl(window.location.origin, invoice);
    const lines = [
      `*${companyName} - Invoice ${invoice.invoiceNo}*`,
      ...(companyPhone ? [`Phone: ${companyPhone}`] : []),
      `Date: ${invoice.date}`,
      `Delivery Date: ${invoice.expectedDelivery || '—'}`,
      `Status: ${invoice.dispatched ? 'Dispatched' : 'Not Dispatched'}`,
      `Bill To: ${addr.customerName}${addr.customerPhone ? ` (${addr.customerPhone})` : ''}${addr.city ? `, ${addr.city}` : ''}`,
      ...(addr.billingAddress ? [`Billing Address: ${addr.billingAddress}`] : []),
      ...(addr.showShipTo ? [`Ship To: ${addr.shippingAddress}`] : []),
      ...invoice.items.map(
        (it, idx) =>
          `${idx + 1}. ${it.detail} | ${formatInvoiceWeight(it.qty, it.unit)} x Rs ${it.ratePkr.toLocaleString('en-PK')} = Rs ${it.amountPkr.toLocaleString('en-PK')}`,
      ),
      `Courier: Rs ${invoice.courierCharges.toLocaleString('en-PK')}`,
      `*Grand Total: Rs ${invoice.grandTotal.toLocaleString('en-PK')}*`,
      ...(returnSummary.totalReturnedAmount > 0
        ? [`Sale Return Credit: -Rs ${returnSummary.totalReturnedAmount.toLocaleString('en-PK')}`]
        : []),
      `Paid: Rs ${invoice.paidAmount.toLocaleString('en-PK')} (${invoice.paymentMethod})`,
      `Balance Due: Rs ${balance.toLocaleString('en-PK')}`,
      `Verify Invoice: ${qrLink}`,
      ...(isOwnerWs
        ? [
            `Easypaisa: 03320001602 - Ahmer Iqbal`,
            `Meezan Bank IBAN: PK54MEZN0016020109874519`,
          ]
        : []),
    ];
    const messageText = lines.join('\n');
    setPdfBusy(true);
    try {
      const { blob, fileName } = await buildPdfFile();
      const mode = await shareInvoicePdfOnWhatsApp({
        pdfBlob: blob,
        fileName,
        messageText,
        title: `Invoice ${invoice.invoiceNo}`,
      });
      if (mode === 'downloaded') {
        setStatusMessage({
          kind: 'ok',
          text: `${fileName} downloaded (with logo watermark). Attach it in WhatsApp.`,
        });
      }
    } catch {
      const anchor = document.createElement('a');
      anchor.href = `https://wa.me/?text=${encodeURIComponent(messageText)}`;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${invoice.invoiceNo}`}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-3 sm:p-6 flex items-start justify-center"
    >
      <div className="w-full max-w-3xl space-y-3">
        {/* Action bar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#243B61] bg-[#13233F] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs sm:text-sm font-semibold text-[#D4AF37]">
              Invoice Preview · {invoice.invoiceNo}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                invoice.dispatched
                  ? 'bg-emerald-900/70 text-emerald-200 border border-emerald-500/40'
                  : 'bg-amber-900/70 text-amber-200 border border-amber-500/40'
              }`}
            >
              {invoice.dispatched ? (
                <>
                  <Lock className="w-3 h-3" /> Dispatched
                </>
              ) : (
                <>
                  <Truck className="w-3 h-3" /> Not Dispatched
                </>
              )}
            </span>
            {returnSummary.isFullyReturned && (
              <span className="rounded border border-sky-500/40 bg-sky-950/70 px-2 py-0.5 text-[11px] font-bold text-sky-200">
                Fully Returned
              </span>
            )}
            {returnSummary.isPartiallyReturned && (
              <span className="rounded border border-sky-500/40 bg-sky-950/70 px-2 py-0.5 text-[11px] font-bold text-sky-200">
                Partially Returned
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[40px]"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
            <button
              type="button"
              disabled={pdfBusy}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3.5 py-2 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 disabled:opacity-50 min-h-[40px]"
            >
              <Download className="w-4 h-4" />
              {pdfBusy ? 'PDF...' : 'PDF'}
            </button>
            <button
              type="button"
              disabled={pdfBusy}
              onClick={handleWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/70 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/70 disabled:opacity-50 min-h-[40px]"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[40px]"
            >
              <X className="w-4 h-4" />
              Close
            </button>
          </div>
        </div>

        {/* Delivery Date & Dispatch Controls (hidden on print) */}
        <div className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Delivery Date Control */}
            <div className="space-y-1.5">
              <label
                htmlFor="invoice-delivery-date"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37]"
              >
                <Calendar className="w-3.5 h-3.5" />
                Delivery Date: {invoice.expectedDelivery || 'Not Set'}
              </label>
              {canEditDate && onUpdateDeliveryDate ? (
                <div className="flex items-center gap-2">
                  <input
                    id="invoice-delivery-date"
                    type="date"
                    value={deliveryDateInput}
                    onChange={(e) => setDeliveryDateInput(e.target.value)}
                    className="flex-1 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-1.5 text-xs text-white min-h-[38px]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveDeliveryDate}
                    className="rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[38px] whitespace-nowrap"
                  >
                    Save Date
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-300">
                  {invoice.expectedDelivery || 'Not set'} (View only)
                </p>
              )}
            </div>

            {/* Dispatch Status Control (Irreversible) */}
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37]">
                <Truck className="w-3.5 h-3.5" />
                Dispatch Status
              </p>
              {invoice.dispatched ? (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200 space-y-0.5">
                  <p className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Dispatched (Locked — Cannot be reverted)
                  </p>
                  <p className="text-[11px] text-emerald-300/90">
                    By: {invoice.dispatchedBy || 'Owner'}
                    {invoice.dispatchedByEmail ? ` (${invoice.dispatchedByEmail})` : ''}
                  </p>
                  <p className="text-[11px] text-emerald-300/90">
                    Date &amp; Time: {invoice.dispatchedAt || invoice.updatedAt || '—'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2">
                  <div className="text-xs text-amber-200">
                    <p className="font-bold">Not Dispatched</p>
                    <p className="text-[11px] text-amber-200/80">
                      Stock is reserved, not yet deducted.
                    </p>
                  </div>
                  {canDispatch && onDispatchInvoice ? (
                    confirmingDispatch ? (
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full sm:w-auto">
                        <span className="text-[11px] text-amber-100">
                          Deduct stock once &amp; lock permanently?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleMarkDispatched}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-emerald-400 min-h-[34px] whitespace-nowrap"
                          >
                            Confirm Dispatch
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingDispatch(false)}
                            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-1.5 text-xs text-slate-200 hover:border-[#D4AF37] min-h-[34px]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingDispatch(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-[#0A1628] hover:bg-emerald-400 min-h-[38px] whitespace-nowrap"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        Mark as Dispatched
                      </button>
                    )
                  ) : (
                    <span className="text-[11px] text-slate-300">
                      Requires &quot;Can Dispatch Invoices&quot; permission
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {statusMessage && (
            <p
              role={statusMessage.kind === 'err' ? 'alert' : 'status'}
              className={`rounded-lg px-3 py-2 text-xs ${
                statusMessage.kind === 'ok'
                  ? 'border border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                  : 'border border-red-500/40 bg-red-950/60 text-red-200'
              }`}
            >
              {statusMessage.text}
            </p>
          )}
        </div>

        {/* White paper serif invoice */}
        <div className="abms-print-surface relative overflow-hidden font-invoice-serif bg-white text-black rounded-lg shadow-2xl p-6 sm:p-10 border border-slate-300">
          {/* Subtle centered company logo watermark behind invoice content */}
          {companyLogo && (
            <img
              src={companyLogo}
              alt=""
              aria-hidden="true"
              className="invoice-watermark pointer-events-none select-none absolute inset-0 m-auto h-72 w-72 sm:h-80 sm:w-80 object-contain opacity-[0.08] z-0"
            />
          )}
          <div className="relative z-10">
          {/* Header: Logo + Company Profile + Top right QR */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b-2 border-black pb-4">
            <div className="flex items-start gap-4 min-w-0">
              {companyLogo && (
                <img
                  src={companyLogo}
                  alt={companyName}
                  className="h-16 sm:h-20 w-auto max-w-[130px] object-contain shrink-0"
                />
              )}
              <div className="min-w-0">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-black">
                  {companyName}
                </h2>
                {companyOwner && (
                  <p className="mt-0.5 text-sm font-semibold text-neutral-800">
                    {companyOwner}
                  </p>
                )}
                {companyAddress && (
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-700 max-w-md whitespace-pre-line">
                    {companyAddress}
                    {companyCity && !companyAddress.toLowerCase().includes(companyCity.toLowerCase())
                      ? `, ${companyCity}`
                      : ''}
                  </p>
                )}
                {companyPhone && (
                  <p className="mt-1 text-xs font-semibold text-neutral-900">
                    Phones: {companyPhone}
                  </p>
                )}
                {(companyEmail || companyNtnGst) && (
                  <p className="mt-0.5 text-[11px] text-neutral-700">
                    {companyEmail ? `Email: ${companyEmail}` : ''}
                    {companyEmail && companyNtnGst ? ' · ' : ''}
                    {companyNtnGst ? `NTN/GST: ${companyNtnGst}` : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col items-center shrink-0 border border-neutral-300 p-2 rounded bg-white self-start">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR code for invoice ${invoice.invoiceNo}`}
                  className="w-24 h-24 object-contain"
                />
              ) : (
                <div className="w-24 h-24 flex items-center justify-center text-[10px] text-neutral-500 border border-neutral-200">
                  QR Loading
                </div>
              )}
              <div className="mt-1 text-xs font-bold tracking-wide text-black">
                {invoice.invoiceNo}
              </div>
            </div>
          </div>

          {/* Invoice, Bill To, Conditional Ship To & Courier Details */}
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-b border-neutral-300 pb-4">
            <div className="space-y-1.5">
              <p>
                <strong>Date:</strong> {invoice.date}
              </p>
              <p>
                <strong>Invoice No:</strong> {invoice.invoiceNo}
              </p>
              <div className="pt-1">
                <p className="font-bold uppercase tracking-wide text-black">Bill To:</p>
                <p className="font-semibold text-black">{addr.customerName}</p>
                {addr.customerPhone && (
                  <p>
                    <strong>Phone:</strong> {addr.customerPhone}
                  </p>
                )}
                {addr.billingAddress && (
                  <p className="whitespace-pre-line">{addr.billingAddress}</p>
                )}
                <p>
                  <strong>City:</strong> {addr.city || '—'}
                </p>
              </div>
              {addr.showShipTo && (
                <div className="pt-1 border-t border-neutral-200">
                  <p className="font-bold uppercase tracking-wide text-black">Ship To:</p>
                  <p className="whitespace-pre-line">{addr.shippingAddress}</p>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <p>
                <strong>Courier:</strong> Leopards Courier Service (Pvt) Ltd
              </p>
              <p>
                <strong>UAN:</strong> 111-300-786
              </p>
              <p>
                <strong>Consignment #:</strong> {invoice.consignmentNo || '—'}
              </p>
              <p>
                <strong>Delivery Date:</strong> {invoice.expectedDelivery || '—'}
              </p>
              <p>
                <strong>Payment Mode:</strong> {invoice.paymentMethod} ·{' '}
                {invoice.dispatched ? 'Dispatched' : 'Not Dispatched'}
              </p>
              {invoice.dispatched && (
                <p>
                  <strong>Dispatched By:</strong> {invoice.dispatchedBy || 'Owner'} ({invoice.dispatchedAt || '—'})
                </p>
              )}
            </div>
          </div>

          {/* Items Table */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-y-2 border-black bg-neutral-100/75 text-left">
                  <th className="py-2 px-2 font-bold">Item no.</th>
                  <th className="py-2 px-2 font-bold">Detail</th>
                  <th className="py-2 px-2 font-bold text-right">Weight</th>
                  <th className="py-2 px-2 font-bold text-right">Rate</th>
                  <th className="py-2 px-2 font-bold text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, idx) => (
                  <tr key={`${item.itemId}_${idx}`} className="border-b border-neutral-300">
                    <td className="py-2.5 px-2">{idx + 1}</td>
                    <td className="py-2.5 px-2 font-medium">{item.detail}</td>
                    <td className="py-2.5 px-2 text-right">
                      {formatInvoiceWeight(item.qty, item.unit)}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {item.ratePkr.toLocaleString('en-PK')}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold">
                      {item.amountPkr.toLocaleString('en-PK')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals & Black Grand Total Box */}
          <div className="mt-5 flex flex-col items-end gap-1.5 text-xs">
            <div className="flex w-full sm:w-72 justify-between px-2 py-1">
              <span>Total:</span>
              <span className="font-semibold">
                Rs {invoice.subtotal.toLocaleString('en-PK')}
              </span>
            </div>
            <div className="flex w-full sm:w-72 justify-between px-2 py-1">
              <span>Courier Charges:</span>
              <span className="font-semibold">
                Rs {invoice.courierCharges.toLocaleString('en-PK')}
              </span>
            </div>
            <div className="flex w-full sm:w-72 justify-between bg-black text-white px-3 py-2.5 text-sm font-bold rounded-sm">
              <span>Grand Total:</span>
              <span>Rs {invoice.grandTotal.toLocaleString('en-PK')}</span>
            </div>
            {returnSummary.totalReturnedAmount > 0 && (
              <div className="flex w-full sm:w-72 justify-between px-2 pt-1 text-neutral-800 font-semibold">
                <span>Sale Return Credit:</span>
                <span>-Rs {returnSummary.totalReturnedAmount.toLocaleString('en-PK')}</span>
              </div>
            )}
            <div className="flex w-full sm:w-72 justify-between px-2 pt-1 text-neutral-700">
              <span>Paid ({invoice.paymentMethod}):</span>
              <span>Rs {invoice.paidAmount.toLocaleString('en-PK')}</span>
            </div>
            <div className="flex w-full sm:w-72 justify-between px-2 font-bold text-neutral-900">
              <span>Balance Due:</span>
              <span>Rs {balance.toLocaleString('en-PK')}</span>
            </div>
          </div>

          {/* Compact Sale Return summary on printed invoice if returns exist */}
          {returnSummary.returnsForInvoice.length > 0 && (
            <div className="mt-5 border-t border-neutral-300 pt-3 text-xs space-y-1">
              <p className="font-bold uppercase tracking-wide text-black">Sale Return Credits:</p>
              {returnSummary.returnsForInvoice.map((sr) => (
                <p key={sr.id} className="text-neutral-800">
                  <strong>{sr.returnNo}</strong> ({sr.date}) —{' '}
                  {sr.items.map((it) => `${it.sku} (${it.qtyReturned} ${it.unit})`).join(', ')} —
                  Credit: <strong>Rs {sr.totalReturnAmount.toLocaleString('en-PK')}</strong>
                </p>
              ))}
            </div>
          )}

          {/* Payment Details & Thank You */}
          <div className="mt-6 border-t-2 border-black pt-4 text-xs space-y-1.5">
            {isOwnerWs && (
              <>
                <p className="font-bold text-black">Payment Details:</p>
                <p>
                  <strong>Easypaisa:</strong> 03320001602 - Ahmer Iqbal.
                </p>
                <p>
                  <strong>Meezan Bank:</strong> AHMER IQBAL, Account # 16020109874519, IBAN PK54MEZN0016020109874519.
                </p>
              </>
            )}
            <p className="pt-3 text-center text-sm font-bold tracking-wide text-black">
              Thank you for your business!
            </p>
          </div>
          </div>
        </div>

        {/* Sale Return History Panel (hidden on print) */}
        <div className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <RotateCcw className="w-4 h-4 text-[#D4AF37]" />
              Sale Return History ({returnSummary.returnsForInvoice.length})
            </h3>
            {invoice.dispatched &&
              canReturn &&
              !returnSummary.isFullyReturned &&
              onStartSaleReturn && (
                <button
                  type="button"
                  onClick={() => onStartSaleReturn(invoice.invoiceNo)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Create Sale Return
                </button>
              )}
          </div>

          {!invoice.dispatched && (
            <p className="text-xs text-slate-400">
              Sale Returns can only be created after an invoice is marked Dispatched.
            </p>
          )}

          {returnSummary.returnsForInvoice.length === 0 ? (
            <p className="text-xs text-slate-400">No sale returns recorded for this invoice.</p>
          ) : (
            <div className="space-y-2">
              {returnSummary.returnsForInvoice.map((sr) => (
                <div
                  key={sr.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-bold text-[#D4AF37]">
                      {sr.returnNo}{' '}
                      <span className="font-normal text-slate-300">· {sr.date}</span>
                    </p>
                    <p className="text-slate-200">
                      {sr.items
                        .map((l) => `${l.sku} × ${l.qtyReturned} ${l.unit}`)
                        .join(', ')}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Created by {sr.createdBy} · {sr.createdAt}
                      {sr.reason ? ` · Reason: ${sr.reason}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num font-bold text-emerald-300">
                      -{formatPKR(sr.totalReturnAmount)}
                    </span>
                    {onOpenReturnInvoice && (
                      <button
                        type="button"
                        onClick={() => onOpenReturnInvoice(sr)}
                        className="rounded-lg border border-[#D4AF37]/60 px-2.5 py-1.5 text-[11px] font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/15"
                      >
                        Open
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <div className="flex justify-end text-xs font-mono-num text-slate-300 pt-1">
                Total Returned:{' '}
                <strong className="ml-1.5 text-[#D4AF37]">
                  {formatPKR(returnSummary.totalReturnedAmount)}
                </strong>
                <span className="mx-2 text-slate-500">|</span>
                Net Balance After Returns:{' '}
                <strong className="ml-1.5 text-white">{formatPKR(balance)}</strong>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

