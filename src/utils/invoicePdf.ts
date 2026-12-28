import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type {
  CarryInvoiceItem,
  SaleInvoice,
  SaleReturnInvoice,
} from '../types/abms';
import {
  buildCarryInvoiceQrUrl,
  buildInvoiceQrUrl,
  formatPKR,
  getSaleBalanceDue,
  getSaleCourierCharges,
  getSaleGrandTotal,
  getSaleReturnBreakdown,
  getSaleSubtotal,
} from './calculations';

interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
}

/** Load an image (data URL or same-origin URL) onto canvas with optional baked-in opacity for clean PDF watermarks */
async function loadImageForPdf(src: string | undefined, opacity = 1): Promise<LoadedImage | null> {
  if (!src || typeof document === 'undefined') return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (!src.startsWith('data:')) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image load failed'));
      el.src = src;
    });
    const w = img.naturalWidth || img.width || 300;
    const h = img.naturalHeight || img.height || 300;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.max(0.01, Math.min(1, opacity));
    ctx.drawImage(img, 0, 0, w, h);
    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: w,
      height: h,
    };
  } catch {
    return null;
  }
}

function drawCenteredWatermark(doc: jsPDF, img: LoadedImage | null) {
  if (!img) return;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const maxDim = 115; // mm — subtle large centered watermark across A4 page
  const ratio = img.width / img.height || 1;
  let drawW = maxDim;
  let drawH = maxDim / ratio;
  if (drawH > maxDim) {
    drawH = maxDim;
    drawW = maxDim * ratio;
  }
  doc.addImage(img.dataUrl, 'PNG', (pageW - drawW) / 2, (pageH - drawH) / 2, drawW, drawH);
}

function drawHeaderLogo(doc: jsPDF, img: LoadedImage | null, x: number, y: number, maxBox = 18) {
  if (!img) return;
  const ratio = img.width / img.height || 1;
  let drawW = maxBox;
  let drawH = maxBox / ratio;
  if (drawH > maxBox) {
    drawH = maxBox;
    drawW = maxBox * ratio;
  }
  doc.addImage(img.dataUrl, 'PNG', x, y, drawW, drawH);
}

function formatQty(qty: number, unit: string): string {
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

export function buildSaleReturnQrUrl(origin: string, sr: Pick<SaleReturnInvoice, 'returnNo' | 'originalInvoiceNo' | 'totalReturnAmount'>): string {
  const base = origin || 'https://abms.local';
  const params = new URLSearchParams({
    sr: sr.returnNo,
    ref: sr.originalInvoiceNo,
    amt: String(Math.round(Number(sr.totalReturnAmount) || 0)),
  });
  return `${base}/?${params.toString()}`;
}

export function buildSaleReturnWhatsAppText(
  sr: SaleReturnInvoice,
  companyName: string,
  companyPhone?: string,
  origin?: string,
): string {
  const br = getSaleReturnBreakdown(sr);
  const qrLink = buildSaleReturnQrUrl(origin || (typeof window !== 'undefined' ? window.location.origin : ''), sr);
  return [
    `*${companyName} — Sale Return Invoice ${sr.returnNo}*`,
    ...(companyPhone ? [`Phone: ${companyPhone}`] : []),
    `Date: ${sr.date}`,
    `Ref Sale Invoice: ${sr.originalInvoiceNo}`,
    `Customer: ${sr.customerName}${sr.customerPhone ? ` (${sr.customerPhone})` : ''}${sr.city ? `, ${sr.city}` : ''}`,
    ...sr.items.map(
      (it, idx) =>
        `${idx + 1}. ${it.sku} ${it.detail} | ${formatQty(it.qtyReturned, it.unit)} x Rs ${it.ratePkr.toLocaleString('en-PK')} = Rs ${it.amountPkr.toLocaleString('en-PK')}`,
    ),
    `Return Total: ${formatExactPKR(br.subtotal)}`,
    ...(br.courierCharges > 0 ? [`Courier Charges: ${formatExactPKR(br.courierCharges)}`] : []),
    `*Total Amount: ${formatExactPKR(br.total)}*`,
    ...(sr.reason ? [`Reason: ${sr.reason}`] : []),
    `Verify Return: ${qrLink}`,
  ].join('\n');
}

export function downloadBlobFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Share a watermarked PDF directly to WhatsApp via native Web Share API when supported;
 * otherwise downloads the PDF immediately and opens WhatsApp with the invoice message.
 */
export async function shareInvoicePdfOnWhatsApp(params: {
  pdfBlob: Blob;
  fileName: string;
  messageText: string;
  title?: string;
}): Promise<'shared' | 'downloaded'> {
  const { pdfBlob, fileName, messageText, title } = params;
  try {
    const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] }) &&
      typeof navigator.share === 'function'
    ) {
      await navigator.share({
        title: title || fileName,
        text: messageText,
        files: [file],
      });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'shared';
    }
    // Fall back to download + WhatsApp chat link below
  }
  downloadBlobFile(pdfBlob, fileName);
  const anchor = document.createElement('a');
  anchor.href = `https://wa.me/?text=${encodeURIComponent(messageText)}`;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.click();
  return 'downloaded';
}

export async function generateSaleInvoicePdf(params: {
  invoice: SaleInvoice;
  companyName: string;
  companyOwner: string;
  companyAddress: string;
  companyCity: string;
  companyPhone: string;
  companyEmail?: string;
  companyNtnGst?: string;
  companyLogoUrl?: string;
  customerName: string;
  customerPhone?: string;
  billingAddress?: string;
  shippingAddress?: string;
  showShipTo?: boolean;
  city?: string;
  totalReturnedAmount?: number;
  showOwnerPaymentDetails?: boolean;
}): Promise<{ blob: Blob; fileName: string }> {
  const { invoice } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const [headerLogo, watermarkLogo, qrUrl] = await Promise.all([
    loadImageForPdf(params.companyLogoUrl, 1),
    loadImageForPdf(params.companyLogoUrl, 0.09),
    QRCode.toDataURL(
      buildInvoiceQrUrl(typeof window !== 'undefined' ? window.location.origin : 'https://abms.local', invoice),
      { width: 140, margin: 1, color: { dark: '#000000', light: '#FFFFFF' } },
    ).catch(() => ''),
  ]);

  // 1) Faint centered company logo watermark FIRST (behind all text)
  drawCenteredWatermark(doc, watermarkLogo);

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 14;

  // Header
  drawHeaderLogo(doc, headerLogo, margin, y, 20);
  const textX = headerLogo ? margin + 24 : margin;
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(params.companyName, textX, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  let hy = y + 11;
  if (params.companyOwner) {
    doc.text(params.companyOwner, textX, hy);
    hy += 4;
  }
  if (params.companyAddress) {
    const addrLines = doc.splitTextToSize(
      `${params.companyAddress}${params.companyCity && !params.companyAddress.toLowerCase().includes(params.companyCity.toLowerCase()) ? `, ${params.companyCity}` : ''}`,
      105,
    );
    doc.text(addrLines, textX, hy);
    hy += addrLines.length * 3.8;
  }
  if (params.companyPhone) {
    doc.text(`Phones: ${params.companyPhone}`, textX, hy);
    hy += 3.8;
  }
  const metaLine = [
    params.companyEmail ? `Email: ${params.companyEmail}` : '',
    params.companyNtnGst ? `NTN/GST: ${params.companyNtnGst}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (metaLine) {
    doc.text(metaLine, textX, hy);
    hy += 3.8;
  }

  // Top-right QR box
  const qrSize = 24;
  const qrX = pageW - margin - qrSize;
  doc.setDrawColor(180, 180, 180);
  doc.rect(qrX - 1.5, y - 1, qrSize + 3, qrSize + 7);
  if (qrUrl) {
    doc.addImage(qrUrl, 'PNG', qrX, y, qrSize, qrSize);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(invoice.invoiceNo, qrX + qrSize / 2, y + qrSize + 4.2, { align: 'center' });

  y = Math.max(hy + 3, y + qrSize + 9);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  // Bill To & Courier Metadata
  doc.setFontSize(9);
  const leftStart = y;
  doc.setFont('helvetica', 'bold');
  doc.text(`Date: `, margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.date, margin + 12, y);
  y += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice No: `, margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.invoiceNo, margin + 20, y);
  y += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO:', margin, y);
  y += 4.2;
  doc.text(params.customerName, margin, y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  if (params.customerPhone) {
    doc.text(`Phone: ${params.customerPhone}`, margin, y);
    y += 4;
  }
  if (params.billingAddress) {
    const bLines = doc.splitTextToSize(params.billingAddress, 85);
    doc.text(bLines, margin, y);
    y += bLines.length * 4;
  }
  doc.text(`City: ${params.city || '—'}`, margin, y);
  y += 4.5;
  if (params.showShipTo && params.shippingAddress) {
    doc.setFont('helvetica', 'bold');
    doc.text('SHIP TO:', margin, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    const sLines = doc.splitTextToSize(params.shippingAddress, 85);
    doc.text(sLines, margin, y);
    y += sLines.length * 4;
  }

  let ry = leftStart;
  const rx = pageW / 2 + 8;
  doc.setFont('helvetica', 'normal');
  doc.text('Courier: Leopards Courier Service (Pvt) Ltd', rx, ry);
  ry += 4.3;
  doc.text('UAN: 111-300-786', rx, ry);
  ry += 4.3;
  doc.text(`Consignment #: ${invoice.consignmentNo || '—'}`, rx, ry);
  ry += 4.3;
  doc.text(`Delivery Date: ${invoice.expectedDelivery || '—'}`, rx, ry);
  ry += 4.3;
  doc.text(
    `Mode: ${invoice.paymentMethod} | ${invoice.dispatched ? 'Dispatched' : 'Not Dispatched'}`,
    rx,
    ry,
  );
  y = Math.max(y, ry) + 5;

  // Items Table
  const colItem = margin + 2;
  const colDetail = margin + 15;
  const colWeight = pageW - margin - 58;
  const colRate = pageW - margin - 30;
  const colAmt = pageW - margin - 2;

  doc.setLineWidth(0.4);
  doc.line(margin, y, pageW - margin, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  y += 5;
  doc.text('#', colItem, y);
  doc.text('Detail', colDetail, y);
  doc.text('Weight', colWeight, y, { align: 'right' });
  doc.text('Rate', colRate, y, { align: 'right' });
  doc.text('Amount', colAmt, y, { align: 'right' });
  y += 2;
  doc.line(margin, y, pageW - margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  invoice.items.forEach((it, idx) => {
    const dLines = doc.splitTextToSize(it.detail || '—', 92);
    doc.text(String(idx + 1), colItem, y);
    doc.text(dLines, colDetail, y);
    doc.text(formatQty(it.qty, it.unit), colWeight, y, { align: 'right' });
    doc.text(it.ratePkr.toLocaleString('en-PK'), colRate, y, { align: 'right' });
    doc.text(it.amountPkr.toLocaleString('en-PK'), colAmt, y, { align: 'right' });
    y += Math.max(6, dLines.length * 4.2 + 2);
    doc.setDrawColor(210, 210, 210);
    doc.line(margin, y - 2, pageW - margin, y - 2);
    if (y > 250) {
      doc.addPage();
      drawCenteredWatermark(doc, watermarkLogo);
      y = 20;
    }
  });

  // Totals Box — Balance Due = Total + Courier Charges - Sale Return Credit - Paid
  const returnedAmt = Math.max(0, Number(params.totalReturnedAmount) || 0);
  const saleSubtotal = getSaleSubtotal(invoice);
  const saleCourier = getSaleCourierCharges(invoice);
  const saleGrandTotal = getSaleGrandTotal(invoice);
  const balance = getSaleBalanceDue(invoice, returnedAmt);

  y += 4;
  const tx = pageW - margin - 72;
  doc.setFontSize(9);
  doc.text('Total:', tx, y);
  doc.text(formatPKR(saleSubtotal), pageW - margin - 2, y, { align: 'right' });
  y += 5;
  doc.text('Courier Charges:', tx, y);
  doc.text(formatPKR(saleCourier), pageW - margin - 2, y, { align: 'right' });
  y += 3;
  doc.setFillColor(0, 0, 0);
  doc.rect(tx - 2, y, 76, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Grand Total:', tx, y + 5.5);
  doc.text(formatPKR(saleGrandTotal), pageW - margin - 2, y + 5.5, { align: 'right' });
  y += 12;

  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (returnedAmt > 0) {
    doc.text('Sale Return Credit:', tx, y);
    doc.text(`-${formatPKR(returnedAmt)}`, pageW - margin - 2, y, { align: 'right' });
    y += 5;
  }
  doc.text(`Paid (${invoice.paymentMethod}):`, tx, y);
  doc.text(formatPKR(invoice.paidAmount), pageW - margin - 2, y, { align: 'right' });
  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.text('Balance Due:', tx, y);
  doc.text(formatPKR(balance), pageW - margin - 2, y, { align: 'right' });
  y += 10;

  // Footer
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageW - margin, y);
  y += 5;
  if (params.showOwnerPaymentDetails) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Payment Details:', margin, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.text('Easypaisa: 03320001602 - Ahmer Iqbal', margin, y);
    y += 4;
    doc.text('Meezan Bank: AHMER IQBAL, Account # 16020109874519, IBAN PK54MEZN0016020109874519', margin, y);
    y += 8;
  } else {
    y += 4;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Thank you for your business!', pageW / 2, y, { align: 'center' });

  return {
    blob: doc.output('blob'),
    fileName: `Invoice-${invoice.invoiceNo}.pdf`,
  };
}

/**
 * Customer-facing Carry Invoice PDF with centered faint company logo watermark.
 * STRICT RULE: NEVER includes Supplier name, Carrier Rate, or internal Supplier hisaab!
 */
export async function generateCarryInvoicePdf(params: {
  invoice: {
    invoiceNo: string;
    shipmentNumber?: string;
    linkedInvoiceNo?: string;
    date: string;
    deliveredDate?: string;
    customerName: string;
    customerPhone?: string;
    customerCity?: string;
    via: 'By Sea' | 'By Air';
    rows: CarryInvoiceItem[];
    subTotal: number;
    cargoFreightCharges: number;
    totalAmount: number;
    paidAmount: number;
    dueAmount: number;
    consignmentServiceName?: string;
    consignmentUan?: string;
    trackingId?: string;
    expectedDeliveryDate?: string;
    note?: string;
  };
  companyName: string;
  companyLogoUrl?: string;
  ownerMobile?: string;
  ptclNumber?: string;
  assignedPersonNumber?: string;
  companyEmail?: string;
}): Promise<{ blob: Blob; fileName: string }> {
  const { invoice } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const qrPayload = buildCarryInvoiceQrUrl(
    typeof window !== 'undefined' ? window.location.origin : 'https://abms.local',
    {
      invoiceNo: invoice.invoiceNo,
      customerName: invoice.customerName,
      amount: invoice.totalAmount,
      shipmentNumber: invoice.shipmentNumber,
    },
  );
  const [headerLogo, watermarkLogo, qrUrl] = await Promise.all([
    loadImageForPdf(params.companyLogoUrl, 1),
    loadImageForPdf(params.companyLogoUrl, 0.09),
    QRCode.toDataURL(qrPayload, {
      width: 120,
      margin: 1,
      color: { dark: '#0C1E45', light: '#FFFFFF' },
    }).catch(() => ''),
  ]);

  // 1) Faint centered company logo watermark behind all content
  drawCenteredWatermark(doc, watermarkLogo);

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 14;

  // Header
  drawHeaderLogo(doc, headerLogo, margin, y, 17);
  const textX = headerLogo ? margin + 21 : margin;
  doc.setTextColor(12, 30, 69);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(params.companyName.toUpperCase(), textX, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('Carry Invoice', textX, y + 11.5);
  const phoneLine = [params.ownerMobile, params.ptclNumber ? `PTCL: ${params.ptclNumber}` : '', params.assignedPersonNumber, params.companyEmail]
    .filter(Boolean)
    .join('  |  ');
  if (phoneLine) {
    doc.setFontSize(8);
    doc.text(phoneLine, textX, y + 16);
  }

  // Top-right BY SEA / BY AIR badge
  doc.setFillColor(14, 86, 217);
  doc.roundedRect(pageW - margin - 26, y, 26, 14, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(invoice.via === 'By Sea' ? 'BY SEA' : 'BY AIR', pageW - margin - 13, y + 8.5, { align: 'center' });

  y += 22;
  doc.setDrawColor(200, 212, 232);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  // 2x2 Metadata grid
  const boxW = (pageW - margin * 2) / 2;
  doc.setDrawColor(200, 212, 232);
  doc.rect(margin, y, pageW - margin * 2, 24);
  doc.line(margin + boxW, y, margin + boxW, y + 24);
  doc.line(margin, y + 12, pageW - margin, y + 12);

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text('Shipment Number', margin + 3, y + 4.5);
  doc.text('Customer', margin + boxW + 3, y + 4.5);
  doc.text('Invoice Number', margin + 3, y + 16.5);
  doc.text('Delivered Date', margin + boxW + 3, y + 16.5);

  doc.setFontSize(10);
  doc.setTextColor(12, 30, 69);
  doc.setFont('helvetica', 'bold');
  doc.text(invoice.shipmentNumber || '—', margin + 3, y + 9.5);
  doc.text(invoice.customerName || '—', margin + boxW + 3, y + 9.5);
  doc.text(invoice.linkedInvoiceNo || invoice.invoiceNo, margin + 3, y + 21.5);
  doc.text(invoice.deliveredDate || invoice.date, margin + boxW + 3, y + 21.5);

  y += 31;

  // Goods Detail Table (Box | Quantity (KG) | Rate / KG | Amount)
  doc.setFontSize(10);
  doc.setTextColor(12, 30, 69);
  doc.setFont('helvetica', 'bold');
  doc.text('Goods Detail', margin, y);
  y += 3;
  doc.setDrawColor(12, 30, 69);
  doc.line(margin, y, pageW - margin, y);
  y += 5;

  const colDesc = margin + 2;
  const colBox = pageW - margin - 72;
  const colKg = pageW - margin - 50;
  const colRate = pageW - margin - 26;
  const colAmt = pageW - margin - 2;

  doc.setFontSize(8.2);
  doc.text('Description', colDesc, y);
  doc.text('Box', colBox, y, { align: 'right' });
  doc.text('Quantity (KG)', colKg, y, { align: 'right' });
  doc.text('Rate / KG', colRate, y, { align: 'right' });
  doc.text('Amount', colAmt, y, { align: 'right' });
  y += 2;
  doc.line(margin, y, pageW - margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  const displayRows = invoice.rows.length > 0 ? invoice.rows : [];
  displayRows.forEach((row) => {
    const descLines = doc.splitTextToSize(row.description || 'Box / Ball (Packets)', 92);
    doc.text(descLines, colDesc, y);
    doc.text(String(row.boxCount || 0), colBox, y, { align: 'right' });
    doc.text(`${row.totalWeightKg || 0} kg`, colKg, y, { align: 'right' });
    doc.text(formatPKR(row.ratePerKg || 0), colRate, y, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatPKR(row.amount || 0), colAmt, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    y += Math.max(6, descLines.length * 4.2 + 2);
    doc.setDrawColor(215, 224, 240);
    doc.line(margin, y - 2, pageW - margin, y - 2);
    if (y > 240) {
      doc.addPage();
      drawCenteredWatermark(doc, watermarkLogo);
      y = 20;
    }
  });

  // Totals
  y += 4;
  const tx = pageW - margin - 72;
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text('Sub Total:', tx, y);
  doc.text(formatPKR(invoice.subTotal), pageW - margin - 2, y, { align: 'right' });
  y += 5;
  doc.text('Cargo Freight Charges:', tx, y);
  doc.text(formatPKR(invoice.cargoFreightCharges), pageW - margin - 2, y, { align: 'right' });
  y += 3;
  doc.setFillColor(11, 66, 176);
  doc.rect(tx - 2, y, 76, 8.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Total Amount:', tx, y + 5.7);
  doc.text(`${formatPKR(invoice.totalAmount)}`, pageW - margin - 2, y + 5.7, { align: 'right' });
  y += 12.5;
  doc.setFontSize(9);
  doc.setTextColor(21, 128, 61);
  doc.text('Paid:', tx, y);
  doc.text(formatPKR(invoice.paidAmount), pageW - margin - 2, y, { align: 'right' });
  y += 5;
  doc.setTextColor(185, 28, 28);
  doc.text('Due:', tx, y);
  doc.text(formatPKR(invoice.dueAmount), pageW - margin - 2, y, { align: 'right' });
  y += 10;

  // Consignment Service Info
  doc.setDrawColor(200, 212, 232);
  doc.line(margin, y, pageW - margin, y);
  y += 5;
  doc.setTextColor(12, 30, 69);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Consignment Service', margin, y);
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Service: ${invoice.consignmentServiceName || '—'}  |  UAN: ${invoice.consignmentUan || '—'}  |  Tracking: ${invoice.trackingId || '—'}`,
    margin,
    y,
  );
  y += 4.2;
  doc.text(`Expected Delivery: ${invoice.expectedDeliveryDate || '—'}`, margin, y);
  if (invoice.note) {
    y += 4.2;
    doc.text(`Note: ${invoice.note}`, margin, y);
  }

  // Footer with QR code
  y += 12;
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.text('Thank You — Please pay this bill in cash.', margin, y + 6);
  if (qrUrl) {
    doc.addImage(qrUrl, 'PNG', pageW - margin - 22, y - 4, 22, 22);
    doc.setFontSize(7.5);
    doc.text('Scan QR', pageW - margin - 11, y + 21, { align: 'center' });
  }

  return {
    blob: doc.output('blob'),
    fileName: `Carry-Invoice-${invoice.invoiceNo}.pdf`,
  };
}

export async function generateSaleReturnPdf(params: {
  saleReturn: SaleReturnInvoice;
  companyName: string;
  companyOwner: string;
  companyAddress: string;
  companyCity: string;
  companyPhone: string;
  companyEmail?: string;
  companyNtnGst?: string;
  companyLogoUrl?: string;
  customerPhone?: string;
  billingAddress?: string;
}): Promise<{ blob: Blob; fileName: string }> {
  const { saleReturn } = params;
  const br = getSaleReturnBreakdown(saleReturn);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const [headerLogo, watermarkLogo, qrUrl] = await Promise.all([
    loadImageForPdf(params.companyLogoUrl, 1),
    loadImageForPdf(params.companyLogoUrl, 0.09),
    QRCode.toDataURL(
      buildSaleReturnQrUrl(typeof window !== 'undefined' ? window.location.origin : 'https://abms.local', saleReturn),
      { width: 120, margin: 1, color: { dark: '#000000', light: '#FFFFFF' } },
    ).catch(() => ''),
  ]);

  // 1) Faint centered company logo watermark behind all content
  drawCenteredWatermark(doc, watermarkLogo);

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 14;

  // Header
  drawHeaderLogo(doc, headerLogo, margin, y, 20);
  const textX = headerLogo ? margin + 24 : margin;
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(params.companyName, textX, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  let hy = y + 11;
  if (params.companyOwner) {
    doc.text(params.companyOwner, textX, hy);
    hy += 4;
  }
  if (params.companyAddress) {
    const addrLines = doc.splitTextToSize(
      `${params.companyAddress}${params.companyCity && !params.companyAddress.toLowerCase().includes(params.companyCity.toLowerCase()) ? `, ${params.companyCity}` : ''}`,
      100,
    );
    doc.text(addrLines, textX, hy);
    hy += addrLines.length * 3.8;
  }
  if (params.companyPhone) {
    doc.text(`Phones: ${params.companyPhone}`, textX, hy);
    hy += 3.8;
  }

  // Right-side Sale Return Invoice Badge + QR
  const boxW = 44;
  const boxX = pageW - margin - boxW;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.rect(boxX, y, boxW, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('SALE RETURN INVOICE', boxX + boxW / 2, y + 5, { align: 'center' });
  doc.setFontSize(13);
  doc.text(saleReturn.returnNo, boxX + boxW / 2, y + 11, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Ref: ${saleReturn.originalInvoiceNo}`, boxX + boxW / 2, y + 15.5, { align: 'center' });
  if (qrUrl) {
    doc.addImage(qrUrl, 'PNG', boxX + boxW / 2 - 4, y + 16.5, 7, 7);
  }

  y = Math.max(hy + 4, y + 28);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  // Party & Return metadata
  const topY = y;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('PARTY / BILL TO:', margin, y);
  y += 4.3;
  doc.text(saleReturn.customerName, margin, y);
  y += 4.2;
  doc.setFont('helvetica', 'normal');
  if (params.customerPhone) {
    doc.text(`Phone: ${params.customerPhone}`, margin, y);
    y += 4;
  }
  if (params.billingAddress) {
    const bLines = doc.splitTextToSize(params.billingAddress, 84);
    doc.text(bLines, margin, y);
    y += bLines.length * 4;
  }
  doc.text(`City: ${saleReturn.city || '—'}`, margin, y);

  let ry = topY;
  const rx = pageW / 2 + 10;
  doc.text(`Return Date: ${saleReturn.date}`, rx, ry);
  ry += 4.3;
  doc.text(`Return No: ${saleReturn.returnNo}`, rx, ry);
  ry += 4.3;
  doc.text(`Original Invoice: ${saleReturn.originalInvoiceNo}`, rx, ry);
  ry += 4.3;
  doc.text(`Created By: ${saleReturn.createdBy}`, rx, ry);
  ry += 4.3;
  doc.text(`Time: ${saleReturn.createdAt}`, rx, ry);
  y = Math.max(y, ry) + 7;

  // Items Table
  const colIdx = margin + 2;
  const colDetail = margin + 14;
  const colQty = pageW - margin - 58;
  const colRate = pageW - margin - 30;
  const colAmt = pageW - margin - 2;

  doc.setLineWidth(0.4);
  doc.line(margin, y, pageW - margin, y);
  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('#', colIdx, y);
  doc.text('SKU / Detail', colDetail, y);
  doc.text('Qty Returned', colQty, y, { align: 'right' });
  doc.text('Rate', colRate, y, { align: 'right' });
  doc.text('Amount', colAmt, y, { align: 'right' });
  y += 2;
  doc.line(margin, y, pageW - margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  saleReturn.items.forEach((item, idx) => {
    const label = `${item.sku} ${item.detail}`;
    const lines = doc.splitTextToSize(label, 92);
    doc.text(String(idx + 1), colIdx, y);
    doc.text(lines, colDetail, y);
    doc.text(formatQty(item.qtyReturned, item.unit), colQty, y, { align: 'right' });
    doc.text(item.ratePkr.toLocaleString('en-PK'), colRate, y, { align: 'right' });
    doc.text(item.amountPkr.toLocaleString('en-PK'), colAmt, y, { align: 'right' });
    y += Math.max(6, lines.length * 4.2 + 2);
    doc.setDrawColor(215, 215, 215);
    doc.line(margin, y - 2, pageW - margin, y - 2);
  });

  // Breakdown + RED Total Box
  y += 5;
  const tx = pageW - margin - 74;
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text('Return Total:', tx, y);
  doc.text(formatExactPKR(br.subtotal), pageW - margin - 2, y, { align: 'right' });
  y += 5;
  if (br.courierCharges > 0) {
    doc.text('Courier Charges:', tx, y);
    doc.text(formatExactPKR(br.courierCharges), pageW - margin - 2, y, { align: 'right' });
    y += 5;
  }

  // RED highlighted Total Amount
  doc.setFillColor(220, 38, 38);
  doc.rect(tx - 2, y - 1, 78, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Total Amount:', tx, y + 5.2);
  doc.text(formatExactPKR(br.total), pageW - margin - 2, y + 5.2, { align: 'right' });
  y += 13;

  doc.setTextColor(70, 70, 70);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    `Credited to party ledger against original invoice ${saleReturn.originalInvoiceNo}. Stock restored to inventory.`,
    pageW - margin,
    y,
    { align: 'right' },
  );
  if (saleReturn.reason) {
    y += 7;
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text('Reason / Notes: ', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(saleReturn.reason, margin + 26, y);
  }

  // Footer
  y += 12;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageW - margin, y);
  y += 5;
  doc.setFontSize(8);
  doc.text(`Return Processed By: ${saleReturn.createdBy} (${saleReturn.createdByEmail})`, margin, y);
  doc.text(saleReturn.createdAt, pageW - margin, y, { align: 'right' });

  return {
    blob: doc.output('blob'),
    fileName: `Sale-Return-${saleReturn.returnNo}.pdf`,
  };
}
