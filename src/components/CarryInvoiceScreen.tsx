import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ABMSDatabase,
  CarryInvoice,
  FreightMode,
  UserAccount,
} from '../types/abms';
import { formatPKR, generateNextCarryInvoiceNo } from '../utils/calculations';
import {
  formatDateDDMMYYYY,
  formatPKTDateTime,
  fromInputDateValue,
  isDateInRange,
  parseDDMMYYYY,
  toInputDateValue,
} from '../utils/dateUtils';
import { usePopupBackGuard, useUI, useUnsavedGuard } from '../utils/i18n';

interface CarryInvoiceScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onAddCarryInvoice: (invoice: CarryInvoice) => void;
  onUpdateCarryInvoice: (invoice: CarryInvoice) => void;
  onDeleteCarryInvoice: (id: string) => void;
}

export const CarryInvoiceScreen: React.FC<CarryInvoiceScreenProps> = ({
  db,
  currentUser,
  onAddCarryInvoice,
  onUpdateCarryInvoice,
  onDeleteCarryInvoice,
}) => {
  const { language, t } = useUI();
  const isOwner = currentUser.role === 'Owner';
  const today = formatDateDDMMYYYY();

  const existingInvoices = useMemo(() => db.carryInvoices || [], [db.carryInvoices]);
  const customerNames = useMemo(
    () =>
      Array.from(
        new Set(
          db.parties
            .filter((p) => p.type === 'customer')
            .map((p) => p.name.trim())
            .filter(Boolean),
        ),
      ),
    [db.parties],
  );

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [invoiceNo, setInvoiceNo] = useState(() => generateNextCarryInvoiceNo(existingInvoices));
  const [date, setDate] = useState(today);
  const [customerName, setCustomerName] = useState('');
  const [boxCount, setBoxCount] = useState('1');
  const [via, setVia] = useState<FreightMode>('By Sea');
  const [totalWeightKg, setTotalWeightKg] = useState('');
  const [ratePerKg, setRatePerKg] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // List filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Modals
  const [previewInvoice, setPreviewInvoice] = useState<CarryInvoice | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CarryInvoice | null>(null);

  usePopupBackGuard('carry_invoice_preview', Boolean(previewInvoice), () => setPreviewInvoice(null));
  usePopupBackGuard('carry_invoice_delete', Boolean(deleteTarget), () => setDeleteTarget(null));

  const isDirty = Boolean(
    customerName.trim() || totalWeightKg.trim() || ratePerKg.trim() || note.trim() || editingId,
  );
  useUnsavedGuard('carry_invoice_form', isDirty);

  const computedAmount = useMemo(() => {
    const w = Number(totalWeightKg);
    const r = Number(ratePerKg);
    if (!Number.isFinite(w) || !Number.isFinite(r) || w <= 0 || r <= 0) return 0;
    return Math.round(w * r * 100) / 100;
  }, [totalWeightKg, ratePerKg]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...existingInvoices]
      .filter((inv) => {
        if (!isDateInRange(inv.date, dateFrom || undefined, dateTo || undefined)) {
          return false;
        }
        if (q) {
          const hay = `${inv.invoiceNo} ${inv.customerName} ${inv.via} ${inv.note || ''}`.toLowerCase();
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
  }, [existingInvoices, searchQuery, dateFrom, dateTo]);

  const totalFilteredAmount = useMemo(
    () => filteredInvoices.reduce((sum, inv) => sum + inv.amount, 0),
    [filteredInvoices],
  );
  const totalFilteredWeight = useMemo(
    () => Math.round(filteredInvoices.reduce((sum, inv) => sum + inv.totalWeightKg, 0) * 100) / 100,
    [filteredInvoices],
  );

  const resetForm = (nextList?: CarryInvoice[]) => {
    setEditingId(null);
    setInvoiceNo(generateNextCarryInvoiceNo(nextList ?? existingInvoices));
    setDate(today);
    setCustomerName('');
    setBoxCount('1');
    setVia('By Sea');
    setTotalWeightKg('');
    setRatePerKg('');
    setNote('');
    setFormError('');
  };

  const viaLabel = (mode: FreightMode) => (mode === 'By Sea' ? t.bySea : t.byAir);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setStatusMessage(null);

    const cleanCustomer = customerName.trim();
    if (!cleanCustomer) {
      setFormError(t.customerRequiredError);
      return;
    }
    const boxes = Number(boxCount);
    if (!Number.isFinite(boxes) || boxes <= 0) {
      setFormError(t.boxCountRequiredError);
      return;
    }
    const weight = Number(totalWeightKg);
    if (!Number.isFinite(weight) || weight <= 0) {
      setFormError(t.weightRequiredError);
      return;
    }
    const rate = Number(ratePerKg);
    if (!Number.isFinite(rate) || rate <= 0) {
      setFormError(t.rateRequiredError);
      return;
    }

    const amount = Math.round(weight * rate * 100) / 100;
    const nowTime = formatPKTDateTime();

    if (editingId && isOwner) {
      const existing = existingInvoices.find((x) => x.id === editingId);
      if (!existing) return;
      const updated: CarryInvoice = {
        ...existing,
        invoiceNo: invoiceNo.trim() || existing.invoiceNo,
        date: date || today,
        customerName: cleanCustomer,
        boxCount: boxes,
        via,
        totalWeightKg: weight,
        ratePerKg: rate,
        amount,
        note: note.trim(),
        updatedAt: nowTime,
      };
      onUpdateCarryInvoice(updated);
      setStatusMessage(t.carryInvoiceUpdated);
      setPreviewInvoice(updated);
      resetForm(existingInvoices.map((x) => (x.id === updated.id ? updated : x)));
      return;
    }

    const nextInvNo = invoiceNo.trim() || generateNextCarryInvoiceNo(existingInvoices);
    const created: CarryInvoice = {
      id: `ci_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      invoiceNo: nextInvNo,
      date: date || today,
      customerName: cleanCustomer,
      boxCount: boxes,
      via,
      totalWeightKg: weight,
      ratePerKg: rate,
      amount,
      note: note.trim(),
      createdAt: nowTime,
      createdAtMs: Date.now(),
      createdBy: currentUser.name,
      createdByEmail: currentUser.email,
    };
    onAddCarryInvoice(created);
    setStatusMessage(t.carryInvoiceSaved);
    setPreviewInvoice(created);
    resetForm([created, ...existingInvoices]);
  };

  const handleStartEdit = (inv: CarryInvoice) => {
    if (!isOwner) return;
    setEditingId(inv.id);
    setInvoiceNo(inv.invoiceNo);
    setDate(inv.date);
    setCustomerName(inv.customerName);
    setBoxCount(String(inv.boxCount));
    setVia(inv.via);
    setTotalWeightKg(String(inv.totalWeightKg));
    setRatePerKg(String(inv.ratePerKg));
    setNote(inv.note || '');
    setFormError('');
    setStatusMessage(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget || !isOwner) return;
    onDeleteCarryInvoice(deleteTarget.id);
    setStatusMessage(t.carryInvoiceDeleted);
    setDeleteTarget(null);
    if (previewInvoice?.id === deleteTarget.id) setPreviewInvoice(null);
  };

  const buildWhatsAppHref = (inv: CarryInvoice): string => {
    const lines =
      language === 'ur'
        ? [
            `*${db.settings.companyName}*`,
            `*کیری انوائس*`,
            `انوائس نمبر: ${inv.invoiceNo}`,
            `تاریخ: ${inv.date}`,
            `کسٹمر: ${inv.customerName}`,
            `بکس/بیل کی تعداد: ${inv.boxCount}`,
            `ذریعہ: ${viaLabel(inv.via)}`,
            `کل وزن: ${inv.totalWeightKg} kg`,
            `ریٹ: Rs ${inv.ratePerKg.toLocaleString('en-PK')}/kg`,
            `*کل رقم: Rs ${Math.round(inv.amount).toLocaleString('en-PK')}*`,
            inv.note ? `نوٹ: ${inv.note}` : '',
            '',
            'شکریہ',
            'نوٹ: براہ کرم یہ بل نقد ادا کریں۔',
          ]
        : [
            `*${db.settings.companyName}*`,
            `*Carry Invoice*`,
            `Invoice No: ${inv.invoiceNo}`,
            `Date: ${inv.date}`,
            `Customer: ${inv.customerName}`,
            `No. of Box/Bale: ${inv.boxCount}`,
            `Via: ${inv.via}`,
            `Total Weight: ${inv.totalWeightKg} kg`,
            `Rate: Rs ${inv.ratePerKg.toLocaleString('en-PK')}/kg`,
            `*Total Amount: Rs ${Math.round(inv.amount).toLocaleString('en-PK')}*`,
            inv.note ? `Note: ${inv.note}` : '',
            '',
            'Thank You',
            'Note: Please pay this bill in cash.',
          ];
    return `https://wa.me/?text=${encodeURIComponent(lines.filter(Boolean).join('\n'))}`;
  };

  return (
    <div className="space-y-5">
      {/* Header & Form */}
      <div className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#D4AF37]" />
              {t.carryInvoice}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">{t.carryInvoiceDesc}</p>
            <p className="text-[11px] text-emerald-300 mt-1">{t.carryInvoiceStockNote}</p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => resetForm()}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#D4AF37]"
            >
              {t.cancelEdit}
            </button>
          )}
        </div>

        {statusMessage && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2.5 text-xs font-semibold text-emerald-200"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="flex-1">{statusMessage}</span>
            <button type="button" onClick={() => setStatusMessage(null)} aria-label={t.close}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.invoiceNo}</label>
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                dir="ltr"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-[#D4AF37] min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.date} *</label>
              <input
                type="date"
                value={toInputDateValue(date)}
                onChange={(e) => setDate(fromInputDateValue(e.target.value))}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-300 mb-1">{t.customer} *</label>
              <input
                type="text"
                list="carry-invoice-customers"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={t.customer}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                required
              />
              <datalist id="carry-invoice-customers">
                {customerNames.map((nm) => (
                  <option key={nm} value={nm} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.noOfBoxBale} *</label>
              <input
                type="number"
                step="1"
                min="1"
                value={boxCount}
                onChange={(e) => setBoxCount(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.via} *</label>
              <select
                value={via}
                onChange={(e) => setVia(e.target.value as FreightMode)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              >
                <option value="By Sea">{t.bySea}</option>
                <option value="By Air">{t.byAir}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.totalWeightKg} *</label>
              <input
                type="number"
                step="any"
                min="0"
                value={totalWeightKg}
                onChange={(e) => setTotalWeightKg(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.ratePerKg} *</label>
              <input
                type="number"
                step="any"
                min="0"
                value={ratePerKg}
                onChange={(e) => setRatePerKg(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                required
              />
            </div>

            <div className="rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3 py-2 flex flex-col justify-center">
              <span className="text-[11px] font-semibold text-[#D4AF37]">{t.amount}</span>
              <span className="font-mono-num text-lg font-bold text-white">
                {formatPKR(computedAmount)}
              </span>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs text-slate-300 mb-1">
                {t.note} ({t.optional})
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.note}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-semibold text-red-300">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            {editingId ? t.saveChanges : t.saveCarryInvoice}
          </button>
        </form>
      </div>

      {/* Filters & Summary */}
      <div className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.search}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] ps-9 pe-3 py-2 text-xs text-white min-h-[40px]"
            />
          </div>
          <input
            type="date"
            aria-label={t.dateFrom}
            value={toInputDateValue(dateFrom)}
            onChange={(e) => setDateFrom(e.target.value ? fromInputDateValue(e.target.value) : '')}
            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
          />
          <input
            type="date"
            aria-label={t.dateTo}
            value={toInputDateValue(dateTo)}
            onChange={(e) => setDateTo(e.target.value ? fromInputDateValue(e.target.value) : '')}
            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <span>
            {t.rows}: <strong className="font-mono-num text-white">{filteredInvoices.length}</strong>
          </span>
          <span>
            {t.totalWeightKg}:{' '}
            <strong className="font-mono-num text-sky-300">{totalFilteredWeight} kg</strong>
          </span>
          <span>
            {t.totalAmount}:{' '}
            <strong className="font-mono-num text-[#D4AF37]">{formatPKR(totalFilteredAmount)}</strong>
          </span>
        </div>
      </div>

      {/* Saved List */}
      <div className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-5 overflow-x-auto">
        <p className="text-[11px] text-slate-400 mb-3">
          {isOwner ? t.ownerCanEditDeleteNote : t.staffViewOnlyNote}
        </p>
        <table className="w-full text-xs text-start border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
              <th className="py-2.5 px-3">{t.date}</th>
              <th className="py-2.5 px-3">{t.invoiceNo}</th>
              <th className="py-2.5 px-3">{t.customer}</th>
              <th className="py-2.5 px-3 text-center">{t.noOfBoxBale}</th>
              <th className="py-2.5 px-3">{t.via}</th>
              <th className="py-2.5 px-3 text-end">{t.totalWeightKg}</th>
              <th className="py-2.5 px-3 text-end">{t.amount}</th>
              <th className="py-2.5 px-3 text-center">{t.actions}</th>
            </tr>
          </thead>
          <tbody>
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-6 text-center text-slate-400">
                  {t.noCarryInvoices}
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv) => (
                <tr key={inv.id} className="border-b border-[#243B61]/70">
                  <td className="py-2.5 px-3 font-mono-num">{inv.date}</td>
                  <td className="py-2.5 px-3 font-mono-num font-bold text-[#D4AF37]">{inv.invoiceNo}</td>
                  <td className="py-2.5 px-3 font-semibold text-white">{inv.customerName}</td>
                  <td className="py-2.5 px-3 text-center font-mono-num">{inv.boxCount}</td>
                  <td className="py-2.5 px-3">{viaLabel(inv.via)}</td>
                  <td className="py-2.5 px-3 text-end font-mono-num">{inv.totalWeightKg} kg</td>
                  <td className="py-2.5 px-3 text-end font-mono-num font-bold text-emerald-300">
                    {formatPKR(inv.amount)}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        aria-label={t.open}
                        onClick={() => setPreviewInvoice(inv)}
                        className="p-1.5 rounded border border-[#243B61] text-sky-300 hover:border-sky-400"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={buildWhatsAppHref(inv)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t.shareWhatsApp}
                        className="p-1.5 rounded border border-emerald-500/40 text-emerald-300 hover:border-emerald-400"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                      {isOwner && (
                        <>
                          <button
                            type="button"
                            aria-label={t.edit}
                            onClick={() => handleStartEdit(inv)}
                            className="p-1.5 rounded border border-[#243B61] text-[#D4AF37]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={t.delete}
                            onClick={() => setDeleteTarget(inv)}
                            className="p-1.5 rounded border border-red-500/40 text-red-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Printable Carry Invoice Modal */}
      {previewInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.carryInvoice}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto"
        >
          <div className="w-full max-w-xl rounded-2xl border border-[#D4AF37]/60 bg-white text-slate-900 shadow-2xl overflow-hidden">
            {/* Non-print toolbar */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2 bg-[#0A1628] px-4 py-3 text-white border-b border-[#243B61]">
              <span className="text-sm font-bold text-[#D4AF37]">
                {t.carryInvoice} · {previewInvoice.invoiceNo}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#0A1628]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {t.printDownloadPdf}
                </button>
                <a
                  href={buildWhatsAppHref(previewInvoice)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-bold text-[#0A1628]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  {t.whatsapp}
                </a>
                <button
                  type="button"
                  aria-label={t.close}
                  onClick={() => setPreviewInvoice(null)}
                  className="p-1 text-slate-300 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Content */}
            <div className="p-6 sm:p-8 space-y-5 bg-white text-slate-900">
              <div className="flex items-center justify-between gap-4 border-b-2 border-[#0A1628] pb-4">
                <div className="flex items-center gap-3 min-w-0">
                  {db.settings.logoUrl ? (
                    <img
                      src={db.settings.logoUrl}
                      alt={db.settings.companyName}
                      className="h-14 w-14 rounded-lg object-contain border border-slate-200 p-1 bg-white shrink-0"
                    />
                  ) : (
                    <img
                      src="/icon-192.png"
                      alt={db.settings.companyName}
                      className="h-14 w-14 rounded-lg object-contain shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <h2 className="text-xl font-extrabold text-[#0A1628] truncate">
                      {db.settings.companyName}
                    </h2>
                    {db.settings.phone && (
                      <p className="text-xs text-slate-600" dir="ltr">
                        {db.settings.phone}
                      </p>
                    )}
                    {db.settings.city && (
                      <p className="text-xs text-slate-600">{db.settings.city}</p>
                    )}
                  </div>
                </div>
                <div className="text-end shrink-0">
                  <h3 className="text-lg font-extrabold text-[#B89020]">{t.carryInvoice}</h3>
                  <p className="text-xs font-mono-num text-slate-700">
                    {t.invoiceNo}: <strong>{previewInvoice.invoiceNo}</strong>
                  </p>
                  <p className="text-xs font-mono-num text-slate-700">
                    {t.date}: <strong>{previewInvoice.date}</strong>
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                <span className="text-slate-500 font-medium">{t.customer}: </span>
                <strong className="text-[#0A1628]">{previewInvoice.customerName}</strong>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-[#0A1628] text-white">
                      <th className="border border-slate-300 px-3 py-2.5 text-center">
                        {t.noOfBoxBale}
                      </th>
                      <th className="border border-slate-300 px-3 py-2.5 text-center">
                        {t.via}
                      </th>
                      <th className="border border-slate-300 px-3 py-2.5 text-end">
                        {t.totalWeightKg}
                      </th>
                      <th className="border border-slate-300 px-3 py-2.5 text-end">
                        {t.ratePerKg}
                      </th>
                      <th className="border border-slate-300 px-3 py-2.5 text-end">
                        {t.amount}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 px-3 py-3 text-center font-mono-num font-semibold">
                        {previewInvoice.boxCount}
                      </td>
                      <td className="border border-slate-300 px-3 py-3 text-center font-semibold">
                        {viaLabel(previewInvoice.via)}
                      </td>
                      <td className="border border-slate-300 px-3 py-3 text-end font-mono-num">
                        {previewInvoice.totalWeightKg} kg
                      </td>
                      <td className="border border-slate-300 px-3 py-3 text-end font-mono-num">
                        {formatPKR(previewInvoice.ratePerKg)}
                      </td>
                      <td className="border border-slate-300 px-3 py-3 text-end font-mono-num font-bold">
                        {formatPKR(previewInvoice.amount)}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-amber-50">
                      <td
                        colSpan={4}
                        className="border border-slate-300 px-3 py-3 text-end font-bold text-[#0A1628]"
                      >
                        {t.totalAmount}
                      </td>
                      <td className="border border-slate-300 px-3 py-3 text-end font-mono-num text-base font-extrabold text-[#0A1628]">
                        {formatPKR(previewInvoice.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {previewInvoice.note && (
                <p className="text-xs text-slate-600">
                  <strong>{t.note}:</strong> {previewInvoice.note}
                </p>
              )}

              <div className="border-t border-slate-300 pt-4 text-center space-y-1">
                <p className="text-base font-bold text-[#0A1628]">{t.thankYou}</p>
                <p className="text-xs font-semibold text-slate-700">{t.carryInvoiceFooterNote}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Owner Delete Confirm Modal */}
      {deleteTarget && isOwner && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-red-500/50 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-red-300">{t.delete}</h3>
            <p className="text-xs text-slate-200">
              {deleteTarget.invoiceNo} — {deleteTarget.customerName} ({formatPKR(deleteTarget.amount)})
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
