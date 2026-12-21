import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ABMSDatabase,
  AccountType,
  CashOpeningBalance,
  PaymentAccount,
  UserAccount,
} from '../types/abms';
import {
  computeAccountBalances,
  formatPKR,
  type AccountBalanceRow,
} from '../utils/calculations';
import {
  formatDateDDMMYYYY,
  formatPKTDateTime,
  fromInputDateValue,
  toInputDateValue,
} from '../utils/dateUtils';
import { usePopupBackGuard, useUI } from '../utils/i18n';

export type AccountsPanelTab = 'opening' | 'bank' | 'easypaisa' | 'jazzcash';

interface AccountsOpeningPanelProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  initialTab?: AccountsPanelTab;
  onSaveCashOpening: (opening: CashOpeningBalance) => void;
  onSavePaymentAccount: (account: PaymentAccount) => void;
  onDeletePaymentAccount: (accountId: string) => void;
}

export const AccountsOpeningPanel: React.FC<AccountsOpeningPanelProps> = ({
  db,
  currentUser,
  initialTab = 'opening',
  onSaveCashOpening,
  onSavePaymentAccount,
  onDeletePaymentAccount,
}) => {
  const { language } = useUI();
  const isUr = language === 'ur';
  const isOwner = currentUser.role === 'Owner';
  const today = formatDateDDMMYYYY();

  const [tab, setTab] = useState<AccountsPanelTab>(initialTab);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Cash opening state
  const [cashOpeningAmt, setCashOpeningAmt] = useState(
    String(db.cashOpening?.amount ?? 0),
  );
  const [cashOpeningDate, setCashOpeningDate] = useState(
    db.cashOpening?.date || today,
  );

  // Keep synced when external DB changes (e.g. Data Reset or cloud sync)
  React.useEffect(() => {
    setCashOpeningAmt(String(db.cashOpening?.amount ?? 0));
    setCashOpeningDate(db.cashOpening?.date || today);
  }, [db.cashOpening?.amount, db.cashOpening?.date, today]);

  // Add/Edit Account form state
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [formBankName, setFormBankName] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formNumber, setFormNumber] = useState('');
  const [formOpening, setFormOpening] = useState('0');
  const [formDate, setFormDate] = useState(today);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PaymentAccount | null>(null);

  // Quick inline opening edit on Opening Balance tab
  const [editingOpeningAcc, setEditingOpeningAcc] = useState<PaymentAccount | null>(null);
  const [inlineOpeningAmt, setInlineOpeningAmt] = useState('0');
  const [inlineOpeningDate, setInlineOpeningDate] = useState(today);

  usePopupBackGuard('acc_delete_modal', Boolean(deleteTarget), () => setDeleteTarget(null));
  usePopupBackGuard('acc_inline_opening', Boolean(editingOpeningAcc), () => setEditingOpeningAcc(null));

  const balances = useMemo(() => computeAccountBalances(db), [db]);

  const labels = isUr
    ? {
        openingBalance: 'اوپننگ بیلنس',
        bankAccounts: 'بینک اکاؤنٹس',
        easypaisaAccounts: 'ایزی پیسہ اکاؤنٹس',
        jazzcashAccounts: 'جاز کیش اکاؤنٹس',
        cashOpening: 'کیش اوپننگ بیلنس',
        openingDate: 'اوپننگ تاریخ',
        saveOpening: 'اوپننگ بیلنس محفوظ کریں',
        ownerOnlyEdit: 'صرف مالک اوپننگ بیلنس اور اکاؤنٹس شامل یا تبدیل کر سکتا ہے۔',
        bankName: 'بینک کا نام',
        accountTitle: 'اکاؤنٹ ٹائٹل / نام',
        accountNumber: 'اکاؤنٹ نمبر (اختیاری)',
        mobileNumber: 'موبائل نمبر',
        addAccount: 'اکاؤنٹ شامل کریں',
        updateAccount: 'اکاؤنٹ اپڈیٹ کریں',
        cancel: 'منسوخ کریں',
        edit: 'ترمیم',
        delete: 'حذف کریں',
        total: 'کل بیلنس',
        opening: 'اوپننگ',
        received: 'وصول شدہ',
        vendorPaid: 'وینڈر ادائیگی',
        expense: 'اخراجات',
        balance: 'موجودہ بیلنس',
        noAccountsYet: 'ابھی کوئی اکاؤنٹ شامل نہیں کیا گیا۔',
        cashSaved: 'کیش اوپننگ بیلنس محفوظ ہو گیا۔',
        accountSaved: 'اکاؤنٹ محفوظ ہو گیا اور بیلنس دوبارہ حساب ہو گیا۔',
        accountDeleted: 'اکاؤنٹ حذف کر دیا گیا۔',
        nameRequired: 'اکاؤنٹ کا نام / بینک کا نام لکھنا ضروری ہے۔',
        mobileRequired: 'موبائل نمبر لکھنا ضروری ہے۔',
        confirmDelete: 'کیا آپ واقعی یہ اکاؤنٹ حذف کرنا چاہتے ہیں؟ پرانی انٹریز محفوظ رہیں گی اور (General) میں دکھائی دیں گی۔',
      }
    : {
        openingBalance: 'Opening Balance',
        bankAccounts: 'Bank Accounts',
        easypaisaAccounts: 'Easypaisa Accounts',
        jazzcashAccounts: 'JazzCash Accounts',
        cashOpening: 'Cash Opening Balance',
        openingDate: 'Opening Date',
        saveOpening: 'Save Opening Balance',
        ownerOnlyEdit: 'Only Owner can add or edit Opening Balances and Accounts. Staff can view only.',
        bankName: 'Bank Name',
        accountTitle: 'Account Title',
        accountNumber: 'Account Number (optional)',
        mobileNumber: 'Mobile Number',
        addAccount: 'Add Account',
        updateAccount: 'Update Account',
        cancel: 'Cancel',
        edit: 'Edit',
        delete: 'Delete',
        total: 'Total Balance',
        opening: 'Opening',
        received: 'Received',
        vendorPaid: 'Vendor Paid',
        expense: 'Expense',
        balance: 'Current Balance',
        noAccountsYet: 'No accounts added yet.',
        cashSaved: 'Cash opening balance saved.',
        accountSaved: 'Account saved and balances recalculated.',
        accountDeleted: 'Account deleted.',
        nameRequired: 'Bank Name / Account Title is required.',
        mobileRequired: 'Mobile Number is required.',
        confirmDelete: 'Delete this account? Old entries remain safe and will show under (General).',
      };

  const resetAccountForm = () => {
    setEditingAccountId(null);
    setFormBankName('');
    setFormTitle('');
    setFormNumber('');
    setFormOpening('0');
    setFormDate(today);
    setFormError('');
  };

  const handleSaveCash = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const amt = Math.max(0, Number(cashOpeningAmt) || 0);
    onSaveCashOpening({
      amount: Math.round(amt * 100) / 100,
      date: cashOpeningDate || today,
      updatedAt: formatPKTDateTime(),
    });
    setStatusMsg(labels.cashSaved);
  };

  const handleAccountSubmit = (e: React.FormEvent, type: AccountType) => {
    e.preventDefault();
    if (!isOwner) return;
    setFormError('');
    setStatusMsg(null);

    const bankNameClean = formBankName.trim();
    const titleClean = formTitle.trim();
    const numClean = formNumber.trim();

    if (type === 'bank') {
      if (!bankNameClean && !titleClean) {
        setFormError(labels.nameRequired);
        return;
      }
    } else {
      if (!titleClean) {
        setFormError(labels.nameRequired);
        return;
      }
      if (!numClean) {
        setFormError(labels.mobileRequired);
        return;
      }
    }

    const openingVal = Math.max(0, Number(formOpening) || 0);
    const nowTime = formatPKTDateTime();
    const existing = editingAccountId
      ? (db.paymentAccounts || []).find((a) => a.id === editingAccountId)
      : undefined;

    const account: PaymentAccount = {
      id: existing?.id || `acc_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      type,
      name: type === 'bank' ? (bankNameClean || titleClean) : titleClean,
      title: type === 'bank' ? (titleClean || bankNameClean) : titleClean,
      accountNumber: numClean,
      openingBalance: Math.round(openingVal * 100) / 100,
      openingDate: formDate || today,
      createdAt: existing?.createdAt || nowTime,
      updatedAt: nowTime,
    };

    onSavePaymentAccount(account);
    setStatusMsg(labels.accountSaved);
    resetAccountForm();
  };

  const startEditAccount = (acc: PaymentAccount) => {
    if (!isOwner) return;
    setEditingAccountId(acc.id);
    setFormBankName(acc.type === 'bank' ? acc.name : '');
    setFormTitle(acc.title || acc.name);
    setFormNumber(acc.accountNumber || '');
    setFormOpening(String(acc.openingBalance ?? 0));
    setFormDate(acc.openingDate || today);
    setFormError('');
  };

  const handleSaveInlineOpening = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOpeningAcc || !isOwner) return;
    const amt = Math.max(0, Number(inlineOpeningAmt) || 0);
    onSavePaymentAccount({
      ...editingOpeningAcc,
      openingBalance: Math.round(amt * 100) / 100,
      openingDate: inlineOpeningDate || today,
      updatedAt: formatPKTDateTime(),
    });
    setEditingOpeningAcc(null);
    setStatusMsg(labels.accountSaved);
  };

  const renderBalanceTable = (rows: AccountBalanceRow[], typeTotal: number, title: string, accent: string) => (
    <div className="overflow-x-auto rounded-xl border border-[#243B61] bg-[#0A1628]">
      <table className="w-full text-xs text-start border-collapse min-w-[640px]">
        <thead>
          <tr className="border-b border-[#243B61] text-[#D4AF37]">
            <th className="py-2.5 px-3">{title}</th>
            <th className="py-2.5 px-3">{labels.openingDate}</th>
            <th className="py-2.5 px-3 text-end">{labels.opening}</th>
            <th className="py-2.5 px-3 text-end">{labels.received}</th>
            <th className="py-2.5 px-3 text-end">{labels.vendorPaid}</th>
            <th className="py-2.5 px-3 text-end">{labels.expense}</th>
            <th className="py-2.5 px-3 text-end">{labels.balance}</th>
            {isOwner && <th className="py-2.5 px-3 text-center">{labels.edit}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={isOwner ? 8 : 7} className="py-5 text-center text-slate-400">
                {labels.noAccountsYet}
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.id} className="border-b border-[#243B61]/70">
                <td className="py-2.5 px-3">
                  <div className="font-semibold text-white">{r.label}</div>
                  {r.subtitle && (
                    <div className="text-[11px] text-slate-400 font-mono-num" dir="ltr">
                      {r.subtitle}
                    </div>
                  )}
                </td>
                <td className="py-2.5 px-3 font-mono-num text-slate-300">
                  {r.openingDate || '—'}
                </td>
                <td className="py-2.5 px-3 text-end font-mono-num text-slate-200">
                  {formatPKR(r.opening)}
                </td>
                <td className="py-2.5 px-3 text-end font-mono-num text-emerald-300">
                  +{formatPKR(r.received)}
                </td>
                <td className="py-2.5 px-3 text-end font-mono-num text-amber-300">
                  -{formatPKR(r.vendorPaid)}
                </td>
                <td className="py-2.5 px-3 text-end font-mono-num text-red-300">
                  -{formatPKR(r.expense)}
                </td>
                <td className={`py-2.5 px-3 text-end font-mono-num font-bold ${accent}`}>
                  {formatPKR(r.balance)}
                </td>
                {isOwner && (
                  <td className="py-2.5 px-3">
                    {r.account ? (
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          aria-label={labels.edit}
                          onClick={() => startEditAccount(r.account!)}
                          className="p-1.5 rounded border border-[#243B61] text-[#D4AF37]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={labels.delete}
                          onClick={() => setDeleteTarget(r.account!)}
                          className="p-1.5 rounded border border-red-500/40 text-red-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-500 block text-center">—</span>
                    )}
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr className="bg-[#13233F] font-bold">
              <td colSpan={6} className="py-2.5 px-3 text-end text-[#D4AF37]">
                {labels.total}
              </td>
              <td className={`py-2.5 px-3 text-end font-mono-num text-sm ${accent}`}>
                {formatPKR(typeTotal)}
              </td>
              {isOwner && <td />}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );

  const renderAccountTab = (type: AccountType) => {
    const isBank = type === 'bank';
    const rows =
      type === 'bank'
        ? balances.bank
        : type === 'easypaisa'
        ? balances.easypaisa
        : balances.jazzcash;
    const typeTotal =
      type === 'bank'
        ? balances.totalBank.balance
        : type === 'easypaisa'
        ? balances.totalEasypaisa.balance
        : balances.totalJazzCash.balance;
    const title = isBank
      ? labels.bankAccounts
      : type === 'easypaisa'
      ? labels.easypaisaAccounts
      : labels.jazzcashAccounts;
    const accent = isBank
      ? 'text-sky-300'
      : type === 'easypaisa'
      ? 'text-emerald-300'
      : 'text-amber-300';

    return (
      <div className="space-y-4">
        {isOwner && (
          <form
            onSubmit={(e) => handleAccountSubmit(e, type)}
            className="rounded-xl border border-[#243B61] bg-[#0A1628] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[#D4AF37]">
                {editingAccountId ? labels.updateAccount : labels.addAccount} — {title}
              </h4>
              {editingAccountId && (
                <button
                  type="button"
                  onClick={resetAccountForm}
                  className="text-xs text-slate-300 hover:text-white underline"
                >
                  {labels.cancel}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {isBank && (
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">
                    {labels.bankName} *
                  </label>
                  <input
                    type="text"
                    value={formBankName}
                    onChange={(e) => setFormBankName(e.target.value)}
                    placeholder="e.g. Meezan Bank"
                    className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-xs text-white min-h-[40px]"
                    required
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  {labels.accountTitle} {!isBank && '*'}
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={isBank ? 'e.g. Aqsa Traders' : 'e.g. Main Shop'}
                  className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-xs text-white min-h-[40px]"
                  required={!isBank}
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  {isBank ? labels.accountNumber : `${labels.mobileNumber} *`}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={formNumber}
                  onChange={(e) => setFormNumber(e.target.value)}
                  placeholder={isBank ? '0102-XXXXXXX' : '0300-1234567'}
                  className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
                  required={!isBank}
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  {labels.openingBalance} (PKR)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formOpening}
                  onChange={(e) => setFormOpening(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  {labels.openingDate}
                </label>
                <input
                  type="date"
                  value={toInputDateValue(formDate)}
                  onChange={(e) => setFormDate(fromInputDateValue(e.target.value))}
                  className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-xs text-white min-h-[40px]"
                />
              </div>
            </div>
            {formError && <p className="text-xs font-semibold text-red-300">{formError}</p>}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" />
              {editingAccountId ? labels.updateAccount : labels.addAccount}
            </button>
          </form>
        )}

        {renderBalanceTable(rows, typeTotal, title, accent)}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'opening', label: labels.openingBalance, icon: Wallet },
              { id: 'bank', label: labels.bankAccounts, icon: Building2 },
              { id: 'easypaisa', label: labels.easypaisaAccounts, icon: Smartphone },
              { id: 'jazzcash', label: labels.jazzcashAccounts, icon: Smartphone },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setStatusMsg(null);
                  resetAccountForm();
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold min-h-[38px] ${
                  active
                    ? 'bg-[#D4AF37] text-[#0A1628]'
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-200 hover:border-[#D4AF37]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
        {!isOwner && (
          <span className="inline-flex items-center gap-1 rounded border border-[#243B61] bg-[#0A1628] px-2.5 py-1 text-[11px] text-slate-300">
            <Lock className="w-3 h-3 text-[#D4AF37]" />
            {labels.ownerOnlyEdit}
          </span>
        )}
      </div>

      {statusMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-200"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="flex-1">{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Opening Balance Tab */}
      {tab === 'opening' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveCash}
            className="rounded-xl border border-[#D4AF37]/50 bg-[#0A1628] p-4 space-y-3"
          >
            <h4 className="text-sm font-bold text-[#D4AF37]">{labels.cashOpening}</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  {labels.cashOpening} (PKR)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  disabled={!isOwner}
                  value={cashOpeningAmt}
                  onChange={(e) => setCashOpeningAmt(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-sm font-mono-num text-white min-h-[42px] disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  {labels.openingDate}
                </label>
                <input
                  type="date"
                  disabled={!isOwner}
                  value={toInputDateValue(cashOpeningDate)}
                  onChange={(e) => setCashOpeningDate(fromInputDateValue(e.target.value))}
                  className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-sm text-white min-h-[42px] disabled:opacity-70"
                />
              </div>
              {isOwner && (
                <button
                  type="submit"
                  className="rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] min-h-[42px]"
                >
                  {labels.saveOpening}
                </button>
              )}
            </div>
          </form>

          {/* All Accounts Opening Overview */}
          <div className="overflow-x-auto rounded-xl border border-[#243B61] bg-[#0A1628]">
            <table className="w-full text-xs text-start border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#243B61] text-[#D4AF37]">
                  <th className="py-2.5 px-3">{labels.openingBalance}</th>
                  <th className="py-2.5 px-3">{labels.openingDate}</th>
                  <th className="py-2.5 px-3 text-end">{labels.opening}</th>
                  <th className="py-2.5 px-3 text-end">{labels.balance}</th>
                  {isOwner && <th className="py-2.5 px-3 text-center">{labels.edit}</th>}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-[#243B61]/70">
                  <td className="py-2.5 px-3 font-semibold text-white">
                    {isUr ? 'کیش ان ہینڈ' : 'Cash in Hand'}
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-slate-300">
                    {balances.cash.openingDate || '—'}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono-num text-slate-200">
                    {formatPKR(balances.cash.opening)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono-num font-bold text-emerald-300">
                    {formatPKR(balances.cash.balance)}
                  </td>
                  {isOwner && <td className="py-2.5 px-3 text-center text-[10px] text-slate-500">—</td>}
                </tr>
                {[...balances.bank, ...balances.easypaisa, ...balances.jazzcash]
                  .filter((r) => !r.isGeneral)
                  .map((r) => (
                    <tr key={r.id} className="border-b border-[#243B61]/70">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-white">{r.label}</div>
                        <div className="text-[10px] text-slate-400">
                          {r.account?.type === 'bank'
                            ? labels.bankAccounts
                            : r.account?.type === 'easypaisa'
                            ? labels.easypaisaAccounts
                            : labels.jazzcashAccounts}
                          {r.subtitle ? ` · ${r.subtitle}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-300">
                        {r.openingDate || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-num text-slate-200">
                        {formatPKR(r.opening)}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-num font-bold text-[#D4AF37]">
                        {formatPKR(r.balance)}
                      </td>
                      {isOwner && (
                        <td className="py-2.5 px-3 text-center">
                          {r.account && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOpeningAcc(r.account!);
                                setInlineOpeningAmt(String(r.account!.openingBalance ?? 0));
                                setInlineOpeningDate(r.account!.openingDate || today);
                              }}
                              className="inline-flex items-center gap-1 rounded border border-[#243B61] px-2 py-1 text-[11px] text-[#D4AF37] hover:border-[#D4AF37]"
                            >
                              <Pencil className="w-3 h-3" />
                              {labels.edit}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#13233F] font-bold">
                  <td colSpan={2} className="py-2.5 px-3 text-end text-[#D4AF37]">
                    {labels.total}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono-num text-white">
                    {formatPKR(balances.grandTotal.opening)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono-num text-sm text-[#D4AF37]">
                    {formatPKR(balances.grandTotal.balance)}
                  </td>
                  {isOwner && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {tab === 'bank' && renderAccountTab('bank')}
      {tab === 'easypaisa' && renderAccountTab('easypaisa')}
      {tab === 'jazzcash' && renderAccountTab('jazzcash')}

      {/* Inline Opening Balance Edit Modal */}
      {editingOpeningAcc && isOwner && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSaveInlineOpening}
            className="w-full max-w-md rounded-xl border border-[#D4AF37]/60 bg-[#13233F] p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-[#D4AF37]">
              {labels.openingBalance} — {editingOpeningAcc.name}
            </h3>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{labels.openingBalance} (PKR)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={inlineOpeningAmt}
                onChange={(e) => setInlineOpeningAmt(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{labels.openingDate}</label>
              <input
                type="date"
                value={toInputDateValue(inlineOpeningDate)}
                onChange={(e) => setInlineOpeningDate(fromInputDateValue(e.target.value))}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingOpeningAcc(null)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                {labels.cancel}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628]"
              >
                {labels.saveOpening}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Account Confirm Modal */}
      {deleteTarget && isOwner && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-red-500/50 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-red-300">{labels.delete}</h3>
            <p className="text-xs text-slate-200">
              {deleteTarget.name} {deleteTarget.accountNumber ? `(${deleteTarget.accountNumber})` : ''}
            </p>
            <p className="text-xs text-slate-300">{labels.confirmDelete}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                {labels.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePaymentAccount(deleteTarget.id);
                  setDeleteTarget(null);
                  setStatusMsg(labels.accountDeleted);
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white"
              >
                {labels.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
