import React, { useMemo, useState } from 'react';
import { MessageCircle, Pencil, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import type { ABMSDatabase, PartyRecord, UserAccount } from '../types/abms';
import {
  buildVendorLedgerRows,
  collectNaGemsMissingRateGroups,
  computeNaGemsVendorPkrSummary,
  computePartyBalance,
  formatPKR,
  getSaleGrandTotal,
} from '../utils/calculations';
import { translatePaymentMethod, useUI } from '../utils/i18n';
import { sortPartiesAZ } from '../utils/itemSort';
import {
  computeVendorGoodsReturnRmb,
  computeVendorPurchaseRmb,
  formatRmbAmountPrecise,
  getActiveSaleReturns,
} from '../utils/stockMovements';

interface PartyLedgerScreenProps {
  mode: 'vendor' | 'customer';
  db: ABMSDatabase;
  currentUser: UserAccount;
  isNaGemsWorkspace?: boolean;
  onUpdatePurchaseRmbRates?: (payload: {
    purchaseIds: string[];
    rmbRate: number;
    label?: string;
  }) => Promise<void> | void;
  onAddParty: (party: PartyRecord) => void;
  onUpdateParty: (party: PartyRecord) => void;
  onDeleteParty: (id: string) => void;
}

export const PartyLedgerScreen: React.FC<PartyLedgerScreenProps> = ({
  mode,
  db,
  currentUser,
  isNaGemsWorkspace = false,
  onUpdatePurchaseRmbRates,
  onAddParty,
  onUpdateParty,
  onDeleteParty,
}) => {
  const { language, t } = useUI();
  const [search, setSearch] = useState('');
  const [editingPartyId, setEditingPartyId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [billingAddress, setBillingAddress] = useState('');
  const [email, setEmail] = useState('');
  const [ntnCnic, setNtnCnic] = useState('');
  const [ledgerParty, setLedgerParty] = useState<PartyRecord | null>(null);
  const [pendingDeleteParty, setPendingDeleteParty] = useState<PartyRecord | null>(null);
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [savingRateKey, setSavingRateKey] = useState<string | null>(null);
  const [rateFeedback, setRateFeedback] = useState<string | null>(null);

  const canEdit = currentUser.role === 'Owner' || currentUser.permissions.canEdit;
  const canDelete = currentUser.role === 'Owner' || currentUser.permissions.canDelete;
  const activeSaleReturns = useMemo(
    () => getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds),
    [db.saleReturns, db.cancelledSaleReturnIds],
  );
  const isCustomer = mode === 'customer';
  const isNaGemsVendorPkrMode = mode === 'vendor' && isNaGemsWorkspace;
  const title = isCustomer ? t.customersTitle : t.vendorsTitle;

  const missingRateGroups = useMemo(
    () =>
      isNaGemsVendorPkrMode
        ? collectNaGemsMissingRateGroups(db.purchases, db.parties)
        : [],
    [isNaGemsVendorPkrMode, db.purchases, db.parties],
  );

  const totalMissingRateCount = useMemo(
    () => missingRateGroups.reduce((sum, g) => sum + g.purchaseCount, 0),
    [missingRateGroups],
  );

  const handleSaveRmbRate = async (
    key: string,
    purchaseIds: string[],
    rawRate: string,
    label?: string,
  ) => {
    if (!onUpdatePurchaseRmbRates || purchaseIds.length === 0) return;
    const parsed = Number((rawRate || '').trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setRateFeedback('Sahi positive PKR rate dalein (misal: 43.10).');
      return;
    }
    setSavingRateKey(key);
    setRateFeedback(null);
    try {
      await onUpdatePurchaseRmbRates({ purchaseIds, rmbRate: parsed, label });
      setRateDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setRateFeedback(
        `${purchaseIds.length} bill par rate ${parsed} PKR/RMB save ho gaya. Asal quantity aur RMB raqam mehfooz hai.`,
      );
    } finally {
      setSavingRateKey(null);
    }
  };

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = db.parties
      .filter((p) => p.type === mode)
      .filter((p) =>
        !q
          ? true
          : [p.name, p.phone, p.city, p.billingAddress || '', p.email || '', p.ntnCnic || '']
              .join(' ')
              .toLowerCase()
              .includes(q),
      );
    return sortPartiesAZ(matched);
  }, [db.parties, mode, search]);

  const resetForm = () => {
    setEditingPartyId(null);
    setName('');
    setPhone('');
    setCity('');
    setOpeningBalance('0');
    setBillingAddress('');
    setEmail('');
    setNtnCnic('');
  };

  const handleStartEdit = (party: PartyRecord) => {
    setEditingPartyId(party.id);
    setName(party.name);
    setPhone(party.phone || '');
    setCity(party.city || '');
    setOpeningBalance(String(party.openingBalance ?? 0));
    setBillingAddress(party.billingAddress || '');
    setEmail(party.email || '');
    setNtnCnic(party.ntnCnic || '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const payload: PartyRecord = {
      id: editingPartyId || `${mode}_${Date.now()}`,
      type: mode,
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
      openingBalance: Number(openingBalance) || 0,
      ...(isCustomer
        ? {
            billingAddress: billingAddress.trim(),
            email: email.trim(),
            ntnCnic: ntnCnic.trim(),
          }
        : {}),
    };

    if (editingPartyId) {
      onUpdateParty(payload);
    } else {
      onAddParty(payload);
    }
    resetForm();
  };

  const handleWhatsAppLedger = (party: PartyRecord) => {
    const pkrSummary = isNaGemsVendorPkrMode
      ? computeNaGemsVendorPkrSummary(
          party,
          db.purchases,
          db.vendorPayments || [],
          db.goodsReturns || [],
        )
      : null;
    const bal = computePartyBalance(
      party,
      db.sales,
      db.purchases,
      activeSaleReturns,
      db.vendorPayments || [],
      db.customerReceivings || [],
      db.carryInvoices || [],
    );
    const billedVal = pkrSummary ? pkrSummary.totalBilledPkr : bal.totalBilled;
    const paidVal = pkrSummary ? pkrSummary.totalPaidPkr : bal.totalPaid;
    const closingVal = pkrSummary ? pkrSummary.balancePkr : bal.balance;
    const lines = [
      `*N.A GEM'S — ${mode === 'vendor' ? 'Vendor' : 'Customer'} Ledger*`,
      `Name: ${party.name}`,
      `City: ${party.city || '—'} | Phone: ${party.phone || '—'}`,
      ...(party.billingAddress ? [`Billing Address: ${party.billingAddress}`] : []),
      ...(party.ntnCnic ? [`NTN/CNIC: ${party.ntnCnic}`] : []),
      `Opening Balance: ${formatPKR(party.openingBalance)}`,
      `Total Billed: ${formatPKR(billedVal)}`,
      ...(mode === 'customer' && bal.totalReturned > 0
        ? [`Sale Returns Credit: -${formatPKR(bal.totalReturned)}`]
        : []),
      `Total Paid: ${formatPKR(paidVal)}`,
      `*Closing Balance: ${formatPKR(closingVal)}*`,
      ...(pkrSummary && pkrSummary.missingRatePurchaseCount > 0
        ? [
            `Note: ${pkrSummary.missingRatePurchaseCount} RMB bills (${formatRmbAmountPrecise(
              pkrSummary.missingRateRmbAmount,
            )}) ka rate abhi lagana baqi hai.`,
          ]
        : []),
    ];
    const anchor = document.createElement('a');
    anchor.href = `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white">
            {editingPartyId
              ? isCustomer ? t.editCustomer : t.editVendor
              : isCustomer ? t.addCustomer : t.addVendor}
          </h2>
          {editingPartyId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              {t.cancelEdit}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label htmlFor="party-name" className="block text-xs text-slate-300 mb-1">
              {isCustomer ? t.customer : t.vendor} {t.nameLabel} *
            </label>
            <input
              id="party-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`${isCustomer ? t.customer : t.vendor} ${t.nameLabel} *`}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              required
            />
          </div>
          <div>
            <label htmlFor="party-phone" className="block text-xs text-slate-300 mb-1">
              {t.phoneLabel}
            </label>
            <input
              id="party-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t.phoneLabel}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            />
          </div>
          <div>
            <label htmlFor="party-city" className="block text-xs text-slate-300 mb-1">
              {t.city}
            </label>
            <input
              id="party-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder={t.city}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            />
          </div>
          <div>
            <label htmlFor="party-opening" className="block text-xs text-slate-300 mb-1">
              {t.openingBalance}
            </label>
            <input
              id="party-opening"
              type="number"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              placeholder={t.openingBalance}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
        </div>

        {isCustomer && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="customer-billing-address" className="block text-xs text-slate-300 mb-1">
                {t.billingAddress}
              </label>
              <textarea
                id="customer-billing-address"
                rows={3}
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                placeholder={t.billingAddress}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="customer-email" className="block text-xs text-slate-300 mb-1">
                {t.email} ({t.optional})
              </label>
              <input
                id="customer-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@example.com"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="customer-ntn" className="block text-xs text-slate-300 mb-1">
                {t.ntnGst} ({t.optional})
              </label>
              <input
                id="customer-ntn"
                type="text"
                value={ntnCnic}
                onChange={(e) => setNtnCnic(e.target.value)}
                placeholder={t.ntnGst}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] min-h-[42px] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {editingPartyId
            ? t.saveChangesBtn
            : isCustomer ? t.addCustomer : t.addVendor}
        </button>
      </form>

      <div className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">{title} ({list.length})</h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label={`Search ${title}`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`${t.search}...`}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-sm text-white min-h-[40px]"
            />
          </div>
        </div>

        {isNaGemsVendorPkrMode && (missingRateGroups.length > 0 || rateFeedback) && (
          <div className="rounded-lg border border-amber-400/60 bg-[#1B2235] p-3.5 space-y-2.5 text-xs">
            {missingRateGroups.length > 0 && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-amber-300">
                    RMB → PKR Rate Baqi ({totalMissingRateCount} purchases)
                  </div>
                  <span className="text-[11px] text-amber-100/80">
                    System khud andaza ya aaj ka rate nahi lagata — asli purchase rate dalein:
                  </span>
                </div>
                <div className="space-y-2">
                  {missingRateGroups.map((grp) => {
                    const draftKey = `grp:${grp.key}`;
                    const busy = savingRateKey === draftKey;
                    return (
                      <div
                        key={grp.key}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-[#243B61] bg-[#0A1628] p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white break-words">
                            {grp.vendorName}{' '}
                            <span className="text-[#D4AF37]">· Batch {grp.batch}</span>
                          </div>
                          <div className="text-[11px] text-slate-300 font-mono-num">
                            {grp.purchaseCount} bills · {formatRmbAmountPrecise(grp.totalRmb)} (rate nahi laga)
                          </div>
                        </div>
                        {canEdit && onUpdatePurchaseRmbRates && (
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="number"
                              step="0.0001"
                              min="0"
                              aria-label={`PKR rate for ${grp.vendorName} Batch ${grp.batch}`}
                              value={rateDrafts[draftKey] ?? ''}
                              onChange={(e) =>
                                setRateDrafts((prev) => ({
                                  ...prev,
                                  [draftKey]: e.target.value,
                                }))
                              }
                              placeholder="PKR rate (e.g. 43.10)"
                              className="w-36 rounded border border-[#243B61] bg-[#13233F] px-2.5 py-1.5 text-xs font-mono-num text-white placeholder-slate-400 focus:border-[#D4AF37] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleSaveRmbRate(
                                  draftKey,
                                  grp.purchaseIds,
                                  rateDrafts[draftKey] ?? '',
                                  `${grp.vendorName} Batch ${grp.batch}`,
                                )
                              }
                              className="rounded bg-[#D4AF37] px-3 py-1.5 text-[11px] font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60 whitespace-nowrap"
                            >
                              {busy ? 'Saving...' : 'Rate Lagao'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            {rateFeedback && (
              <div className="text-[11px] font-semibold text-emerald-300">{rateFeedback}</div>
            )}
          </div>
        )}

        {/* Mobile Card View: full name visible with zero left/right clipping */}
        <div className="md:hidden space-y-2.5" dir="ltr">
          {list.map((p) => {
            const pkrSummary = isNaGemsVendorPkrMode
              ? computeNaGemsVendorPkrSummary(
                  p,
                  db.purchases,
                  db.vendorPayments || [],
                  db.goodsReturns || [],
                )
              : null;
            const bal = computePartyBalance(
              p,
              db.sales,
              db.purchases,
              activeSaleReturns,
              db.vendorPayments || [],
              db.customerReceivings || [],
              db.carryInvoices || [],
            );
            const purRmb =
              !isNaGemsVendorPkrMode && mode === 'vendor'
                ? computeVendorPurchaseRmb(p.name, db.purchases, p.id)
                : 0;
            const retRmb =
              !isNaGemsVendorPkrMode && mode === 'vendor'
                ? computeVendorGoodsReturnRmb(p.name, p.id, db.goodsReturns)
                : 0;
            const netRmb = purRmb - retRmb;
            const hasRmb = purRmb > 0 || retRmb > 0;
            const hasPkrBilled = bal.totalBilled > 0;
            const hasPkrBal = bal.balance !== 0;

            return (
              <div
                key={`m_${p.id}`}
                className="rounded-lg border border-[#243B61] bg-[#0A1628]/80 p-3 space-y-2 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white break-words whitespace-normal leading-snug">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 break-words">
                      {[p.phone || '', p.city || ''].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </div>
                </div>
                {pkrSummary ? (
                  <div className="grid grid-cols-3 gap-2 rounded-md border border-[#243B61]/70 bg-[#0F1E36] px-2.5 py-2 text-[11px]">
                    <div>
                      <div className="text-[10px] text-slate-400">{t.billed}</div>
                      <div className="font-mono-num font-semibold text-white">
                        {formatPKR(pkrSummary.totalBilledPkr)}
                      </div>
                      {pkrSummary.missingRatePurchaseCount > 0 && (
                        <div className="text-[10px] font-semibold text-amber-300 mt-0.5">
                          {pkrSummary.missingRatePurchaseCount} bill rate baqi
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">{t.paid}</div>
                      <div className="font-mono-num text-slate-200">
                        {formatPKR(pkrSummary.totalPaidPkr)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">{t.balance}</div>
                      <div
                        className={`font-mono-num font-bold ${
                          pkrSummary.balancePkr > 0 ? 'text-red-300' : 'text-emerald-300'
                        }`}
                      >
                        {formatPKR(pkrSummary.balancePkr)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 rounded-md border border-[#243B61]/70 bg-[#0F1E36] px-2.5 py-2 text-[11px]">
                    <div>
                      <div className="text-[10px] text-slate-400">{t.billed}</div>
                      {hasPkrBilled && (
                        <div className="font-mono-num font-semibold text-white">
                          {formatPKR(bal.totalBilled)}
                        </div>
                      )}
                      {hasRmb && (
                        <div className="font-mono-num font-semibold text-[#F5E6B3]">
                          {formatRmbAmountPrecise(purRmb)}
                        </div>
                      )}
                      {!hasPkrBilled && !hasRmb && (
                        <div className="font-mono-num text-slate-300">{formatPKR(0)}</div>
                      )}
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">{t.paid}</div>
                      <div className="font-mono-num text-slate-200">{formatPKR(bal.totalPaid)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">{t.balance}</div>
                      {(hasPkrBal || !hasRmb) && (
                        <div
                          className={`font-mono-num font-bold ${
                            bal.balance > 0 ? 'text-red-300' : 'text-emerald-300'
                          }`}
                        >
                          {formatPKR(bal.balance)}
                        </div>
                      )}
                      {hasRmb && (
                        <div
                          className={`font-mono-num font-bold ${
                            netRmb > 0 ? 'text-amber-300' : 'text-emerald-300'
                          }`}
                        >
                          {formatRmbAmountPrecise(netRmb)}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {canEdit && (
                    <button
                      type="button"
                      aria-label={`Edit ${p.name}`}
                      onClick={() => handleStartEdit(p)}
                      className="inline-flex items-center gap-1 rounded border border-[#243B61] bg-[#13233F] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#D4AF37]"
                    >
                      <Pencil className="w-3 h-3 text-[#D4AF37]" />
                      {t.edit}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLedgerParty(p)}
                    className="inline-flex items-center gap-1 rounded bg-[#D4AF37] px-2.5 py-1.5 text-[11px] font-bold text-[#0A1628] cursor-pointer"
                  >
                    <Printer className="w-3 h-3" />
                    {mode === 'vendor' ? 'Ledger' : t.printPdf}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWhatsAppLedger(p)}
                    className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200"
                  >
                    <MessageCircle className="w-3 h-3" />
                    {t.whatsapp}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      aria-label={`${t.delete} ${p.name}`}
                      onClick={() => setPendingDeleteParty(p)}
                      className="ml-auto p-1.5 rounded border border-red-500/40 text-red-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto" dir="ltr">
          <table className="w-full text-[11px] text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                <th className="py-1.5 px-2 whitespace-nowrap">{t.nameLabel}</th>
                <th className="py-1.5 px-2 whitespace-nowrap">{t.phoneLabel}</th>
                <th className="py-1.5 px-2 whitespace-nowrap">{t.city}</th>
                {isCustomer && <th className="py-1.5 px-2 whitespace-nowrap">{t.billingAddress}</th>}
                <th className="py-1.5 px-2 text-right whitespace-nowrap">{t.billed}</th>
                {isCustomer && <th className="py-1.5 px-2 text-right whitespace-nowrap">{t.returnsCol}</th>}
                <th className="py-1.5 px-2 text-right whitespace-nowrap">{t.paid}</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap">{t.balance}</th>
                <th className="py-1.5 px-2 whitespace-nowrap">{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const pkrSummary = isNaGemsVendorPkrMode
                  ? computeNaGemsVendorPkrSummary(
                      p,
                      db.purchases,
                      db.vendorPayments || [],
                      db.goodsReturns || [],
                    )
                  : null;
                const bal = computePartyBalance(
                  p,
                  db.sales,
                  db.purchases,
                  activeSaleReturns,
                  db.vendorPayments || [],
                  db.customerReceivings || [],
                  db.carryInvoices || [],
                );
                const purRmb =
                  !isNaGemsVendorPkrMode && mode === 'vendor'
                    ? computeVendorPurchaseRmb(p.name, db.purchases, p.id)
                    : 0;
                const retRmb =
                  !isNaGemsVendorPkrMode && mode === 'vendor'
                    ? computeVendorGoodsReturnRmb(p.name, p.id, db.goodsReturns)
                    : 0;
                const netRmb = purRmb - retRmb;
                const hasRmb = purRmb > 0 || retRmb > 0;
                const addressTitle = [
                  p.billingAddress || '',
                  p.email ? `Email: ${p.email}` : '',
                  p.ntnCnic ? `NTN/CNIC: ${p.ntnCnic}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <tr key={p.id} className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60">
                    <td
                      className="py-1.5 px-2 font-semibold text-white whitespace-normal break-words min-w-[190px]"
                      title={p.name}
                    >
                      {p.name}
                    </td>
                    <td className="py-1.5 px-2 font-mono-num whitespace-nowrap">{p.phone || '—'}</td>
                    <td className="py-1.5 px-2 whitespace-nowrap">{p.city || '—'}</td>
                    {isCustomer && (
                      <td
                        className="py-1.5 px-2 max-w-[200px] truncate text-slate-300 whitespace-nowrap"
                        title={addressTitle || undefined}
                      >
                        {p.billingAddress || p.email || p.ntnCnic || '—'}
                      </td>
                    )}
                    {pkrSummary ? (
                      <>
                        <td className="py-1.5 px-2 text-right font-mono-num whitespace-nowrap">
                          <div>{formatPKR(pkrSummary.totalBilledPkr)}</div>
                          {pkrSummary.missingRatePurchaseCount > 0 && (
                            <div className="text-[10px] font-semibold text-amber-300">
                              {pkrSummary.missingRatePurchaseCount} bill rate baqi
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-num whitespace-nowrap">
                          {formatPKR(pkrSummary.totalPaidPkr)}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono-num font-bold whitespace-nowrap ${
                            pkrSummary.balancePkr > 0 ? 'text-red-300' : 'text-emerald-300'
                          }`}
                        >
                          {formatPKR(pkrSummary.balancePkr)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-1.5 px-2 text-right font-mono-num whitespace-nowrap">
                          {(bal.totalBilled > 0 || !hasRmb) && <div>{formatPKR(bal.totalBilled)}</div>}
                          {hasRmb && (
                            <div className="text-[10px] font-semibold text-[#F5E6B3]">
                              {formatRmbAmountPrecise(purRmb)}
                            </div>
                          )}
                        </td>
                        {isCustomer && (
                          <td className="py-1.5 px-2 text-right font-mono-num text-sky-300 whitespace-nowrap">
                            {bal.totalReturned > 0 ? `-${formatPKR(bal.totalReturned)}` : '—'}
                          </td>
                        )}
                        <td className="py-1.5 px-2 text-right font-mono-num whitespace-nowrap">{formatPKR(bal.totalPaid)}</td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono-num font-bold whitespace-nowrap ${
                            bal.balance > 0 ? 'text-red-300' : 'text-emerald-300'
                          }`}
                        >
                          {(bal.balance !== 0 || !hasRmb) && <div>{formatPKR(bal.balance)}</div>}
                          {hasRmb && (
                            <div
                              className={`text-[10px] font-bold ${
                                netRmb > 0 ? 'text-amber-300' : 'text-emerald-300'
                              }`}
                            >
                              {formatRmbAmountPrecise(netRmb)}
                            </div>
                          )}
                        </td>
                      </>
                    )}
                    <td className="py-1.5 px-2 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canEdit && (
                          <button
                            type="button"
                            aria-label={`Edit ${p.name}`}
                            onClick={() => handleStartEdit(p)}
                            className="inline-flex items-center gap-1 rounded border border-[#243B61] bg-[#0A1628] px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-[#D4AF37] whitespace-nowrap shrink-0"
                          >
                            <Pencil className="w-3 h-3 text-[#D4AF37]" />
                            {t.edit}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setLedgerParty(p)}
                          className="inline-flex items-center gap-1 rounded bg-[#D4AF37] px-2 py-1 text-[10px] font-bold text-[#0A1628] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          {mode === 'vendor' ? 'Ledger' : t.printPdf}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWhatsAppLedger(p)}
                          className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950/50 px-2 py-1 text-[10px] font-semibold text-emerald-200 whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-3 h-3" />
                          {t.whatsapp}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            aria-label={`${t.delete} ${p.name}`}
                            onClick={() => setPendingDeleteParty(p)}
                            className="p-1 rounded border border-red-500/40 text-red-300"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Ledger Modal */}
      {ledgerParty && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 p-4 overflow-y-auto flex items-start justify-center"
        >
          <div className="w-full max-w-2xl">
            <div className="no-print mb-3 flex justify-between items-center rounded-xl border border-[#243B61] bg-[#13233F] px-4 py-3">
              <span className="text-xs font-semibold text-[#D4AF37]">
                {t.completeLedger} · {ledgerParty.name}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#0A1628]"
                >
                  {t.printPdf}
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerParty(null)}
                  className="rounded-lg border border-[#243B61] px-3 py-1.5 text-xs text-slate-200"
                >
                  {t.close}
                </button>
              </div>
            </div>
            <div className="abms-print-surface bg-white text-black rounded-lg p-6">
              <h2 className="text-xl font-bold">{db.settings.companyName} — {t.completeLedger}</h2>
              <p className="text-xs text-neutral-700 mt-1">
                {mode === 'vendor' ? t.vendor : t.customer}: <strong>{ledgerParty.name}</strong> ·{' '}
                {ledgerParty.city} · {ledgerParty.phone}
              </p>
              {ledgerParty.billingAddress && (
                <p className="text-xs text-neutral-700 mt-0.5 whitespace-pre-line">
                  {t.billingAddress}: {ledgerParty.billingAddress}
                </p>
              )}
              {(ledgerParty.email || ledgerParty.ntnCnic) && (
                <p className="text-xs text-neutral-700 mt-0.5">
                  {ledgerParty.email ? `${t.email}: ${ledgerParty.email} ` : ''}
                  {ledgerParty.ntnCnic ? `· ${t.ntnGst}: ${ledgerParty.ntnCnic}` : ''}
                </p>
              )}
              {isNaGemsVendorPkrMode &&
                (() => {
                  const vSummary = computeNaGemsVendorPkrSummary(
                    ledgerParty,
                    db.purchases,
                    db.vendorPayments || [],
                    db.goodsReturns || [],
                  );
                  if (vSummary.missingRatePurchaseCount === 0) return null;
                  const bulkKey = `vendor_modal:${ledgerParty.id}`;
                  const bulkBusy = savingRateKey === bulkKey;
                  return (
                    <div className="no-print mt-3 rounded-lg border border-amber-400 bg-amber-50 p-3 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-bold">
                          {vSummary.missingRatePurchaseCount} RMB bill ka rate nahi laga
                        </span>{' '}
                        ({formatRmbAmountPrecise(vSummary.missingRateRmbAmount)}). Neeche ek rate sab par lagayein ya har line par alag dalein:
                      </div>
                      {canEdit && onUpdatePurchaseRmbRates && (
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
                            step="0.0001"
                            min="0"
                            aria-label={`Bulk PKR rate for ${ledgerParty.name}`}
                            value={rateDrafts[bulkKey] ?? ''}
                            onChange={(e) =>
                              setRateDrafts((prev) => ({ ...prev, [bulkKey]: e.target.value }))
                            }
                            placeholder="Rate (e.g. 43.10)"
                            className="w-32 rounded border border-amber-500 bg-white px-2 py-1 text-xs font-mono-num text-black"
                          />
                          <button
                            type="button"
                            disabled={bulkBusy}
                            onClick={() =>
                              handleSaveRmbRate(
                                bulkKey,
                                vSummary.missingRatePurchaseIds,
                                rateDrafts[bulkKey] ?? '',
                                ledgerParty.name,
                              )
                            }
                            className="rounded bg-amber-600 px-3 py-1 text-[11px] font-bold text-white disabled:opacity-60 whitespace-nowrap"
                          >
                            {bulkBusy ? 'Saving...' : 'Sab par lagao'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              <table className="w-full text-xs border-collapse mt-4">
                <thead>
                  <tr className="border-y border-black bg-neutral-100 text-left">
                    <th className="py-2 px-2">{t.date}</th>
                    <th className="py-2 px-2">{mode === 'vendor' ? 'Bill No / Detail' : t.ref}</th>
                    <th className="py-2 px-2 text-right">
                      {mode === 'vendor'
                        ? isNaGemsVendorPkrMode
                          ? 'Deni Hai (PKR)'
                          : 'Deni Hai (Purchase)'
                        : t.amount}
                    </th>
                    <th className="py-2 px-2 text-right">
                      {mode === 'vendor'
                        ? isNaGemsVendorPkrMode
                          ? 'Diye (PKR)'
                          : 'Diye (Paid)'
                        : t.paid}
                    </th>
                    {mode === 'vendor' && (
                      <th className="py-2 px-2 text-right">
                        {isNaGemsVendorPkrMode ? 'Baqi Balance (PKR)' : 'Baqi Balance'}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {mode === 'customer' ? (
                    <>
                      {db.sales
                        .filter((s) => {
                          const matchesParty =
                            s.customerName.trim().toLowerCase() ===
                            ledgerParty.name.trim().toLowerCase();
                          if (!matchesParty) return false;
                          const hasReturn = activeSaleReturns.some(
                            (sr) =>
                              sr.originalInvoiceId === s.id ||
                              sr.originalInvoiceNo.toLowerCase() === s.invoiceNo.toLowerCase(),
                          );
                          return !s.returned || hasReturn;
                        })
                        .map((s) => (
                          <tr key={s.id} className="border-b border-neutral-300">
                            <td className="py-2 px-2">{s.date}</td>
                            <td className="py-2 px-2">{s.invoiceNo}</td>
                            <td className="py-2 px-2 text-right">{formatPKR(getSaleGrandTotal(s))}</td>
                            <td className="py-2 px-2 text-right">{formatPKR(s.paidAmount)}</td>
                          </tr>
                        ))}
                      {activeSaleReturns
                        .filter(
                          (sr) =>
                            sr.customerName.trim().toLowerCase() ===
                            ledgerParty.name.trim().toLowerCase(),
                        )
                        .map((sr) => (
                          <tr key={sr.id} className="border-b border-neutral-300 bg-neutral-50">
                            <td className="py-2 px-2">{sr.date}</td>
                            <td className="py-2 px-2 font-semibold">
                              {sr.returnNo} (Sale Return · Ref {sr.originalInvoiceNo})
                            </td>
                            <td className="py-2 px-2 text-right font-semibold">
                              -{formatPKR(sr.totalReturnAmount)}
                            </td>
                            <td className="py-2 px-2 text-right">—</td>
                          </tr>
                        ))}
                      {(db.carryInvoices || [])
                        .filter(
                          (ci) =>
                            (ci.customerId && ci.customerId === ledgerParty.id) ||
                            (ci.customerName || '').trim().toLowerCase() ===
                              ledgerParty.name.trim().toLowerCase(),
                        )
                        .map((ci) => (
                          <tr key={ci.id} className="border-b border-neutral-300 bg-blue-50/60">
                            <td className="py-2 px-2">{ci.date}</td>
                            <td className="py-2 px-2">
                              {ci.invoiceNo}
                              {ci.shipmentNumber ? ` (Carry · ${ci.shipmentNumber})` : ' (Carry Invoice)'}
                            </td>
                            <td className="py-2 px-2 text-right">{formatPKR(ci.amount)}</td>
                            <td className="py-2 px-2 text-right">
                              {formatPKR(Number(ci.paidAmount) || 0)}
                            </td>
                          </tr>
                        ))}
                      {(db.customerReceivings || [])
                        .filter(
                          (cr) =>
                            cr.customerId === ledgerParty.id ||
                            cr.customerName.trim().toLowerCase() ===
                              ledgerParty.name.trim().toLowerCase(),
                        )
                        .map((cr) => (
                          <tr key={cr.id} className="border-b border-neutral-300 bg-emerald-50/60">
                            <td className="py-2 px-2">{cr.date}</td>
                            <td className="py-2 px-2">
                              {t.customerReceiving} ({translatePaymentMethod(cr.method, language)}){cr.note ? ` · ${cr.note}` : ''}
                              {cr.isAdvance ? ` [${t.advanceBadge}]` : ''}
                            </td>
                            <td className="py-2 px-2 text-right">—</td>
                            <td className="py-2 px-2 text-right font-semibold">
                              {formatPKR(cr.amount)}
                            </td>
                          </tr>
                        ))}
                    </>
                  ) : (
                    (() => {
                      const statement = buildVendorLedgerRows(
                        ledgerParty,
                        db.purchases,
                        db.vendorPayments || [],
                        db.goodsReturns || [],
                        isNaGemsVendorPkrMode,
                      );
                      return (
                        <>
                          {statement.openingBalance !== 0 && (
                            <tr className="border-b border-neutral-300 bg-neutral-50">
                              <td className="py-2 px-2">—</td>
                              <td className="py-2 px-2 font-semibold">Opening Balance</td>
                              <td className="py-2 px-2 text-right">—</td>
                              <td className="py-2 px-2 text-right">—</td>
                              <td className="py-2 px-2 text-right font-semibold">
                                {formatPKR(statement.openingBalance)}
                              </td>
                            </tr>
                          )}
                          {statement.rows.length === 0 ? (
                            <tr className="border-b border-neutral-300">
                              <td colSpan={5} className="py-4 px-2 text-center text-neutral-500">
                                Is vendor ki abhi koi purchase ya payment entry nahi hai.
                              </td>
                            </tr>
                          ) : (
                            statement.rows.map((row) => {
                              const rowRateKey = row.purchaseId ? `pur:${row.purchaseId}` : '';
                              const rowBusy = savingRateKey === rowRateKey;
                              return (
                                <tr
                                  key={row.id}
                                  className={`border-b border-neutral-300 ${
                                    row.type === 'purchase_payment'
                                      ? 'bg-emerald-50/70'
                                      : row.type === 'vendor_payment'
                                      ? 'bg-amber-50/60'
                                      : row.type === 'goods_return'
                                      ? 'bg-rose-50/70'
                                      : row.rmbRateMissing
                                      ? 'bg-amber-50/40'
                                      : ''
                                  }`}
                                >
                                  <td className="py-2 px-2 whitespace-nowrap">{row.date}</td>
                                  <td className="py-2 px-2">
                                    <div>
                                      <span className="font-semibold">{row.ref}</span> · {row.description}
                                    </div>
                                    {isNaGemsVendorPkrMode &&
                                      row.type === 'purchase' &&
                                      row.amountRmb !== undefined &&
                                      row.amountRmb > 0 && (
                                        <div className="mt-0.5 text-[10px]">
                                          {row.rmbRateMissing ? (
                                            <div className="flex flex-wrap items-center gap-1.5 text-amber-800 font-semibold">
                                              <span>
                                                {formatRmbAmountPrecise(row.amountRmb)} · Rate nahi laga
                                              </span>
                                              {canEdit &&
                                                onUpdatePurchaseRmbRates &&
                                                row.purchaseId && (
                                                  <span className="no-print inline-flex items-center gap-1">
                                                    <input
                                                      type="number"
                                                      step="0.0001"
                                                      min="0"
                                                      aria-label={`Rate for ${row.ref}`}
                                                      value={rateDrafts[rowRateKey] ?? ''}
                                                      onChange={(e) =>
                                                        setRateDrafts((prev) => ({
                                                          ...prev,
                                                          [rowRateKey]: e.target.value,
                                                        }))
                                                      }
                                                      placeholder="Rate"
                                                      className="w-20 rounded border border-amber-500 bg-white px-1.5 py-0.5 text-[10px] font-mono-num text-black"
                                                    />
                                                    <button
                                                      type="button"
                                                      disabled={rowBusy}
                                                      onClick={() =>
                                                        handleSaveRmbRate(
                                                          rowRateKey,
                                                          [row.purchaseId!],
                                                          rateDrafts[rowRateKey] ?? '',
                                                          row.ref,
                                                        )
                                                      }
                                                      className="rounded bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white disabled:opacity-60"
                                                    >
                                                      {rowBusy ? '...' : 'Save'}
                                                    </button>
                                                  </span>
                                                )}
                                            </div>
                                          ) : (
                                            <span className="text-neutral-700 font-mono-num">
                                              {formatRmbAmountPrecise(row.amountRmb)}
                                              {row.rmbRateUsed
                                                ? ` × ${row.rmbRateUsed} = ${formatPKR(
                                                    row.convertedPkr ?? row.payable,
                                                  )}`
                                                : ` = ${formatPKR(row.payable)}`}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    {!isNaGemsVendorPkrMode &&
                                      row.amountRmb !== undefined &&
                                      row.amountRmb > 0 && (
                                        <span className="ml-1 text-[10px] text-neutral-600">
                                          ({formatRmbAmountPrecise(row.amountRmb)})
                                        </span>
                                      )}
                                  </td>
                                  <td className="py-2 px-2 text-right whitespace-nowrap">
                                    {row.rmbRateMissing ? (
                                      <span className="text-[10px] font-semibold text-amber-800">
                                        Rate baqi
                                      </span>
                                    ) : row.payable > 0 ? (
                                      formatPKR(row.payable)
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                  <td className="py-2 px-2 text-right whitespace-nowrap font-semibold">
                                    {row.paid > 0
                                      ? formatPKR(row.paid)
                                      : row.returnRmb && row.returnRmb > 0
                                      ? `- ${formatRmbAmountPrecise(row.returnRmb)}`
                                      : '—'}
                                  </td>
                                  <td className="py-2 px-2 text-right whitespace-nowrap font-bold">
                                    {formatPKR(row.balance)}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </>
                      );
                    })()
                  )}
                </tbody>
              </table>
              <div className="mt-4 text-right text-sm font-bold space-y-1">
                {mode === 'vendor' &&
                  (() => {
                    const statement = buildVendorLedgerRows(
                      ledgerParty,
                      db.purchases,
                      db.vendorPayments || [],
                      db.goodsReturns || [],
                      isNaGemsVendorPkrMode,
                    );
                    return (
                      <>
                        <div className="text-xs font-semibold text-neutral-700">
                          Total Deni Hai: {formatPKR(statement.totalBilled)} · Total Diye:{' '}
                          {formatPKR(statement.totalPaid)}
                        </div>
                        <div>
                          {t.closingBalance}: {formatPKR(statement.closingBalance)}
                        </div>
                        {isNaGemsVendorPkrMode &&
                          (statement.missingRatePurchaseCount ?? 0) > 0 && (
                            <div className="text-[11px] font-semibold text-amber-800">
                              * {statement.missingRatePurchaseCount} RMB bills (
                              {formatRmbAmountPrecise(statement.missingRateRmbAmount ?? 0)}) abhi PKR total me shamil nahi kyunke un par rate nahi laga.
                            </div>
                          )}
                      </>
                    );
                  })()}
                {mode === 'customer' && (
                  <div>
                    {t.closingBalance}:{' '}
                    {formatPKR(
                      computePartyBalance(
                        ledgerParty,
                        db.sales,
                        db.purchases,
                        activeSaleReturns,
                        db.vendorPayments || [],
                        db.customerReceivings || [],
                        db.carryInvoices || [],
                      ).balance,
                    )}
                  </div>
                )}
                {mode === 'vendor' &&
                  (() => {
                    const purRmb = computeVendorPurchaseRmb(
                      ledgerParty.name,
                      db.purchases,
                      ledgerParty.id,
                    );
                    const retRmb = computeVendorGoodsReturnRmb(
                      ledgerParty.name,
                      ledgerParty.id,
                      db.goodsReturns,
                    );
                    if (purRmb === 0 && retRmb === 0) return null;
                    return (
                      <div className="text-xs font-semibold text-neutral-700">
                        RMB Reference: Purchases {formatRmbAmountPrecise(purRmb)}
                        {retRmb > 0
                          ? ` · Goods Return - ${formatRmbAmountPrecise(retRmb)} · Net RMB ${formatRmbAmountPrecise(purRmb - retRmb)}`
                          : ''}
                      </div>
                    );
                  })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inline Delete Confirmation Modal */}
      {pendingDeleteParty && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/40 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-red-300">{t.confirmPartyDelete}</h3>
            <p className="text-xs text-slate-200">{pendingDeleteParty.name}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteParty(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteParty(pendingDeleteParty.id);
                  setPendingDeleteParty(null);
                }}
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
