import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Pencil,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ABMSDatabase,
  CashOpeningBalance,
  CashSaleEntry,
  CustomerReceivingEntry,
  LedgerEntry,
  PaymentAccount,
  PaymentMethod,
  RozanaTabId,
  UserAccount,
  VendorPaymentEntry,
} from '../types/abms';
import {
  buildUnifiedDailyEntries,
  calcCashSaleTotal,
  canUserManageRozanaEntries,
  computeAajKaHisabTotals,
  computeAccountBalances,
  computePartyBalance,
  formatPaymentAccountLabel,
  formatPKR,
  paymentMethodToAccountType,
  validatePositiveAmount,
  type UnifiedDailyEntry,
  type UnifiedDailyEntryType,
} from '../utils/calculations';
import { getActiveSaleReturns } from '../utils/stockMovements';
import {
  formatDateDDMMYYYY,
  formatPKTDateTime,
  fromInputDateValue,
  isDateInRange,
  toInputDateValue,
} from '../utils/dateUtils';
import {
  translateExpenseCategory,
  translatePaymentMethod,
  usePopupBackGuard,
  useUI,
  useUnsavedGuard,
} from '../utils/i18n';
import { getExpenseCategories } from '../utils/seedData';
import { sortItemList, sortPartiesAZ } from '../utils/itemSort';
import { AccountsOpeningPanel, type AccountsPanelTab } from './AccountsOpeningPanel';

interface RozanaEntryScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  initialTab?: RozanaTabId;
  activeTabOverride?: RozanaTabId;
  viewModeOverride?: 'list' | 'add';
  onChangeTab?: (tab: RozanaTabId) => void;
  onChangeViewMode?: (mode: 'list' | 'add') => void;
  onAddCashSale: (entry: CashSaleEntry) => void;
  onUpdateCashSale: (entry: CashSaleEntry) => void;
  onDeleteCashSale: (id: string) => void;
  onAddVendorPayment: (entry: VendorPaymentEntry) => void;
  onUpdateVendorPayment: (entry: VendorPaymentEntry) => void;
  onDeleteVendorPayment: (id: string) => void;
  onAddExpense: (entry: LedgerEntry) => void;
  onUpdateExpense: (entry: LedgerEntry) => void;
  onDeleteExpense: (id: string) => void;
  onAddExpenseCategory: (category: string) => void;
  onAddCustomerReceiving: (entry: CustomerReceivingEntry) => void;
  onUpdateCustomerReceiving: (entry: CustomerReceivingEntry) => void;
  onDeleteCustomerReceiving: (id: string) => void;
  onSaveCashOpening?: (opening: CashOpeningBalance) => void;
  onSavePaymentAccount?: (account: PaymentAccount) => void;
  onDeletePaymentAccount?: (accountId: string) => void;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Bank', 'EasyPaisa', 'JazzCash'];

export const RozanaEntryScreen: React.FC<RozanaEntryScreenProps> = ({
  db,
  currentUser,
  initialTab = 'customer_receiving',
  activeTabOverride,
  viewModeOverride,
  onChangeTab,
  onChangeViewMode,
  onAddCashSale,
  onUpdateCashSale,
  onDeleteCashSale,
  onAddVendorPayment,
  onUpdateVendorPayment,
  onDeleteVendorPayment,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onAddExpenseCategory,
  onAddCustomerReceiving,
  onUpdateCustomerReceiving,
  onDeleteCustomerReceiving,
  onSaveCashOpening,
  onSavePaymentAccount,
  onDeletePaymentAccount,
}) => {
  const { language, t } = useUI();
  const isOwner = canUserManageRozanaEntries(currentUser);
  const today = formatDateDDMMYYYY();

  const [internalTab, setInternalTab] = useState<RozanaTabId>(initialTab);
  const [internalViewMode, setInternalViewMode] = useState<'list' | 'add'>('list');
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const activeTab = activeTabOverride ?? internalTab;
  const viewMode = viewModeOverride ?? internalViewMode;

  const setActiveTab = (tab: RozanaTabId) => {
    setInternalTab(tab);
    setInternalViewMode('list');
    if (onChangeTab) onChangeTab(tab);
    else if (onChangeViewMode) onChangeViewMode('list');
  };

  const setViewMode = (mode: 'list' | 'add') => {
    setInternalViewMode(mode);
    if (onChangeViewMode) onChangeViewMode(mode);
  };

  React.useEffect(() => {
    if (!activeTabOverride) {
      setInternalTab(initialTab);
    }
    setStatusMessage(null);
  }, [initialTab, activeTabOverride]);

  const vendors = useMemo(
    () => sortPartiesAZ(db.parties.filter((p) => p.type === 'vendor')),
    [db.parties],
  );
  const customers = useMemo(
    () => sortPartiesAZ(db.parties.filter((p) => p.type === 'customer')),
    [db.parties],
  );
  const expenseCategories = useMemo(
    () => getExpenseCategories(db.masterData.expenseCategories),
    [db.masterData.expenseCategories],
  );
  const paymentAccounts = useMemo(() => db.paymentAccounts || [], [db.paymentAccounts]);
  const accountBalances = useMemo(() => computeAccountBalances(db), [db]);
  const [accountsPanelOpen, setAccountsPanelOpen] = useState<AccountsPanelTab | null>(null);

  const getAccountsForMethod = (method: PaymentMethod): PaymentAccount[] => {
    const accType = paymentMethodToAccountType(method);
    if (!accType) return [];
    return paymentAccounts.filter((a) => a.type === accType);
  };

  const getMethodAccountDisplay = (method: PaymentMethod, accountId?: string, accountName?: string): string => {
    const base = translatePaymentMethod(method, language);
    if (method === 'Cash') return base;
    if (accountId) {
      const matched = paymentAccounts.find((a) => a.id === accountId);
      if (matched) return `${base} · ${formatPaymentAccountLabel(matched)}`;
    }
    if (accountName) return `${base} · ${accountName}`;
    return `${base} (General)`;
  };

  const accountSelectRequiredMsg = (method: PaymentMethod): string => {
    const mName = translatePaymentMethod(method, language);
    return language === 'ur'
      ? `براہ کرم ${mName} اکاؤنٹ منتخب کریں۔`
      : `Please select a ${mName} account.`;
  };

  const tabItems: { id: RozanaTabId; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'customer_receiving', label: t.customerReceiving, icon: ArrowDownLeft },
    { id: 'vendor_payment', label: t.vendorPayment, icon: ArrowUpRight },
    { id: 'expense', label: t.expense, icon: Receipt },
    { id: 'aaj_ka_hisab', label: t.todaysAccount, icon: BookOpen },
  ];

  // ---------------- 1. Cash Sale State ----------------
  const [csDate, setCsDate] = useState(today);
  const [csItemId, setCsItemId] = useState('');
  const [csQty, setCsQty] = useState('1');
  const [csRate, setCsRate] = useState('');
  const [csDiscount, setCsDiscount] = useState('0');
  const [csCustomerName, setCsCustomerName] = useState('');
  const [csMethod, setCsMethod] = useState<PaymentMethod>('Cash');
  const [csNote, setCsNote] = useState('');
  const [csError, setCsError] = useState('');
  const [csConfirmLowStock, setCsConfirmLowStock] = useState<CashSaleEntry | null>(null);

  const selectedItem = useMemo(
    () => db.inventory.find((i) => i.id === csItemId) || null,
    [db.inventory, csItemId],
  );
  const csTotal = useMemo(
    () => calcCashSaleTotal(Number(csQty) || 0, Number(csRate) || 0, Number(csDiscount) || 0),
    [csQty, csRate, csDiscount],
  );

  const handleSelectCashSaleItem = (itemId: string) => {
    setCsItemId(itemId);
    const it = db.inventory.find((x) => x.id === itemId);
    if (it) {
      setCsRate(String(it.salePricePkr || 0));
    }
    setCsError('');
  };

  const commitCashSale = (entry: CashSaleEntry) => {
    onAddCashSale(entry);
    setCsQty('1');
    setCsDiscount('0');
    setCsCustomerName('');
    setCsNote('');
    setCsConfirmLowStock(null);
    setStatusMessage({ type: 'ok', text: t.cashSaleSaved });
    setViewMode('list');
  };

  const handleCashSaleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCsError('');
    setStatusMessage(null);
    if (!selectedItem) {
      setCsError(t.selectItemError);
      return;
    }
    const qtyCheck = validatePositiveAmount(csQty);
    if (!qtyCheck.ok) {
      setCsError(t.qtyRequiredError);
      return;
    }
    const rateCheck = validatePositiveAmount(csRate);
    if (!rateCheck.ok) {
      setCsError(t.rateRequiredError);
      return;
    }
    const discNum = Math.max(0, Number(csDiscount) || 0);
    const total = calcCashSaleTotal(qtyCheck.value, rateCheck.value, discNum);
    if (total <= 0) {
      setCsError(t.totalGreaterZeroError);
      return;
    }
    const costPkrAtSale = selectedItem.costPerGramPkr || 0;
    const entry: CashSaleEntry = {
      id: `cs_${Date.now()}`,
      date: csDate || today,
      itemId: selectedItem.id,
      sku: selectedItem.sku,
      itemName: selectedItem.name,
      unit: selectedItem.unit,
      qty: qtyCheck.value,
      rate: rateCheck.value,
      discount: discNum,
      total,
      costPkrAtSale,
      customerName: csCustomerName.trim() || 'Walk-in Customer',
      method: csMethod,
      note: csNote.trim(),
      createdAt: formatPKTDateTime(),
      createdAtMs: Date.now(),
      createdBy: currentUser.name,
      createdByEmail: currentUser.email,
    };

    if (qtyCheck.value > selectedItem.inHand) {
      setCsConfirmLowStock(entry);
      return;
    }
    commitCashSale(entry);
  };

  // ---------------- 2. Customer Receiving State ----------------
  const [crCustomerId, setCrCustomerId] = useState('');
  const [crDate, setCrDate] = useState(today);
  const [crAmount, setCrAmount] = useState('');
  const [crMethod, setCrMethod] = useState<PaymentMethod>('Cash');
  const [crAccountId, setCrAccountId] = useState('');
  const [crNote, setCrNote] = useState('');
  const [crError, setCrError] = useState('');
  const [crConfirmAdvance, setCrConfirmAdvance] = useState<{
    entry: CustomerReceivingEntry;
    balanceBefore: number;
    advanceAmount: number;
  } | null>(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === crCustomerId) || null,
    [customers, crCustomerId],
  );
  const selectedCustomerBal = useMemo(() => {
    if (!selectedCustomer) return null;
    return computePartyBalance(
      selectedCustomer,
      db.sales,
      db.purchases,
      getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds),
      db.vendorPayments || [],
      db.customerReceivings || [],
      db.carryInvoices || [],
    );
  }, [selectedCustomer, db]);

  const commitCustomerReceiving = (entry: CustomerReceivingEntry) => {
    onAddCustomerReceiving(entry);
    setCrAmount('');
    setCrNote('');
    setCrConfirmAdvance(null);
    setStatusMessage({ type: 'ok', text: t.receivingSaved });
    setViewMode('list');
  };

  const handleReceivingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCrError('');
    setStatusMessage(null);
    if (!selectedCustomer) {
      setCrError(t.selectCustomerError);
      return;
    }
    const amtCheck = validatePositiveAmount(crAmount);
    if (!amtCheck.ok) {
      setCrError(t.amountRequiredError);
      return;
    }
    const crAccounts = getAccountsForMethod(crMethod);
    let selectedAccount: PaymentAccount | undefined;
    if (crMethod !== 'Cash' && crAccounts.length > 0) {
      selectedAccount = crAccounts.find((a) => a.id === crAccountId);
      if (!selectedAccount) {
        setCrError(accountSelectRequiredMsg(crMethod));
        return;
      }
    }

    const balanceBefore = selectedCustomerBal?.balance ?? 0;
    const payablePositive = Math.max(0, balanceBefore);
    const isAdvance = amtCheck.value > payablePositive;
    const advanceAmount = isAdvance ? Math.round((amtCheck.value - payablePositive) * 100) / 100 : 0;

    const entry: CustomerReceivingEntry = {
      id: `cr_${Date.now()}`,
      date: crDate || today,
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.name,
      amount: amtCheck.value,
      method: crMethod,
      ...(selectedAccount
        ? { accountId: selectedAccount.id, accountName: formatPaymentAccountLabel(selectedAccount) }
        : {}),
      note: crNote.trim(),
      isAdvance,
      advanceAmount,
      createdAt: formatPKTDateTime(),
      createdAtMs: Date.now(),
      createdBy: currentUser.name,
      createdByEmail: currentUser.email,
    };

    if (isAdvance) {
      setCrConfirmAdvance({ entry, balanceBefore, advanceAmount });
      return;
    }
    commitCustomerReceiving(entry);
  };

  // ---------------- 3. Vendor Payment State ----------------
  const [vpVendorId, setVpVendorId] = useState('');
  const [vpDate, setVpDate] = useState(today);
  const [vpAmount, setVpAmount] = useState('');
  const [vpMethod, setVpMethod] = useState<PaymentMethod>('Cash');
  const [vpAccountId, setVpAccountId] = useState('');
  const [vpNote, setVpNote] = useState('');
  const [vpError, setVpError] = useState('');
  const [vpConfirmAdvance, setVpConfirmAdvance] = useState<{
    entry: VendorPaymentEntry;
    payableBefore: number;
    advanceAmount: number;
  } | null>(null);

  const selectedVendor = useMemo(
    () => vendors.find((v) => v.id === vpVendorId) || null,
    [vendors, vpVendorId],
  );
  const selectedVendorBal = useMemo(() => {
    if (!selectedVendor) return null;
    return computePartyBalance(
      selectedVendor,
      db.sales,
      db.purchases,
      getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds),
      db.vendorPayments || [],
      db.customerReceivings || [],
      db.carryInvoices || [],
    );
  }, [selectedVendor, db]);

  const commitVendorPayment = (entry: VendorPaymentEntry) => {
    onAddVendorPayment(entry);
    setVpAmount('');
    setVpNote('');
    setVpConfirmAdvance(null);
    setStatusMessage({ type: 'ok', text: t.paymentSaved });
    setViewMode('list');
  };

  const handleVendorPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setVpError('');
    setStatusMessage(null);
    if (!selectedVendor) {
      setVpError(t.selectVendorError);
      return;
    }
    const amtCheck = validatePositiveAmount(vpAmount);
    if (!amtCheck.ok) {
      setVpError(t.amountRequiredError);
      return;
    }
    const vpAccounts = getAccountsForMethod(vpMethod);
    let selectedAccount: PaymentAccount | undefined;
    if (vpMethod !== 'Cash' && vpAccounts.length > 0) {
      selectedAccount = vpAccounts.find((a) => a.id === vpAccountId);
      if (!selectedAccount) {
        setVpError(accountSelectRequiredMsg(vpMethod));
        return;
      }
    }

    const payableBefore = selectedVendorBal?.balance ?? 0;
    const payablePositive = Math.max(0, payableBefore);
    const isAdvance = amtCheck.value > payablePositive;
    const advanceAmount = isAdvance ? Math.round((amtCheck.value - payablePositive) * 100) / 100 : 0;

    const entry: VendorPaymentEntry = {
      id: `vp_${Date.now()}`,
      date: vpDate || today,
      vendorId: selectedVendor.id,
      vendorName: selectedVendor.name,
      amount: amtCheck.value,
      method: vpMethod,
      ...(selectedAccount
        ? { accountId: selectedAccount.id, accountName: formatPaymentAccountLabel(selectedAccount) }
        : {}),
      note: vpNote.trim(),
      isAdvance,
      advanceAmount,
      createdAt: formatPKTDateTime(),
      createdAtMs: Date.now(),
      createdBy: currentUser.name,
      createdByEmail: currentUser.email,
    };

    if (isAdvance) {
      setVpConfirmAdvance({ entry, payableBefore, advanceAmount });
      return;
    }
    commitVendorPayment(entry);
  };

  // ---------------- 4. Expense State ----------------
  const [expDate, setExpDate] = useState(today);
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState(expenseCategories[0] || 'Tea');
  const [expMethod, setExpMethod] = useState<PaymentMethod>('Cash');
  const [expAccountId, setExpAccountId] = useState('');
  const [expPaidTo, setExpPaidTo] = useState('');
  const [expError, setExpError] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');

  const handleExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setExpError('');
    setStatusMessage(null);
    if (!expCategory.trim()) {
      setExpError(t.selectCategoryError);
      return;
    }
    const amtCheck = validatePositiveAmount(expAmount);
    if (!amtCheck.ok) {
      setExpError(t.amountRequiredError);
      return;
    }
    const expAccounts = getAccountsForMethod(expMethod);
    let selectedAccount: PaymentAccount | undefined;
    if (expMethod !== 'Cash' && expAccounts.length > 0) {
      selectedAccount = expAccounts.find((a) => a.id === expAccountId);
      if (!selectedAccount) {
        setExpError(accountSelectRequiredMsg(expMethod));
        return;
      }
    }
    const paidToText = expPaidTo.trim();
    const entry: LedgerEntry = {
      id: `exp_${Date.now()}`,
      kind: 'expense',
      date: expDate || today,
      category: expCategory,
      paidTo: paidToText,
      note: paidToText,
      detail: paidToText ? `${expCategory} — ${paidToText}` : expCategory,
      amount: amtCheck.value,
      paidBy: expMethod,
      ...(selectedAccount
        ? { accountId: selectedAccount.id, accountName: formatPaymentAccountLabel(selectedAccount) }
        : {}),
      createdAt: formatPKTDateTime(),
      createdAtMs: Date.now(),
      createdBy: currentUser.name,
      createdByEmail: currentUser.email,
    };
    onAddExpense(entry);
    setExpAmount('');
    setExpPaidTo('');
    setStatusMessage({ type: 'ok', text: t.expenseSaved });
    setViewMode('list');
  };

  const handleAddCategorySubmit = () => {
    if (!isOwner) return;
    const clean = newCategoryName.trim();
    if (!clean) return;
    onAddExpenseCategory(clean);
    setExpCategory(clean);
    setNewCategoryName('');
    setStatusMessage({ type: 'ok', text: `${t.categoryAddedMsg} (${clean})` });
  };

  // ---------------- 5. Today's Account (Aaj ka Hisab) State ----------------
  const [dateScope, setDateScope] = useState<'today' | 'all' | 'range'>('today');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [typeFilter, setTypeFilter] = useState<'all' | UnifiedDailyEntryType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const allUnified = useMemo(() => buildUnifiedDailyEntries(db), [db]);
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allUnified.filter((e) => {
      if (dateScope === 'today' && e.date !== today) return false;
      if (dateScope === 'range' && !isDateInRange(e.date, fromDate || undefined, toDate || undefined)) {
        return false;
      }
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (q) {
        const hay = `${e.partyOrCategory} ${e.note} ${e.itemName || ''} ${e.method} ${e.createdBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allUnified, dateScope, fromDate, toDate, typeFilter, searchQuery, today]);

  const totals = useMemo(() => computeAajKaHisabTotals(filteredEntries), [filteredEntries]);

  // ---------------- Owner Edit & Delete Modals ----------------
  const [deleteTarget, setDeleteTarget] = useState<UnifiedDailyEntry | null>(null);
  const [editTarget, setEditTarget] = useState<UnifiedDailyEntry | null>(null);
  const [editDate, setEditDate] = useState(today);
  const [editAmount, setEditAmount] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editRate, setEditRate] = useState('0');
  const [editDiscount, setEditDiscount] = useState('0');
  const [editCategory, setEditCategory] = useState('Tea');
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editMethod, setEditMethod] = useState<PaymentMethod>('Cash');
  const [editAccountId, setEditAccountId] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editError, setEditError] = useState('');

  // Back-button guards for modals & unsaved entry forms
  usePopupBackGuard('rozana_low_stock', Boolean(csConfirmLowStock), () => setCsConfirmLowStock(null));
  usePopupBackGuard('rozana_cr_advance', Boolean(crConfirmAdvance), () => setCrConfirmAdvance(null));
  usePopupBackGuard('rozana_vp_advance', Boolean(vpConfirmAdvance), () => setVpConfirmAdvance(null));
  usePopupBackGuard('rozana_delete', Boolean(deleteTarget), () => setDeleteTarget(null));
  usePopupBackGuard('rozana_edit', Boolean(editTarget), () => setEditTarget(null));

  const isCashSaleDirty =
    viewMode === 'add' &&
    activeTab === 'cash_sale' &&
    Boolean(csItemId || csCustomerName.trim() || csNote.trim() || (csDiscount && csDiscount !== '0'));
  const isCrDirty =
    viewMode === 'add' &&
    activeTab === 'customer_receiving' &&
    Boolean(crCustomerId || crAmount.trim() || crNote.trim());
  const isVpDirty =
    viewMode === 'add' &&
    activeTab === 'vendor_payment' &&
    Boolean(vpVendorId || vpAmount.trim() || vpNote.trim());
  const isExpDirty =
    viewMode === 'add' &&
    activeTab === 'expense' &&
    Boolean(expAmount.trim() || expPaidTo.trim() || newCategoryName.trim());

  useUnsavedGuard('rozana_form', isCashSaleDirty || isCrDirty || isVpDirty || isExpDirty);

  const openEditModal = (entry: UnifiedDailyEntry) => {
    if (!isOwner) return;
    setEditTarget(entry);
    setEditError('');
    setEditDate(entry.date);
    setEditMethod(entry.method);
    setEditAccountId(entry.accountId || '');

    if (entry.type === 'cash_sale') {
      const orig = (db.cashSales || []).find((x) => x.id === entry.id);
      if (orig) {
        setEditQty(String(orig.qty));
        setEditRate(String(orig.rate));
        setEditDiscount(String(orig.discount));
        setEditCustomerName(orig.customerName);
        setEditNote(orig.note || '');
      }
    } else if (entry.type === 'customer_receiving') {
      const orig = (db.customerReceivings || []).find((x) => x.id === entry.id);
      setEditAmount(String(orig?.amount ?? entry.amount));
      setEditAccountId(orig?.accountId || '');
      setEditNote(orig?.note ?? entry.note);
    } else if (entry.type === 'vendor_payment') {
      const orig = (db.vendorPayments || []).find((x) => x.id === entry.id);
      setEditAmount(String(orig?.amount ?? entry.amount));
      setEditAccountId(orig?.accountId || '');
      setEditNote(orig?.note ?? entry.note);
    } else {
      const orig = db.expenses.find((x) => x.id === entry.id);
      setEditAmount(String(orig?.amount ?? entry.amount));
      setEditCategory(orig?.category || 'Other');
      setEditAccountId(orig?.accountId || '');
      setEditNote(orig?.paidTo || orig?.note || orig?.detail || '');
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget || !isOwner) return;
    if (deleteTarget.type === 'cash_sale') onDeleteCashSale(deleteTarget.id);
    else if (deleteTarget.type === 'customer_receiving') onDeleteCustomerReceiving(deleteTarget.id);
    else if (deleteTarget.type === 'vendor_payment') onDeleteVendorPayment(deleteTarget.id);
    else onDeleteExpense(deleteTarget.id);
    setDeleteTarget(null);
    setStatusMessage({ type: 'ok', text: t.entryDeletedCorrected });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !isOwner) return;
    setEditError('');

    if (editTarget.type === 'cash_sale') {
      const orig = (db.cashSales || []).find((x) => x.id === editTarget.id);
      if (!orig) return;
      const qCheck = validatePositiveAmount(editQty);
      if (!qCheck.ok) { setEditError(t.qtyRequiredError); return; }
      const rCheck = validatePositiveAmount(editRate);
      if (!rCheck.ok) { setEditError(t.rateRequiredError); return; }
      const disc = Math.max(0, Number(editDiscount) || 0);
      const total = calcCashSaleTotal(qCheck.value, rCheck.value, disc);
      if (total <= 0) { setEditError(t.totalGreaterZeroError); return; }
      onUpdateCashSale({
        ...orig,
        date: editDate,
        qty: qCheck.value,
        rate: rCheck.value,
        discount: disc,
        total,
        customerName: editCustomerName.trim() || 'Walk-in Customer',
        method: editMethod,
        note: editNote.trim(),
        updatedAt: formatPKTDateTime(),
      });
    } else if (editTarget.type === 'customer_receiving') {
      const orig = (db.customerReceivings || []).find((x) => x.id === editTarget.id);
      if (!orig) return;
      const aCheck = validatePositiveAmount(editAmount);
      if (!aCheck.ok) { setEditError(t.amountRequiredError); return; }
      const editAcc = editMethod !== 'Cash' ? getAccountsForMethod(editMethod).find((a) => a.id === editAccountId) : undefined;
      onUpdateCustomerReceiving({
        ...orig,
        date: editDate,
        amount: aCheck.value,
        method: editMethod,
        accountId: editAcc?.id || (editMethod === 'Cash' ? undefined : orig.accountId && editMethod === orig.method ? orig.accountId : undefined),
        accountName: editAcc ? formatPaymentAccountLabel(editAcc) : (editMethod === 'Cash' ? undefined : orig.accountId && editMethod === orig.method ? orig.accountName : undefined),
        note: editNote.trim(),
        updatedAt: formatPKTDateTime(),
      });
    } else if (editTarget.type === 'vendor_payment') {
      const orig = (db.vendorPayments || []).find((x) => x.id === editTarget.id);
      if (!orig) return;
      const aCheck = validatePositiveAmount(editAmount);
      if (!aCheck.ok) { setEditError(t.amountRequiredError); return; }
      const editAcc = editMethod !== 'Cash' ? getAccountsForMethod(editMethod).find((a) => a.id === editAccountId) : undefined;
      onUpdateVendorPayment({
        ...orig,
        date: editDate,
        amount: aCheck.value,
        method: editMethod,
        accountId: editAcc?.id || (editMethod === 'Cash' ? undefined : orig.accountId && editMethod === orig.method ? orig.accountId : undefined),
        accountName: editAcc ? formatPaymentAccountLabel(editAcc) : (editMethod === 'Cash' ? undefined : orig.accountId && editMethod === orig.method ? orig.accountName : undefined),
        note: editNote.trim(),
        updatedAt: formatPKTDateTime(),
      });
    } else {
      const orig = db.expenses.find((x) => x.id === editTarget.id);
      if (!orig) return;
      const aCheck = validatePositiveAmount(editAmount);
      if (!aCheck.ok) { setEditError(t.amountRequiredError); return; }
      const editAcc = editMethod !== 'Cash' ? getAccountsForMethod(editMethod).find((a) => a.id === editAccountId) : undefined;
      const noteText = editNote.trim();
      onUpdateExpense({
        ...orig,
        date: editDate,
        category: editCategory,
        paidTo: noteText,
        note: noteText,
        detail: noteText ? `${editCategory} — ${noteText}` : editCategory,
        amount: aCheck.value,
        paidBy: editMethod,
        accountId: editAcc?.id || (editMethod === 'Cash' ? undefined : orig.accountId && editMethod === orig.paidBy ? orig.accountId : undefined),
        accountName: editAcc ? formatPaymentAccountLabel(editAcc) : (editMethod === 'Cash' ? undefined : orig.accountId && editMethod === orig.paidBy ? orig.accountName : undefined),
        updatedAt: formatPKTDateTime(),
      });
    }

    setEditTarget(null);
    setStatusMessage({ type: 'ok', text: t.entryUpdatedCorrected });
  };

  const entryTypeLabel = (type: UnifiedDailyEntryType) => {
    if (type === 'cash_sale') return t.cashSale;
    if (type === 'customer_receiving') return t.customerReceiving;
    if (type === 'vendor_payment') return t.vendorPayment;
    return t.expense;
  };

  const entryBadgeClass = (type: UnifiedDailyEntryType) => {
    if (type === 'cash_sale') return 'bg-sky-950/50 text-sky-300 border border-sky-500/40';
    if (type === 'customer_receiving') return 'bg-emerald-950/50 text-emerald-300 border border-emerald-500/40';
    if (type === 'vendor_payment') return 'bg-amber-950/50 text-amber-300 border border-amber-500/40';
    return 'bg-red-950/50 text-red-300 border border-red-500/40';
  };

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#D4AF37]" />
              {t.rozanaEntry}
            </h2>
            <p className="text-xs text-slate-400">
              {isOwner ? t.ownerCanEditDeleteNote : t.staffViewOnlyNote}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {tabItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setStatusMessage(null);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors min-h-[42px] whitespace-nowrap ${
                  active
                    ? 'bg-[#D4AF37] text-[#0A1628]'
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-200 hover:border-[#D4AF37]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {statusMessage && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-semibold ${
              statusMessage.type === 'ok'
                ? 'border border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                : 'border border-red-500/40 bg-red-950/50 text-red-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="flex-1">{statusMessage.text}</span>
            <button type="button" onClick={() => setStatusMessage(null)} aria-label={t.close}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* ================= TAB 1: CASH SALE ================= */}
      {activeTab === 'cash_sale' && (
        <div className="space-y-5">
          {viewMode === 'list' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/40 bg-[#13233F] p-4">
              <div>
                <h3 className="text-base font-bold text-white">{t.cashSale}</h3>
                <p className="text-xs text-sky-300 mt-0.5">{t.cashSaleAccountingNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('add')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px] shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t.addCashSale}
              </button>
            </div>
          )}

          {viewMode === 'add' && (
          <form
            onSubmit={handleCashSaleSubmit}
            className="rounded-xl border border-sky-500/40 bg-[#13233F] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">{t.addCashSale}</h3>
                <p className="text-xs text-sky-300 mt-0.5">{t.cashSaleAccountingNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[38px]"
              >
                <ArrowLeft className={`w-3.5 h-3.5 ${language === 'ur' ? 'rotate-180' : ''}`} />
                {t.backToList}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.date} *</label>
                <input
                  type="date"
                  value={toInputDateValue(csDate)}
                  onChange={(e) => setCsDate(fromInputDateValue(e.target.value))}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">{t.selectItem} *</label>
                <select
                  value={csItemId}
                  onChange={(e) => handleSelectCashSaleItem(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                >
                  <option value="">-- {t.selectItem} --</option>
                  {sortItemList(db.inventory, (it) => it, 'category').map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.sku} — {it.category || 'Uncategorized'} | {it.name} ({t.stock}: {it.inHand} {it.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.method}</label>
                <select
                  value={csMethod}
                  onChange={(e) => setCsMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {translatePaymentMethod(m, language)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.quantity} *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={csQty}
                  onChange={(e) => setCsQty(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.rate} *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={csRate}
                  onChange={(e) => setCsRate(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.discount}</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={csDiscount}
                  onChange={(e) => setCsDiscount(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>

              <div className="rounded-lg border border-[#D4AF37]/50 bg-[#0A1628] px-3 py-2 flex flex-col justify-center">
                <span className="text-[11px] font-semibold text-[#D4AF37]">{t.total}</span>
                <span className="font-mono-num text-lg font-bold text-white">
                  {formatPKR(csTotal)}
                </span>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">
                  {t.customerNameOptional}
                </label>
                <input
                  type="text"
                  value={csCustomerName}
                  onChange={(e) => setCsCustomerName(e.target.value)}
                  placeholder={t.walkInCustomer}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">
                  {t.note} ({t.optional})
                </label>
                <input
                  type="text"
                  value={csNote}
                  onChange={(e) => setCsNote(e.target.value)}
                  placeholder={t.note}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>
            </div>

            {selectedItem && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#243B61] bg-[#0A1628] px-3.5 py-2.5 text-xs">
                <span className="text-slate-300">
                  {t.availableStock}:{' '}
                  <strong className="font-mono-num text-white">
                    {selectedItem.inHand} {selectedItem.unit}
                  </strong>
                </span>
                {Number(csQty) > selectedItem.inHand && (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t.stockWarningTitle}
                  </span>
                )}
              </div>
            )}

            {csError && (
              <p role="alert" className="text-xs font-semibold text-red-300">
                {csError}
              </p>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              {t.saveCashSale}
            </button>
          </form>
          )}

          {/* Recent Cash Sales */}
          {viewMode === 'list' && (
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 overflow-x-auto">
            <h4 className="text-sm font-bold text-white mb-3">{t.recentCashSales}</h4>
            <table className="w-full text-xs text-start border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2 px-3">{t.date}</th>
                  <th className="py-2 px-3">{t.item}</th>
                  <th className="py-2 px-3">{t.customer}</th>
                  <th className="py-2 px-3 text-end">{t.quantity}</th>
                  <th className="py-2 px-3 text-end">{t.total}</th>
                  <th className="py-2 px-3">{t.method}</th>
                  {isOwner && <th className="py-2 px-3">{t.actions}</th>}
                </tr>
              </thead>
              <tbody>
                {(db.cashSales || []).length === 0 ? (
                  <tr>
                    <td colSpan={isOwner ? 7 : 6} className="py-5 text-center text-slate-400">
                      {t.noEntriesFound}
                    </td>
                  </tr>
                ) : (
                  (db.cashSales || []).slice(0, 15).map((cs) => (
                    <tr key={cs.id} className="border-b border-[#243B61]/70">
                      <td className="py-2 px-3 font-mono-num">{cs.date}</td>
                      <td className="py-2 px-3">{cs.itemName}</td>
                      <td className="py-2 px-3">{cs.customerName}</td>
                      <td className="py-2 px-3 text-end font-mono-num">
                        {cs.qty} {cs.unit}
                      </td>
                      <td className="py-2 px-3 text-end font-mono-num font-bold text-sky-300">
                        {formatPKR(cs.total)}
                      </td>
                      <td className="py-2 px-3">{translatePaymentMethod(cs.method, language)}</td>
                      {isOwner && (
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={t.edit}
                              onClick={() =>
                                openEditModal({
                                  id: cs.id,
                                  type: 'cash_sale',
                                  date: cs.date,
                                  createdAt: cs.createdAt,
                                  createdAtMs: cs.createdAtMs,
                                  partyOrCategory: cs.customerName,
                                  note: cs.note,
                                  method: cs.method,
                                  amount: cs.total,
                                  direction: 'in',
                                  createdBy: cs.createdBy,
                                })
                              }
                              className="p-1.5 rounded border border-[#243B61] text-[#D4AF37]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={t.delete}
                              onClick={() =>
                                setDeleteTarget({
                                  id: cs.id,
                                  type: 'cash_sale',
                                  date: cs.date,
                                  createdAt: cs.createdAt,
                                  createdAtMs: cs.createdAtMs,
                                  partyOrCategory: cs.customerName,
                                  note: cs.note,
                                  method: cs.method,
                                  amount: cs.total,
                                  direction: 'in',
                                  createdBy: cs.createdBy,
                                })
                              }
                              className="p-1.5 rounded border border-red-500/40 text-red-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: CUSTOMER RECEIVING ================= */}
      {activeTab === 'customer_receiving' && (
        <div className="space-y-5">
          {viewMode === 'list' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-[#13233F] p-4">
              <div>
                <h3 className="text-base font-bold text-white">{t.customerReceiving}</h3>
                <p className="text-xs text-emerald-300 mt-0.5">{t.receivingAccountingNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('add')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px] shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t.addCustomerReceiving}
              </button>
            </div>
          )}

          {viewMode === 'add' && (
          <form
            onSubmit={handleReceivingSubmit}
            className="rounded-xl border border-emerald-500/40 bg-[#13233F] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">{t.addCustomerReceiving}</h3>
                <p className="text-xs text-emerald-300 mt-0.5">{t.receivingAccountingNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[38px]"
              >
                <ArrowLeft className={`w-3.5 h-3.5 ${language === 'ur' ? 'rotate-180' : ''}`} />
                {t.backToList}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">{t.selectCustomer} *</label>
                <select
                  value={crCustomerId}
                  onChange={(e) => {
                    setCrCustomerId(e.target.value);
                    setCrError('');
                  }}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                >
                  <option value="">-- {t.selectCustomer} --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.city ? `(${c.city})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.date} *</label>
                <input
                  type="date"
                  value={toInputDateValue(crDate)}
                  onChange={(e) => setCrDate(fromInputDateValue(e.target.value))}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.method}</label>
                <select
                  value={crMethod}
                  onChange={(e) => {
                    setCrMethod(e.target.value as PaymentMethod);
                    setCrAccountId('');
                  }}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {translatePaymentMethod(m, language)}
                    </option>
                  ))}
                </select>
              </div>

              {crMethod !== 'Cash' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#D4AF37] mb-1">
                    {translatePaymentMethod(crMethod, language)}{' '}
                    {language === 'ur' ? 'اکاؤنٹ منتخب کریں' : 'Account'} *
                  </label>
                  {getAccountsForMethod(crMethod).length > 0 ? (
                    <select
                      value={crAccountId}
                      onChange={(e) => {
                        setCrAccountId(e.target.value);
                        setCrError('');
                      }}
                      className="w-full rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                      required
                    >
                      <option value="">
                        -- {translatePaymentMethod(crMethod, language)}{' '}
                        {language === 'ur' ? 'منتخب کریں' : 'Select'} --
                      </option>
                      {getAccountsForMethod(crMethod).map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {formatPaymentAccountLabel(acc)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200">
                      {language === 'ur'
                        ? `ابھی کوئی ${translatePaymentMethod(crMethod, language)} اکاؤنٹ شامل نہیں ہے۔ فی الحال (General) میں محفوظ ہوگا یا "آج کا حساب" / "ترتیبات" میں جا کر اکاؤنٹ شامل کریں۔`
                        : `No ${translatePaymentMethod(crMethod, language)} account added yet. Entry will save as ${translatePaymentMethod(crMethod, language)} (General) until you add accounts in Today's Account or Settings.`}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.amount} *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={crAmount}
                  onChange={(e) => setCrAmount(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs text-slate-300 mb-1">
                  {t.note} ({t.optional})
                </label>
                <input
                  type="text"
                  value={crNote}
                  onChange={(e) => setCrNote(e.target.value)}
                  placeholder={t.note}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>
            </div>

            {selectedCustomerBal && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#243B61] bg-[#0A1628] p-3.5 text-xs">
                <div>
                  <span className="text-slate-400">{t.udhaarBeforeReceiving}:</span>
                  <p className="font-mono-num text-base font-bold text-red-300 mt-0.5">
                    {formatPKR(selectedCustomerBal.balance)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">{t.balanceAfterReceiving}:</span>
                  <p className="font-mono-num text-base font-bold text-emerald-300 mt-0.5">
                    {formatPKR(selectedCustomerBal.balance - (Number(crAmount) || 0))}
                  </p>
                </div>
              </div>
            )}

            {crError && (
              <p role="alert" className="text-xs font-semibold text-red-300">
                {crError}
              </p>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              {t.saveReceiving}
            </button>
          </form>
          )}

          {viewMode === 'list' && (
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 overflow-x-auto">
            <h4 className="text-sm font-bold text-white mb-3">{t.recentReceivings}</h4>
            <table className="w-full text-xs text-start border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2 px-3">{t.date}</th>
                  <th className="py-2 px-3">{t.customer}</th>
                  <th className="py-2 px-3 text-end">{t.amount}</th>
                  <th className="py-2 px-3">{t.method}</th>
                  <th className="py-2 px-3">{t.note}</th>
                  {isOwner && <th className="py-2 px-3">{t.actions}</th>}
                </tr>
              </thead>
              <tbody>
                {(db.customerReceivings || []).length === 0 ? (
                  <tr>
                    <td colSpan={isOwner ? 6 : 5} className="py-5 text-center text-slate-400">
                      {t.noEntriesFound}
                    </td>
                  </tr>
                ) : (
                  (db.customerReceivings || []).slice(0, 15).map((cr) => (
                    <tr key={cr.id} className="border-b border-[#243B61]/70">
                      <td className="py-2 px-3 font-mono-num">{cr.date}</td>
                      <td className="py-2 px-3 font-semibold">{cr.customerName}</td>
                      <td className="py-2 px-3 text-end font-mono-num font-bold text-emerald-300">
                        {formatPKR(cr.amount)}
                      </td>
                      <td className="py-2 px-3">
                        {getMethodAccountDisplay(cr.method, cr.accountId, cr.accountName)}
                      </td>
                      <td className="py-2 px-3">
                        {cr.note || '—'}
                        {cr.isAdvance && (
                          <span className="ms-1.5 inline-block rounded bg-amber-950/50 border border-amber-500/40 px-1.5 py-0.5 text-[10px] text-amber-300">
                            {t.advanceBadge}: {formatPKR(cr.advanceAmount || 0)}
                          </span>
                        )}
                      </td>
                      {isOwner && (
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={t.edit}
                              onClick={() =>
                                openEditModal({
                                  id: cr.id,
                                  type: 'customer_receiving',
                                  date: cr.date,
                                  createdAt: cr.createdAt,
                                  createdAtMs: cr.createdAtMs,
                                  partyOrCategory: cr.customerName,
                                  note: cr.note,
                                  method: cr.method,
                                  amount: cr.amount,
                                  direction: 'in',
                                  createdBy: cr.createdBy,
                                })
                              }
                              className="p-1.5 rounded border border-[#243B61] text-[#D4AF37]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={t.delete}
                              onClick={() =>
                                setDeleteTarget({
                                  id: cr.id,
                                  type: 'customer_receiving',
                                  date: cr.date,
                                  createdAt: cr.createdAt,
                                  createdAtMs: cr.createdAtMs,
                                  partyOrCategory: cr.customerName,
                                  note: cr.note,
                                  method: cr.method,
                                  amount: cr.amount,
                                  direction: 'in',
                                  createdBy: cr.createdBy,
                                })
                              }
                              className="p-1.5 rounded border border-red-500/40 text-red-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: VENDOR PAYMENT ================= */}
      {activeTab === 'vendor_payment' && (
        <div className="space-y-5">
          {viewMode === 'list' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-[#13233F] p-4">
              <div>
                <h3 className="text-base font-bold text-white">{t.vendorPayment}</h3>
                <p className="text-xs text-amber-300 mt-0.5">{t.vendorAccountingNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('add')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px] shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t.addVendorPayment}
              </button>
            </div>
          )}

          {viewMode === 'add' && (
          <form
            onSubmit={handleVendorPaymentSubmit}
            className="rounded-xl border border-amber-500/40 bg-[#13233F] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">{t.addVendorPayment}</h3>
                <p className="text-xs text-amber-300 mt-0.5">{t.vendorAccountingNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[38px]"
              >
                <ArrowLeft className={`w-3.5 h-3.5 ${language === 'ur' ? 'rotate-180' : ''}`} />
                {t.backToList}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">{t.selectVendor} *</label>
                <select
                  value={vpVendorId}
                  onChange={(e) => {
                    setVpVendorId(e.target.value);
                    setVpError('');
                  }}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                >
                  <option value="">-- {t.selectVendor} --</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} {v.city ? `(${v.city})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.date} *</label>
                <input
                  type="date"
                  value={toInputDateValue(vpDate)}
                  onChange={(e) => setVpDate(fromInputDateValue(e.target.value))}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.method}</label>
                <select
                  value={vpMethod}
                  onChange={(e) => {
                    setVpMethod(e.target.value as PaymentMethod);
                    setVpAccountId('');
                  }}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {translatePaymentMethod(m, language)}
                    </option>
                  ))}
                </select>
              </div>

              {vpMethod !== 'Cash' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#D4AF37] mb-1">
                    {translatePaymentMethod(vpMethod, language)}{' '}
                    {language === 'ur' ? 'اکاؤنٹ منتخب کریں' : 'Account'} *
                  </label>
                  {getAccountsForMethod(vpMethod).length > 0 ? (
                    <select
                      value={vpAccountId}
                      onChange={(e) => {
                        setVpAccountId(e.target.value);
                        setVpError('');
                      }}
                      className="w-full rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                      required
                    >
                      <option value="">
                        -- {translatePaymentMethod(vpMethod, language)}{' '}
                        {language === 'ur' ? 'منتخب کریں' : 'Select'} --
                      </option>
                      {getAccountsForMethod(vpMethod).map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {formatPaymentAccountLabel(acc)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200">
                      {language === 'ur'
                        ? `ابھی کوئی ${translatePaymentMethod(vpMethod, language)} اکاؤنٹ شامل نہیں ہے۔ فی الحال (General) میں محفوظ ہوگا یا "آج کا حساب" / "ترتیبات" میں جا کر اکاؤنٹ شامل کریں۔`
                        : `No ${translatePaymentMethod(vpMethod, language)} account added yet. Entry will save as ${translatePaymentMethod(vpMethod, language)} (General) until you add accounts in Today's Account or Settings.`}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.amount} *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={vpAmount}
                  onChange={(e) => setVpAmount(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs text-slate-300 mb-1">
                  {t.note} ({t.optional})
                </label>
                <input
                  type="text"
                  value={vpNote}
                  onChange={(e) => setVpNote(e.target.value)}
                  placeholder={t.note}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>
            </div>

            {selectedVendorBal && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#243B61] bg-[#0A1628] p-3.5 text-xs">
                <div>
                  <span className="text-slate-400">{t.payableBeforePayment}:</span>
                  <p className="font-mono-num text-base font-bold text-amber-300 mt-0.5">
                    {formatPKR(selectedVendorBal.balance)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">{t.balanceAfterPayment}:</span>
                  <p className="font-mono-num text-base font-bold text-emerald-300 mt-0.5">
                    {formatPKR(selectedVendorBal.balance - (Number(vpAmount) || 0))}
                  </p>
                </div>
              </div>
            )}

            {vpError && (
              <p role="alert" className="text-xs font-semibold text-red-300">
                {vpError}
              </p>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              {t.saveVendorPayment}
            </button>
          </form>
          )}

          {viewMode === 'list' && (
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 overflow-x-auto">
            <h4 className="text-sm font-bold text-white mb-3">{t.recentVendorPayments}</h4>
            <table className="w-full text-xs text-start border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2 px-3">{t.date}</th>
                  <th className="py-2 px-3">{t.vendor}</th>
                  <th className="py-2 px-3 text-end">{t.amount}</th>
                  <th className="py-2 px-3">{t.method}</th>
                  <th className="py-2 px-3">{t.note}</th>
                  {isOwner && <th className="py-2 px-3">{t.actions}</th>}
                </tr>
              </thead>
              <tbody>
                {(db.vendorPayments || []).length === 0 ? (
                  <tr>
                    <td colSpan={isOwner ? 6 : 5} className="py-5 text-center text-slate-400">
                      {t.noEntriesFound}
                    </td>
                  </tr>
                ) : (
                  (db.vendorPayments || []).slice(0, 15).map((vp) => (
                    <tr key={vp.id} className="border-b border-[#243B61]/70">
                      <td className="py-2 px-3 font-mono-num">{vp.date}</td>
                      <td className="py-2 px-3 font-semibold">{vp.vendorName}</td>
                      <td className="py-2 px-3 text-end font-mono-num font-bold text-amber-300">
                        {formatPKR(vp.amount)}
                      </td>
                      <td className="py-2 px-3">
                        {getMethodAccountDisplay(vp.method, vp.accountId, vp.accountName)}
                      </td>
                      <td className="py-2 px-3">
                        {vp.note || '—'}
                        {vp.isAdvance && (
                          <span className="ms-1.5 inline-block rounded bg-amber-950/50 border border-amber-500/40 px-1.5 py-0.5 text-[10px] text-amber-300">
                            {t.advanceBadge}: {formatPKR(vp.advanceAmount || 0)}
                          </span>
                        )}
                      </td>
                      {isOwner && (
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={t.edit}
                              onClick={() =>
                                openEditModal({
                                  id: vp.id,
                                  type: 'vendor_payment',
                                  date: vp.date,
                                  createdAt: vp.createdAt,
                                  createdAtMs: vp.createdAtMs,
                                  partyOrCategory: vp.vendorName,
                                  note: vp.note,
                                  method: vp.method,
                                  amount: vp.amount,
                                  direction: 'out',
                                  createdBy: vp.createdBy,
                                })
                              }
                              className="p-1.5 rounded border border-[#243B61] text-[#D4AF37]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={t.delete}
                              onClick={() =>
                                setDeleteTarget({
                                  id: vp.id,
                                  type: 'vendor_payment',
                                  date: vp.date,
                                  createdAt: vp.createdAt,
                                  createdAtMs: vp.createdAtMs,
                                  partyOrCategory: vp.vendorName,
                                  note: vp.note,
                                  method: vp.method,
                                  amount: vp.amount,
                                  direction: 'out',
                                  createdBy: vp.createdBy,
                                })
                              }
                              className="p-1.5 rounded border border-red-500/40 text-red-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: EXPENSE ================= */}
      {activeTab === 'expense' && (
        <div className="space-y-5">
          {viewMode === 'list' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-[#13233F] p-4">
              <div>
                <h3 className="text-base font-bold text-white">{t.expense}</h3>
                <p className="text-xs text-red-300 mt-0.5">{t.expenseAccountingNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('add')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px] shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t.addExpense}
              </button>
            </div>
          )}

          {viewMode === 'add' && (
          <form
            onSubmit={handleExpenseSubmit}
            className="rounded-xl border border-red-500/40 bg-[#13233F] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">{t.addExpense}</h3>
                <p className="text-xs text-red-300 mt-0.5">{t.expenseAccountingNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[38px]"
              >
                <ArrowLeft className={`w-3.5 h-3.5 ${language === 'ur' ? 'rotate-180' : ''}`} />
                {t.backToList}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.date} *</label>
                <input
                  type="date"
                  value={toInputDateValue(expDate)}
                  onChange={(e) => setExpDate(fromInputDateValue(e.target.value))}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.amount} *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.category} *</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                >
                  {expenseCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {translateExpenseCategory(cat, language)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.method}</label>
                <select
                  value={expMethod}
                  onChange={(e) => {
                    setExpMethod(e.target.value as PaymentMethod);
                    setExpAccountId('');
                  }}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {translatePaymentMethod(m, language)}
                    </option>
                  ))}
                </select>
              </div>

              {expMethod !== 'Cash' && (
                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="block text-xs text-[#D4AF37] mb-1">
                    {translatePaymentMethod(expMethod, language)}{' '}
                    {language === 'ur' ? 'اکاؤنٹ منتخب کریں' : 'Account'} *
                  </label>
                  {getAccountsForMethod(expMethod).length > 0 ? (
                    <select
                      value={expAccountId}
                      onChange={(e) => {
                        setExpAccountId(e.target.value);
                        setExpError('');
                      }}
                      className="w-full rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                      required
                    >
                      <option value="">
                        -- {translatePaymentMethod(expMethod, language)}{' '}
                        {language === 'ur' ? 'منتخب کریں' : 'Select'} --
                      </option>
                      {getAccountsForMethod(expMethod).map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {formatPaymentAccountLabel(acc)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200">
                      {language === 'ur'
                        ? `ابھی کوئی ${translatePaymentMethod(expMethod, language)} اکاؤنٹ شامل نہیں ہے۔ فی الحال (General) میں محفوظ ہوگا یا "آج کا حساب" / "ترتیبات" میں جا کر اکاؤنٹ شامل کریں۔`
                        : `No ${translatePaymentMethod(expMethod, language)} account added yet. Entry will save as ${translatePaymentMethod(expMethod, language)} (General) until you add accounts in Today's Account or Settings.`}
                    </div>
                  )}
                </div>
              )}

              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block text-xs text-slate-300 mb-1">{t.paidToNote}</label>
                <input
                  type="text"
                  value={expPaidTo}
                  onChange={(e) => setExpPaidTo(e.target.value)}
                  placeholder={t.paidToNote}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>
            </div>

            {isOwner && (
              <div className="flex flex-wrap items-end gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] p-3">
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-[11px] font-semibold text-[#D4AF37] mb-1">
                    {t.addCustomCategory}
                  </label>
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder={t.newCategoryPlaceholder}
                    className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-xs text-white min-h-[38px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCategorySubmit}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/15 px-3.5 py-2 text-xs font-bold text-[#D4AF37] min-h-[38px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.addCategoryBtn}
                </button>
              </div>
            )}

            {expError && (
              <p role="alert" className="text-xs font-semibold text-red-300">
                {expError}
              </p>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              {t.saveExpense}
            </button>
          </form>
          )}

          {viewMode === 'list' && (
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 overflow-x-auto">
            <h4 className="text-sm font-bold text-white mb-3">{t.recentExpenses}</h4>
            <table className="w-full text-xs text-start border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2 px-3">{t.date}</th>
                  <th className="py-2 px-3">{t.category}</th>
                  <th className="py-2 px-3">{t.paidToNote}</th>
                  <th className="py-2 px-3 text-end">{t.amount}</th>
                  <th className="py-2 px-3">{t.method}</th>
                  {isOwner && <th className="py-2 px-3">{t.actions}</th>}
                </tr>
              </thead>
              <tbody>
                {db.expenses.length === 0 ? (
                  <tr>
                    <td colSpan={isOwner ? 6 : 5} className="py-5 text-center text-slate-400">
                      {t.noEntriesFound}
                    </td>
                  </tr>
                ) : (
                  db.expenses.slice(0, 15).map((exp) => (
                    <tr key={exp.id} className="border-b border-[#243B61]/70">
                      <td className="py-2 px-3 font-mono-num">{exp.date}</td>
                      <td className="py-2 px-3 font-semibold">
                        {translateExpenseCategory(exp.category || 'Other', language)}
                      </td>
                      <td className="py-2 px-3">{exp.paidTo || exp.note || exp.detail || '—'}</td>
                      <td className="py-2 px-3 text-end font-mono-num font-bold text-red-300">
                        {formatPKR(exp.amount)}
                      </td>
                      <td className="py-2 px-3">
                        {getMethodAccountDisplay(exp.paidBy, exp.accountId, exp.accountName)}
                      </td>
                      {isOwner && (
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={t.edit}
                              onClick={() =>
                                openEditModal({
                                  id: exp.id,
                                  type: 'expense',
                                  date: exp.date,
                                  createdAt: exp.createdAt || exp.date,
                                  createdAtMs: exp.createdAtMs || 0,
                                  partyOrCategory: exp.category || 'Other',
                                  note: exp.paidTo || exp.note || exp.detail,
                                  method: exp.paidBy,
                                  amount: exp.amount,
                                  direction: 'out',
                                  createdBy: exp.createdBy || 'Owner',
                                })
                              }
                              className="p-1.5 rounded border border-[#243B61] text-[#D4AF37]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={t.delete}
                              onClick={() =>
                                setDeleteTarget({
                                  id: exp.id,
                                  type: 'expense',
                                  date: exp.date,
                                  createdAt: exp.createdAt || exp.date,
                                  createdAtMs: exp.createdAtMs || 0,
                                  partyOrCategory: exp.category || 'Other',
                                  note: exp.paidTo || exp.note || exp.detail,
                                  method: exp.paidBy,
                                  amount: exp.amount,
                                  direction: 'out',
                                  createdBy: exp.createdBy || 'Owner',
                                })
                              }
                              className="p-1.5 rounded border border-red-500/40 text-red-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ================= TAB 5: TODAY'S ACCOUNT (AAJ KA HISAB) ================= */}
      {activeTab === 'aaj_ka_hisab' && (
        <div className="space-y-5">
          {/* Quick Account Management Shortcuts */}
          {onSaveCashOpening && onSavePaymentAccount && onDeletePaymentAccount && (
            <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#D4AF37]">
                  {language === 'ur'
                    ? 'اوپننگ بیلنس اور اکاؤنٹس'
                    : 'Opening Balance & Accounts'}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'opening', label: language === 'ur' ? 'اوپننگ بیلنس' : 'Opening Balance' },
                      { id: 'bank', label: language === 'ur' ? 'بینک اکاؤنٹس' : 'Bank Accounts' },
                      { id: 'easypaisa', label: language === 'ur' ? 'ایزی پیسہ اکاؤنٹس' : 'Easypaisa Accounts' },
                      { id: 'jazzcash', label: language === 'ur' ? 'جاز کیش اکاؤنٹس' : 'JazzCash Accounts' },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() =>
                        setAccountsPanelOpen((prev) => (prev === btn.id ? null : btn.id))
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[34px] ${
                        accountsPanelOpen === btn.id
                          ? 'bg-[#D4AF37] text-[#0A1628]'
                          : 'border border-[#243B61] bg-[#0A1628] text-slate-200 hover:border-[#D4AF37]'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {accountsPanelOpen && (
                <AccountsOpeningPanel
                  key={accountsPanelOpen}
                  db={db}
                  currentUser={currentUser}
                  initialTab={accountsPanelOpen}
                  onSaveCashOpening={onSaveCashOpening}
                  onSavePaymentAccount={onSavePaymentAccount}
                  onDeletePaymentAccount={onDeletePaymentAccount}
                />
              )}
            </div>
          )}

          {/* Separate Account Balances Breakdown */}
          <div className="rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-white">
                {language === 'ur'
                  ? 'اکاؤنٹ وائز الگ الگ بیلنس'
                  : 'Separate Account Balances (Opening + In − Out)'}
              </h3>
              <div className="rounded-lg border border-[#D4AF37] bg-[#0A1628] px-3.5 py-1.5 text-xs">
                <span className="text-slate-300">
                  {language === 'ur' ? 'کل بیلنس: ' : 'Total Balance: '}
                </span>
                <strong className="font-mono-num text-sm text-[#D4AF37]">
                  {formatPKR(accountBalances.grandTotal.balance)}
                </strong>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#243B61] bg-[#0A1628]">
              <table className="w-full text-xs text-start border-collapse min-w-[660px]">
                <thead>
                  <tr className="border-b border-[#243B61] text-[#D4AF37]">
                    <th className="py-2.5 px-3">{language === 'ur' ? 'اکاؤنٹ' : 'Account'}</th>
                    <th className="py-2.5 px-3 text-end">{language === 'ur' ? 'اوپننگ' : 'Opening'}</th>
                    <th className="py-2.5 px-3 text-end">{language === 'ur' ? 'وصول شدہ (+)' : 'Received (+)'}</th>
                    <th className="py-2.5 px-3 text-end">{language === 'ur' ? 'وینڈر ادائیگی (−)' : 'Vendor Paid (−)'}</th>
                    <th className="py-2.5 px-3 text-end">{language === 'ur' ? 'اخراجات (−)' : 'Expense (−)'}</th>
                    <th className="py-2.5 px-3 text-end">{language === 'ur' ? 'اب کتنا بچا' : 'Balance'}</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Cash in Hand */}
                  <tr className="border-b border-[#243B61]/70 bg-[#13233F]/40">
                    <td className="py-2.5 px-3 font-bold text-emerald-300">
                      {language === 'ur' ? 'کیش ان ہینڈ' : 'Cash in Hand'}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono-num">{formatPKR(accountBalances.cash.opening)}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num text-emerald-300">+{formatPKR(accountBalances.cash.received)}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num text-amber-300">-{formatPKR(accountBalances.cash.vendorPaid)}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num text-red-300">-{formatPKR(accountBalances.cash.expense)}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num font-bold text-emerald-300">{formatPKR(accountBalances.cash.balance)}</td>
                  </tr>
                  {/* Bank rows */}
                  {accountBalances.bank.map((r) => (
                    <tr key={r.id} className="border-b border-[#243B61]/60">
                      <td className="py-2 px-3">
                        <span className="font-semibold text-sky-300">{r.label}</span>
                        {r.subtitle && <span className="ms-1.5 text-[10px] text-slate-400" dir="ltr">({r.subtitle})</span>}
                      </td>
                      <td className="py-2 px-3 text-end font-mono-num">{formatPKR(r.opening)}</td>
                      <td className="py-2 px-3 text-end font-mono-num text-emerald-300">+{formatPKR(r.received)}</td>
                      <td className="py-2 px-3 text-end font-mono-num text-amber-300">-{formatPKR(r.vendorPaid)}</td>
                      <td className="py-2 px-3 text-end font-mono-num text-red-300">-{formatPKR(r.expense)}</td>
                      <td className="py-2 px-3 text-end font-mono-num font-bold text-sky-300">{formatPKR(r.balance)}</td>
                    </tr>
                  ))}
                  {accountBalances.bank.length > 0 && (
                    <tr className="border-b border-[#243B61] bg-sky-950/20 text-[11px] font-bold">
                      <td className="py-1.5 px-3 text-sky-200">{language === 'ur' ? 'کل بینک بیلنس' : 'Total Bank Balance'}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num">{formatPKR(accountBalances.totalBank.opening)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-emerald-300">+{formatPKR(accountBalances.totalBank.received)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-amber-300">-{formatPKR(accountBalances.totalBank.vendorPaid)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-red-300">-{formatPKR(accountBalances.totalBank.expense)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-sky-200">{formatPKR(accountBalances.totalBank.balance)}</td>
                    </tr>
                  )}
                  {/* Easypaisa rows */}
                  {accountBalances.easypaisa.map((r) => (
                    <tr key={r.id} className="border-b border-[#243B61]/60">
                      <td className="py-2 px-3">
                        <span className="font-semibold text-emerald-200">{r.label}</span>
                        {r.subtitle && <span className="ms-1.5 text-[10px] text-slate-400" dir="ltr">({r.subtitle})</span>}
                      </td>
                      <td className="py-2 px-3 text-end font-mono-num">{formatPKR(r.opening)}</td>
                      <td className="py-2 px-3 text-end font-mono-num text-emerald-300">+{formatPKR(r.received)}</td>
                      <td className="py-2 px-3 text-end font-mono-num text-amber-300">-{formatPKR(r.vendorPaid)}</td>
                      <td className="py-2 px-3 text-end font-mono-num text-red-300">-{formatPKR(r.expense)}</td>
                      <td className="py-2 px-3 text-end font-mono-num font-bold text-emerald-200">{formatPKR(r.balance)}</td>
                    </tr>
                  ))}
                  {accountBalances.easypaisa.length > 0 && (
                    <tr className="border-b border-[#243B61] bg-emerald-950/20 text-[11px] font-bold">
                      <td className="py-1.5 px-3 text-emerald-200">{language === 'ur' ? 'کل ایزی پیسہ بیلنس' : 'Total Easypaisa Balance'}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num">{formatPKR(accountBalances.totalEasypaisa.opening)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-emerald-300">+{formatPKR(accountBalances.totalEasypaisa.received)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-amber-300">-{formatPKR(accountBalances.totalEasypaisa.vendorPaid)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-red-300">-{formatPKR(accountBalances.totalEasypaisa.expense)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-emerald-200">{formatPKR(accountBalances.totalEasypaisa.balance)}</td>
                    </tr>
                  )}
                  {/* JazzCash rows */}
                  {accountBalances.jazzcash.map((r) => (
                    <tr key={r.id} className="border-b border-[#243B61]/60">
                      <td className="py-2 px-3">
                        <span className="font-semibold text-amber-200">{r.label}</span>
                        {r.subtitle && <span className="ms-1.5 text-[10px] text-slate-400" dir="ltr">({r.subtitle})</span>}
                      </td>
                      <td className="py-2 px-3 text-end font-mono-num">{formatPKR(r.opening)}</td>
                      <td className="py-2 px-3 text-end font-mono-num text-emerald-300">+{formatPKR(r.received)}</td>
                      <td className="py-2 px-3 text-end font-mono-num text-amber-300">-{formatPKR(r.vendorPaid)}</td>
                      <td className="py-2 px-3 text-end font-mono-num text-red-300">-{formatPKR(r.expense)}</td>
                      <td className="py-2 px-3 text-end font-mono-num font-bold text-amber-200">{formatPKR(r.balance)}</td>
                    </tr>
                  ))}
                  {accountBalances.jazzcash.length > 0 && (
                    <tr className="border-b border-[#243B61] bg-amber-950/20 text-[11px] font-bold">
                      <td className="py-1.5 px-3 text-amber-200">{language === 'ur' ? 'کل جاز کیش بیلنس' : 'Total JazzCash Balance'}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num">{formatPKR(accountBalances.totalJazzCash.opening)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-emerald-300">+{formatPKR(accountBalances.totalJazzCash.received)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-amber-300">-{formatPKR(accountBalances.totalJazzCash.vendorPaid)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-red-300">-{formatPKR(accountBalances.totalJazzCash.expense)}</td>
                      <td className="py-1.5 px-3 text-end font-mono-num text-amber-200">{formatPKR(accountBalances.totalJazzCash.balance)}</td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-[#13233F] font-extrabold text-[#D4AF37]">
                    <td className="py-2.5 px-3">{language === 'ur' ? 'سب کا کل بیلنس' : 'Grand Total'}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num">{formatPKR(accountBalances.grandTotal.opening)}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num text-emerald-300">+{formatPKR(accountBalances.grandTotal.received)}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num text-amber-300">-{formatPKR(accountBalances.grandTotal.vendorPaid)}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num text-red-300">-{formatPKR(accountBalances.grandTotal.expense)}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num text-sm">{formatPKR(accountBalances.grandTotal.balance)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Summary Totals */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="rounded-xl border border-emerald-500/40 bg-[#13233F] p-3.5">
              <span className="block text-[11px] font-bold text-emerald-300">{t.todaysReceiving}</span>
              <span className="mt-1 block font-mono-num text-base font-bold text-white">
                {formatPKR(totals.totalReceiving)}
              </span>
            </div>
            <div className="rounded-xl border border-amber-500/40 bg-[#13233F] p-3.5">
              <span className="block text-[11px] font-bold text-amber-300">{t.todaysVendorPayment}</span>
              <span className="mt-1 block font-mono-num text-base font-bold text-white">
                {formatPKR(totals.totalVendorPayment)}
              </span>
            </div>
            <div className="rounded-xl border border-red-500/40 bg-[#13233F] p-3.5">
              <span className="block text-[11px] font-bold text-red-300">{t.todaysExpense}</span>
              <span className="mt-1 block font-mono-num text-base font-bold text-white">
                {formatPKR(totals.totalExpense)}
              </span>
            </div>
            <div className="rounded-xl border border-emerald-500/40 bg-[#13233F] p-3.5">
              <span className="block text-[11px] font-bold text-emerald-300">{t.cashIn}</span>
              <span className="mt-1 block font-mono-num text-base font-bold text-emerald-200">
                {formatPKR(totals.cashIn)}
              </span>
            </div>
            <div className="rounded-xl border border-red-500/40 bg-[#13233F] p-3.5">
              <span className="block text-[11px] font-bold text-red-300">{t.cashOut}</span>
              <span className="mt-1 block font-mono-num text-base font-bold text-red-200">
                {formatPKR(totals.cashOut)}
              </span>
            </div>
            <div className="rounded-xl border border-[#D4AF37] bg-[#13233F] p-3.5 col-span-2 md:col-span-1">
              <span className="block text-[11px] font-bold text-[#D4AF37]">{t.closingCash}</span>
              <span className="mt-1 block font-mono-num text-base font-bold text-white">
                {formatPKR(totals.closingCash)}
              </span>
            </div>
          </div>

          {/* Filters */}
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: t.all },
                  { id: 'customer_receiving', label: t.customerReceiving },
                  { id: 'vendor_payment', label: t.vendorPayment },
                  { id: 'expense', label: t.expense },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTypeFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[34px] ${
                    typeFilter === f.id
                      ? 'bg-[#D4AF37] text-[#0A1628]'
                      : 'border border-[#243B61] bg-[#0A1628] text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDateScope('today')}
                  className={`flex-1 rounded-lg px-2 py-2 text-xs font-semibold min-h-[40px] ${
                    dateScope === 'today'
                      ? 'bg-[#D4AF37] text-[#0A1628]'
                      : 'border border-[#243B61] bg-[#0A1628] text-slate-200'
                  }`}
                >
                  {t.todayOnly}
                </button>
                <button
                  type="button"
                  onClick={() => setDateScope('all')}
                  className={`flex-1 rounded-lg px-2 py-2 text-xs font-semibold min-h-[40px] ${
                    dateScope === 'all'
                      ? 'bg-[#D4AF37] text-[#0A1628]'
                      : 'border border-[#243B61] bg-[#0A1628] text-slate-200'
                  }`}
                >
                  {t.allDates}
                </button>
              </div>

              <input
                type="date"
                aria-label={t.dateFrom}
                value={toInputDateValue(fromDate)}
                onChange={(e) => {
                  setFromDate(fromInputDateValue(e.target.value));
                  setDateScope('range');
                }}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
              />
              <input
                type="date"
                aria-label={t.dateTo}
                value={toInputDateValue(toDate)}
                onChange={(e) => {
                  setToDate(fromInputDateValue(e.target.value));
                  setDateScope('range');
                }}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
              />

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] ps-9 pe-3 py-2 text-xs text-white min-h-[40px]"
                />
              </div>
            </div>
          </div>

          {/* Unified Ledger Table */}
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2.5 px-3">{t.date} / {t.time}</th>
                  <th className="py-2.5 px-3">{t.type}</th>
                  <th className="py-2.5 px-3">{t.partyOrCategory}</th>
                  <th className="py-2.5 px-3">{t.details}</th>
                  <th className="py-2.5 px-3">{t.method}</th>
                  <th className="py-2.5 px-3 text-end">{t.amount}</th>
                  <th className="py-2.5 px-3">{t.addedBy}</th>
                  {isOwner && <th className="py-2.5 px-3">{t.actions}</th>}
                </tr>
              </thead>
              <tbody>
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={isOwner ? 8 : 7} className="py-6 text-center text-slate-400">
                      {t.noEntriesFound}
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((e) => (
                    <tr key={`${e.type}_${e.id}`} className="border-b border-[#243B61]/70">
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono-num">
                        <div>{e.date}</div>
                        <div className="text-[10px] text-slate-400">{e.createdAt}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${entryBadgeClass(e.type)}`}>
                          {entryTypeLabel(e.type)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold">
                        {e.type === 'expense'
                          ? translateExpenseCategory(e.partyOrCategory, language)
                          : e.partyOrCategory}
                      </td>
                      <td className="py-2.5 px-3">
                        {e.note || '—'}
                        {e.isAdvance && (
                          <span className="ms-1.5 inline-block rounded bg-amber-950/50 border border-amber-500/40 px-1.5 py-0.5 text-[10px] text-amber-300">
                            {t.advanceBadge}: {formatPKR(e.advanceAmount || 0)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {getMethodAccountDisplay(e.method, e.accountId, e.accountName)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-end font-mono-num font-bold ${
                          e.direction === 'in' ? 'text-emerald-300' : 'text-red-300'
                        }`}
                      >
                        {e.direction === 'in' ? '+' : '-'}{formatPKR(e.amount)}
                      </td>
                      <td className="py-2.5 px-3">{e.createdBy}</td>
                      {isOwner && (
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={t.edit}
                              onClick={() => openEditModal(e)}
                              className="p-1.5 rounded border border-[#243B61] text-[#D4AF37]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={t.delete}
                              onClick={() => setDeleteTarget(e)}
                              className="p-1.5 rounded border border-red-500/40 text-red-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Low Stock Confirmation Modal */}
      {csConfirmLowStock && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-amber-500/50 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              {t.stockWarningTitle}
            </h3>
            <p className="text-xs text-slate-200">{t.stockWarningBody}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCsConfirmLowStock(null)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => commitCashSale(csConfirmLowStock)}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628]"
              >
                {t.yesSaveAnyway}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Advance Warning Modal */}
      {crConfirmAdvance && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-amber-500/50 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              {t.customerAdvanceTitle}
            </h3>
            <p className="text-xs text-slate-200">{t.customerAdvanceBody}</p>
            <p className="text-xs font-mono-num text-[#D4AF37]">
              {t.advanceAmount}: {formatPKR(crConfirmAdvance.advanceAmount)}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCrConfirmAdvance(null)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => commitCustomerReceiving(crConfirmAdvance.entry)}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628]"
              >
                {t.yesSaveAdvance}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Vendor Advance Warning Modal */}
      {vpConfirmAdvance && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-amber-500/50 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              {t.vendorAdvanceTitle}
            </h3>
            <p className="text-xs text-slate-200">{t.vendorAdvanceBody}</p>
            <p className="text-xs font-mono-num text-[#D4AF37]">
              {t.advanceAmount}: {formatPKR(vpConfirmAdvance.advanceAmount)}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVpConfirmAdvance(null)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => commitVendorPayment(vpConfirmAdvance.entry)}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628]"
              >
                {t.yesSaveAdvance}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner Delete Confirmation Modal */}
      {deleteTarget && isOwner && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-red-500/50 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-red-300">{t.delete}</h3>
            <p className="text-xs text-slate-200">{t.confirmDelete}</p>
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

      {/* Owner Edit Modal */}
      {editTarget && isOwner && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-xl border border-[#D4AF37]/60 bg-[#13233F] p-5 space-y-3"
          >
            <h3 className="text-base font-bold text-white">
              {t.editEntryTitle} — {entryTypeLabel(editTarget.type)}
            </h3>

            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.date}</label>
              <input
                type="date"
                value={toInputDateValue(editDate)}
                onChange={(e) => setEditDate(fromInputDateValue(e.target.value))}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white"
                required
              />
            </div>

            {editTarget.type === 'cash_sale' ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">{t.quantity}</label>
                    <input
                      type="number"
                      step="any"
                      value={editQty}
                      onChange={(e) => setEditQty(e.target.value)}
                      className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">{t.rate}</label>
                    <input
                      type="number"
                      step="any"
                      value={editRate}
                      onChange={(e) => setEditRate(e.target.value)}
                      className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">{t.discount}</label>
                    <input
                      type="number"
                      step="any"
                      value={editDiscount}
                      onChange={(e) => setEditDiscount(e.target.value)}
                      className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">{t.customer}</label>
                  <input
                    type="text"
                    value={editCustomerName}
                    onChange={(e) => setEditCustomerName(e.target.value)}
                    className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white"
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.amount}</label>
                <input
                  type="number"
                  step="any"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white"
                  required
                />
              </div>
            )}

            {editTarget.type === 'expense' && (
              <div>
                <label className="block text-xs text-slate-300 mb-1">{t.category}</label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white"
                >
                  {expenseCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {translateExpenseCategory(cat, language)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.method}</label>
              <select
                value={editMethod}
                onChange={(e) => {
                  setEditMethod(e.target.value as PaymentMethod);
                  setEditAccountId('');
                }}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {translatePaymentMethod(m, language)}
                  </option>
                ))}
              </select>
            </div>

            {editMethod !== 'Cash' && getAccountsForMethod(editMethod).length > 0 && (
              <div>
                <label className="block text-xs text-[#D4AF37] mb-1">
                  {translatePaymentMethod(editMethod, language)}{' '}
                  {language === 'ur' ? 'اکاؤنٹ' : 'Account'}
                </label>
                <select
                  value={editAccountId}
                  onChange={(e) => setEditAccountId(e.target.value)}
                  className="w-full rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3 py-2 text-sm text-white"
                >
                  <option value="">{translatePaymentMethod(editMethod, language)} (General)</option>
                  {getAccountsForMethod(editMethod).map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {formatPaymentAccountLabel(acc)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.note}</label>
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white"
              />
            </div>

            {editError && <p className="text-xs font-semibold text-red-300">{editError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628]"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
