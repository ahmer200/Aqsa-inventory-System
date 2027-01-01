import React, { useEffect, useState } from 'react';
import { Download, MessageCircle, Printer, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { CompanySettings, PartyRecord, SaleReturnInvoice } from '../types/abms';
import { formatPKR, getSaleReturnBreakdown } from '../utils/calculations';
import {
  buildSaleReturnQrUrl,
  buildSaleReturnWhatsAppText,
  downloadBlobFile,
  generateSaleReturnPdf,
  shareInvoicePdfOnWhatsApp,
} from '../utils/invoicePdf';


interface SaleReturnModalProps {
  saleReturn: SaleReturnInvoice | null;
  companySettings?: CompanySettings;
  parties?: PartyRecord[];
  onClose: () => void;
}

function formatWeight(qty: number, unit: string): string {
  if (unit.toUpperCase() === 'KG' && !Number.isInteger(qty)) {
    const fixed4 = qty.toFixed(4);
    if (!fixed4.endsWith('0')) {
      return `${fixed4} kg (${Number((qty * 1000).toFixed(1))}g)`;
    }
    return `${qty.toFixed(3).replace('.', ',')} kg`;
  }
  return `${qty} ${unit}`;
}

function formatExactPKR(amount: number): string {
  if (!Number.isFinite(amount)) return 'Rs 0';
  if (Number.isInteger(Math.round(amount * 100) / 100)) {
    return formatPKR(amount);
  }
  return `Rs ${Number(amount.toFixed(2)).toLocaleString('en-PK', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })}`;
}

export const SaleReturnModal: React.FC<SaleReturnModalProps> = ({
  saleReturn,
  companySettings,
  parties = [],
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [pdfBusy, setPdfBusy] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');

  useEffect(() => {
    setStatusMsg('');
    if (!saleReturn) {
      setQrDataUrl('');
      return;
    }
    const qrLink = buildSaleReturnQrUrl(window.location.origin, saleReturn);
    QRCode.toDataURL(qrLink, {
      width: 112,
      margin: 1,
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [saleReturn]);

  if (!saleReturn) return null;

  const companyName = companySettings?.companyName || '';
  const companyOwner = companySettings?.ownerName || '';
  const companyAddress = companySettings?.address || '';
  const companyCity = companySettings?.city || '';
  const companyPhone = companySettings?.phone || '';
  const companyEmail = companySettings?.email || '';
  const companyNtnGst = companySettings?.ntnGst || '';
  const companyLogo =
    companySettings?.showLogoOnInvoice === false ? '' : companySettings?.logoUrl || '';

  const matchedCustomer = parties.find(
    (p) =>
      p.type === 'customer' &&
      p.name.trim().toLowerCase() === saleReturn.customerName.trim().toLowerCase(),
  );
  const phone = saleReturn.customerPhone || matchedCustomer?.phone || '';
  const billingAddress = saleReturn.billingAddress || matchedCustomer?.billingAddress || '';
  const breakdown = getSaleReturnBreakdown(saleReturn);

  const buildPdfFile = () =>
    generateSaleReturnPdf({
      saleReturn,
      companyName,
      companyOwner,
      companyAddress,
      companyCity,
      companyPhone,
      companyEmail,
      companyNtnGst,
      companyLogoUrl: companyLogo,
      customerPhone: phone,
      billingAddress,
    });

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    setStatusMsg('');
    try {
      const { blob, fileName } = await buildPdfFile();
      downloadBlobFile(blob, fileName);
      setStatusMsg(`Downloaded ${fileName} with company logo watermark.`);
    } catch {
      setStatusMsg('Could not generate PDF. Try Print.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleWhatsApp = async () => {
    const messageText = buildSaleReturnWhatsAppText(saleReturn, companyName, companyPhone);
    setPdfBusy(true);
    setStatusMsg('');
    try {
      const { blob, fileName } = await buildPdfFile();
      const mode = await shareInvoicePdfOnWhatsApp({
        pdfBlob: blob,
        fileName,
        messageText,
        title: `Sale Return ${saleReturn.returnNo}`,
      });
      if (mode === 'downloaded') {
        setStatusMsg(`${fileName} downloaded (with logo watermark). Attach it in WhatsApp.`);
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
      aria-label={`Sale Return Invoice ${saleReturn.returnNo}`}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-3 sm:p-6 flex items-start justify-center"
    >
      <div className="w-full max-w-3xl">
        {/* Action bar */}
        <div className="no-print mb-3 space-y-2 rounded-xl border border-[#243B61] bg-[#13233F] px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-semibold text-[#D4AF37]">
              Sale Return Invoice · {saleReturn.returnNo} (Ref: {saleReturn.originalInvoiceNo})
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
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
          {statusMsg && (
            <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-200">
              {statusMsg}
            </p>
          )}
        </div>

        {/* White paper serif return invoice with centered faint logo watermark */}
        <div className="abms-print-surface relative overflow-hidden font-invoice-serif bg-white text-black rounded-lg shadow-2xl p-6 sm:p-10 border border-slate-300">
          {companyLogo && (
            <img
              src={companyLogo}
              alt=""
              aria-hidden="true"
              className="invoice-watermark pointer-events-none select-none absolute inset-0 m-auto h-72 w-72 sm:h-80 sm:w-80 object-contain opacity-[0.08] z-0"
            />
          )}

          <div className="relative z-10">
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

              <div className="flex flex-col items-center border-2 border-black px-4 py-2.5 text-center self-start shrink-0 bg-white/85">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-700">
                  Sale Return Invoice
                </p>
                <p className="mt-0.5 text-lg font-bold text-black">{saleReturn.returnNo}</p>
                <p className="mt-0.5 text-[10px] font-semibold text-neutral-800">
                  Ref: {saleReturn.originalInvoiceNo}
                </p>
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt={`QR code for ${saleReturn.returnNo}`}
                    className="mt-1.5 h-16 w-16 object-contain"
                  />
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-b border-neutral-300 pb-4">
              <div className="space-y-1">
                <p className="font-bold uppercase tracking-wide text-black">Party / Bill To:</p>
                <p className="font-semibold text-black">{saleReturn.customerName}</p>
                {phone && (
                  <p>
                    <strong>Phone:</strong> {phone}
                  </p>
                )}
                {billingAddress && <p className="whitespace-pre-line">{billingAddress}</p>}
                <p>
                  <strong>City:</strong> {saleReturn.city || '—'}
                </p>
              </div>

              <div className="space-y-1">
                <p>
                  <strong>Return Date:</strong> {saleReturn.date}
                </p>
                <p>
                  <strong>Return No:</strong> {saleReturn.returnNo}
                </p>
                <p>
                  <strong>Original Invoice Ref:</strong> {saleReturn.originalInvoiceNo}
                </p>
                <p>
                  <strong>Created By:</strong> {saleReturn.createdBy}
                </p>
                <p>
                  <strong>Created Date &amp; Time:</strong> {saleReturn.createdAt}
                </p>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-y-2 border-black bg-neutral-100/75 text-left">
                    <th className="py-2 px-2 font-bold">Item no.</th>
                    <th className="py-2 px-2 font-bold">SKU / Detail</th>
                    <th className="py-2 px-2 font-bold text-right">Qty Returned</th>
                    <th className="py-2 px-2 font-bold text-right">Original Rate</th>
                    <th className="py-2 px-2 font-bold text-right">Return Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {saleReturn.items.map((item, idx) => (
                    <tr key={`${item.itemId}_${idx}`} className="border-b border-neutral-300">
                      <td className="py-2.5 px-2">{idx + 1}</td>
                      <td className="py-2.5 px-2 font-medium">
                        <span className="font-semibold mr-1.5">{item.sku}</span>
                        {item.detail}
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        {formatWeight(item.qtyReturned, item.unit)}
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

            <div className="mt-5 flex flex-col items-end gap-1.5 text-xs">
              <div className="flex w-full sm:w-80 justify-between px-2 py-1">
                <span>Return Total:</span>
                <span className="font-semibold">{formatExactPKR(breakdown.subtotal)}</span>
              </div>
              {breakdown.courierCharges > 0 && (
                <div className="flex w-full sm:w-80 justify-between px-2 py-1">
                  <span>Courier Charges:</span>
                  <span className="font-semibold">{formatExactPKR(breakdown.courierCharges)}</span>
                </div>
              )}
              <div className="keep-white-text flex w-full sm:w-80 justify-between bg-red-600 text-white px-3 py-2.5 text-sm font-bold rounded-sm shadow-sm">
                <span>Total Amount:</span>
                <span>{formatExactPKR(breakdown.total)}</span>
              </div>
              <p className="text-[11px] text-neutral-700 pt-1">
                Credited to party ledger against original invoice {saleReturn.originalInvoiceNo}. Stock restored to inventory.
              </p>
            </div>

            {saleReturn.reason && (
              <div className="mt-4 rounded border border-neutral-300 bg-neutral-50/80 px-3 py-2 text-xs">
                <strong>Reason / Notes:</strong> {saleReturn.reason}
              </div>
            )}

            <div className="mt-6 border-t-2 border-black pt-3 flex flex-wrap justify-between gap-2 text-[11px] text-neutral-700">
              <span>
                <strong>Return Processed By:</strong> {saleReturn.createdBy} ({saleReturn.createdByEmail})
              </span>
              <span>{saleReturn.createdAt}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
