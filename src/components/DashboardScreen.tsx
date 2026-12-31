import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Boxes,
  CalendarCheck,
  Camera,
  CheckSquare,
  Download,
  FileText,
  Globe,
  MessageSquare,
  Newspaper,
  Plus,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  Ship,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Square,
  Star,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type { ABMSDatabase, RozanaTabId, ScreenId, UserAccount } from '../types/abms';
import {
  canUserViewSaleReturn,
  computeDashboardMetrics,
  formatPKR,
} from '../utils/calculations';
import { isAuthorizedExcelUser } from '../utils/appVersion';
import { translateScreenLabel, useUI } from '../utils/i18n';

interface DashboardScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onNavigate: (screen: ScreenId) => void;
  onOpenRozanaTab?: (tab: RozanaTabId) => void;
  onOpenInvoiceByNumber: (invoiceNo: string) => void;
  onDownloadFullExcel: () => Promise<void>;
  onAddTask: (title: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}

const SCREEN_CARDS: {
  id: ScreenId;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'ledger_assistant', icon: Sparkles },
  { id: 'rozana_entry', icon: Wallet },
  { id: 'sale', icon: ShoppingCart },
  { id: 'purchase', icon: ShoppingBag },
  { id: 'carry_invoice', icon: FileText },
  { id: 'inventory', icon: Boxes },
  { id: 'invoice_panel', icon: Receipt },
  { id: 'birthstone_zaicha', icon: Star },
  { id: 'sale_return', icon: RotateCcw },
  { id: 'shipments', icon: Ship },
  { id: 'reports', icon: BarChart3 },
  { id: 'daily_closing', icon: CalendarCheck },
  { id: 'vendor', icon: Users },
  { id: 'customer', icon: UserCheck },
  { id: 'chat', icon: MessageSquare },
  { id: 'news_rates', icon: Newspaper },
  { id: 'settings', icon: Settings },
  { id: 'online', icon: Globe },
];

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  db,
  currentUser,
  onNavigate,
  onOpenRozanaTab,
  onOpenInvoiceByNumber,
  onDownloadFullExcel,
  onAddTask,
  onToggleTask,
  onDeleteTask,
}) => {
  const { language, t } = useUI();
  const [invoiceInput, setInvoiceInput] = useState('');
  const [qrStatus, setQrStatus] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [taskText, setTaskText] = useState('');
  const [excelBusy, setExcelBusy] = useState(false);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  const isOwner = currentUser.role === 'Owner';
  const canDownloadExcel = isAuthorizedExcelUser(currentUser.email);
  const metrics = computeDashboardMetrics(db);

  const visibleScreens = SCREEN_CARDS.filter((sc) => {
    if (sc.id === 'online' && !db.onlineState.active) return false;
    if (sc.id === 'settings' && !isOwner) return false;
    if (sc.id === 'news_rates') return true;
    if (sc.id === 'rozana_entry') return true;
    if (sc.id === 'carry_invoice') return true;
    if (sc.id === 'invoice_panel') return true;
    if (sc.id === 'ledger_assistant') return true;
    if (sc.id === 'birthstone_zaicha') return true;
    if (sc.id === 'sale_return') return canUserViewSaleReturn(currentUser);
    if (isOwner) return true;
    return currentUser.allowedScreens.includes(sc.id);
  });

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const handleSearchInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = invoiceInput.trim();
    if (!cleaned) {
      setQrStatus(t.typeInvoicePrompt);
      return;
    }
    const foundSale = db.sales.find(
      (s) => s.invoiceNo.toLowerCase() === cleaned.toLowerCase(),
    );
    const foundCarry = (db.carryInvoices || []).find(
      (ci) => ci.invoiceNo.toLowerCase() === cleaned.toLowerCase(),
    );
    const foundReturn = (db.saleReturns || []).find(
      (sr) => sr.returnNo.toLowerCase() === cleaned.toLowerCase(),
    );
    const foundNo = foundSale?.invoiceNo || foundCarry?.invoiceNo || foundReturn?.returnNo;
    if (!foundNo) {
      setQrStatus(`${t.invoiceNotFound} (${cleaned})`);
      return;
    }
    setQrStatus('');
    onOpenInvoiceByNumber(foundNo);
  };

  const handleCameraScan = async () => {
    if (cameraOpen) {
      if (scannerRef.current) {
        await scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
      setCameraOpen(false);
      return;
    }
    setQrStatus('');
    setCameraOpen(true);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const qr = new Html5Qrcode('abms-qr-camera-region');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          let invNo = decodedText.trim();
          try {
            const url = new URL(decodedText);
            const param =
              url.searchParams.get('carry') ||
              url.searchParams.get('ci') ||
              url.searchParams.get('sr') ||
              url.searchParams.get('return') ||
              url.searchParams.get('inv');
            if (param) invNo = param;
          } catch {
            // Raw invoice string
          }
          await qr.stop().catch(() => {});
          scannerRef.current = null;
          setCameraOpen(false);
          onOpenInvoiceByNumber(invNo);
        },
        () => {},
      );
    } catch {
      setCameraOpen(false);
      setQrStatus(t.cameraUnavailable);
    }
  };

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskText.trim()) return;
    onAddTask(taskText.trim());
    setTaskText('');
  };

  const handleExcelClick = async () => {
    setExcelBusy(true);
    try {
      await onDownloadFullExcel();
    } finally {
      setExcelBusy(false);
    }
  };

  const openRozana = (tab: RozanaTabId) => {
    if (onOpenRozanaTab) onOpenRozanaTab(tab);
    else onNavigate('rozana_entry');
  };

  return (
    <div className="space-y-6">
      {/* Dashboard Actions: Live Rates & News + Full Excel Download */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('news_rates')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#13233F] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/10 min-h-[42px] whitespace-nowrap shrink-0"
        >
          <Newspaper className="w-4 h-4 shrink-0" />
          {t.liveRatesNews}
        </button>

        {canDownloadExcel && (
          <button
            type="button"
            disabled={excelBusy}
            onClick={handleExcelClick}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs sm:text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60 transition-colors min-h-[42px] whitespace-nowrap shrink-0 shadow-md"
          >
            <Download className="w-4 h-4" />
            {excelBusy ? t.buildingWorkbook : t.downloadFullExcel}
          </button>
        )}
      </div>

      {/* Rozana Entry — Compact 2x2 Quick-Action Buttons */}
      <div className="rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5 leading-tight">
              <Wallet className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span className="truncate">{t.rozanaEntry}</span>
            </h3>
            <p className="text-[11px] text-slate-400 truncate">{t.rozanaEntryDesc}</p>
          </div>
          <button
            type="button"
            onClick={() => openRozana('aaj_ka_hisab')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/10 min-h-[34px] whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            {t.todaysAccount}
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
          {/* 1. Received Payment */}
          <button
            type="button"
            onClick={() => openRozana('customer_receiving')}
            className="flex items-center gap-2 sm:gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-2.5 py-2 sm:px-3 sm:py-2.5 text-start hover:border-emerald-400 transition-colors h-full min-h-[54px] overflow-hidden"
          >
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-xs sm:text-sm font-bold text-white leading-tight truncate">
                {t.customerReceiving}
              </span>
              <span className="block text-[10px] sm:text-[11px] text-emerald-200/80 leading-tight truncate whitespace-nowrap">
                {t.customerReceivingHint}
              </span>
            </div>
          </button>

          {/* 2. Vendor Payment */}
          <button
            type="button"
            onClick={() => openRozana('vendor_payment')}
            className="flex items-center gap-2 sm:gap-2.5 rounded-xl border border-amber-500/40 bg-amber-950/35 px-2.5 py-2 sm:px-3 sm:py-2.5 text-start hover:border-amber-400 transition-colors h-full min-h-[54px] overflow-hidden"
          >
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
              <ArrowUpRight className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-xs sm:text-sm font-bold text-white leading-tight truncate">
                {t.vendorPayment}
              </span>
              <span className="block text-[10px] sm:text-[11px] text-amber-200/80 leading-tight truncate whitespace-nowrap">
                {t.vendorPaymentHint}
              </span>
            </div>
          </button>

          {/* 3. Expense */}
          <button
            type="button"
            onClick={() => openRozana('expense')}
            className="flex items-center gap-2 sm:gap-2.5 rounded-xl border border-red-500/40 bg-red-950/35 px-2.5 py-2 sm:px-3 sm:py-2.5 text-start hover:border-red-400 transition-colors h-full min-h-[54px] overflow-hidden"
          >
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-red-500/20 text-red-300">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-xs sm:text-sm font-bold text-white leading-tight truncate">
                {t.expense}
              </span>
              <span className="block text-[10px] sm:text-[11px] text-red-200/80 leading-tight truncate whitespace-nowrap">
                {t.expenseHint}
              </span>
            </div>
          </button>

          {/* 4. Carry */}
          <button
            type="button"
            onClick={() => onNavigate('carry_invoice')}
            className="flex items-center gap-2 sm:gap-2.5 rounded-xl border border-[#D4AF37]/50 bg-[#0A1628] px-2.5 py-2 sm:px-3 sm:py-2.5 text-start hover:border-[#D4AF37] transition-colors h-full min-h-[54px] overflow-hidden"
          >
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-[#D4AF37]/20 text-[#D4AF37]">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-xs sm:text-sm font-bold text-white leading-tight truncate">
                {t.carryInvoice}
              </span>
              <span className="block text-[10px] sm:text-[11px] text-slate-300 leading-tight truncate whitespace-nowrap">
                {t.carryInvoiceStockNote}
              </span>
            </div>
          </button>
        </div>

        {/* Daily Summary Cards — pulled up compactly so visible without scrolling */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => openRozana('aaj_ka_hisab')}
            className="text-start rounded-xl border border-emerald-500/40 bg-[#0A1628] p-2.5 sm:p-3 hover:border-emerald-400 transition-colors overflow-hidden"
          >
            <span className="block text-[11px] font-bold text-emerald-300 truncate">{t.todaysReceiving}</span>
            <span className="mt-0.5 block font-mono-num text-sm sm:text-base font-bold text-emerald-100 truncate">
              {formatPKR(metrics.todayReceiving)}
            </span>
            <span className="block text-[10px] text-slate-400 truncate">{t.receivingsTodayDesc}</span>
          </button>

          <button
            type="button"
            onClick={() => openRozana('aaj_ka_hisab')}
            className="text-start rounded-xl border border-amber-500/40 bg-[#0A1628] p-2.5 sm:p-3 hover:border-amber-400 transition-colors overflow-hidden"
          >
            <span className="block text-[11px] font-bold text-amber-300 truncate">{t.todaysVendorPayment}</span>
            <span className="mt-0.5 block font-mono-num text-sm sm:text-base font-bold text-amber-100 truncate">
              {formatPKR(metrics.todayVendorPayment)}
            </span>
            <span className="block text-[10px] text-slate-400 truncate">{t.vendorPaymentsTodayDesc}</span>
          </button>

          <button
            type="button"
            onClick={() => openRozana('aaj_ka_hisab')}
            className="text-start rounded-xl border border-red-500/40 bg-[#0A1628] p-2.5 sm:p-3 hover:border-red-400 transition-colors overflow-hidden"
          >
            <span className="block text-[11px] font-bold text-red-300 truncate">{t.todaysExpense}</span>
            <span className="mt-0.5 block font-mono-num text-sm sm:text-base font-bold text-red-100 truncate">
              {formatPKR(metrics.todayExpense)}
            </span>
            <span className="block text-[10px] text-slate-400 truncate">{t.expensesTodayDesc}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('customer')}
            className="text-start rounded-xl border border-[#D4AF37]/40 bg-[#0A1628] p-2.5 sm:p-3 hover:border-[#D4AF37] transition-colors overflow-hidden"
          >
            <span className="block text-[11px] font-bold text-[#D4AF37] truncate">{t.totalPaymentDue}</span>
            <span className="mt-0.5 block font-mono-num text-sm sm:text-base font-bold text-white truncate">
              {formatPKR(metrics.totalPaymentDue)}
            </span>
            <span className="block text-[10px] text-slate-400 truncate">{t.netCustomerReceivable}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('sale')}
          className="text-start rounded-xl border border-red-500/50 bg-red-950/50 p-4 hover:border-red-400 transition-colors"
        >
          <span className="block text-xs font-bold tracking-wide text-red-300">
            {t.paymentDueCap}
          </span>
          <span className="mt-2 block font-mono-num text-xl sm:text-2xl font-bold text-red-100">
            {formatPKR(metrics.paymentDue)}
          </span>
          <span className="mt-1 block text-[11px] text-red-300">{t.receivablePendingBills}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('sale')}
          className="text-start rounded-xl border border-[#243B61] bg-[#13233F] p-4 hover:border-[#D4AF37] transition-colors"
        >
          <span className="block text-xs font-bold tracking-wide text-amber-300">
            {t.pendingSaleCap}
          </span>
          <span className="mt-2 block font-mono-num text-xl sm:text-2xl font-bold text-white">
            {metrics.pendingSaleCount}
          </span>
          <span className="mt-1 block text-[11px] text-slate-400">{t.invoicesUnpaid}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('sale')}
          className="text-start rounded-xl border border-[#243B61] bg-[#13233F] p-4 hover:border-[#D4AF37] transition-colors"
        >
          <span className="block text-xs font-bold tracking-wide text-sky-300">
            {t.notDispatchedCap}
          </span>
          <span className="mt-2 block font-mono-num text-xl sm:text-2xl font-bold text-white">
            {metrics.notDispatchedCount}
          </span>
          <span className="mt-1 block text-[11px] text-slate-400">{t.awaitingCourier}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="text-start rounded-xl border border-[#243B61] bg-[#13233F] p-4 hover:border-[#D4AF37] transition-colors"
        >
          <span className="block text-xs font-bold tracking-wide text-[#D4AF37]">
            {t.lowStockCap}
          </span>
          <span className="mt-2 block font-mono-num text-xl sm:text-2xl font-bold text-white">
            {metrics.lowStockCount}
          </span>
          <span className="mt-1 block text-[11px] text-slate-400">
            {t.limitUnits} &le; {db.settings.lowStockLimit}
          </span>
        </button>

        {db.onlineState.active &&
          (isOwner || currentUser.allowedScreens.includes('online')) && (
            <button
              type="button"
              onClick={() => onNavigate('online')}
              className="text-start rounded-xl border border-[#D4AF37]/40 bg-[#13233F] p-4 hover:border-[#D4AF37] transition-colors"
            >
              <span className="block text-xs font-bold tracking-wide text-[#D4AF37]">
                {t.onlineOrdersPending}
              </span>
              <span className="mt-2 block font-mono-num text-xl sm:text-2xl font-bold text-white">
                {metrics.onlinePendingCount}
              </span>
              <span className="mt-1 block text-[11px] text-slate-400">{t.activeOnlineQueue}</span>
            </button>
          )}
      </div>

      {/* QR Scanner & Important Tasks split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#D4AF37] shrink-0" />
              {t.qrScannerTitle}
            </h3>
            <button
              type="button"
              onClick={handleCameraScan}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[40px] whitespace-nowrap shrink-0"
            >
              <Camera className="w-4 h-4 text-[#D4AF37] shrink-0" />
              {cameraOpen ? t.stopCamera : t.scanQr}
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-400">{t.qrScannerDesc}</p>

          <form onSubmit={handleSearchInvoice} className="mt-3 flex gap-2">
            <label htmlFor="dash-qr-input" className="sr-only">
              {t.invoiceNoPlaceholder}
            </label>
            <input
              id="dash-qr-input"
              type="text"
              value={invoiceInput}
              onChange={(e) => setInvoiceInput(e.target.value)}
              placeholder={t.invoiceNoPlaceholder}
              className="flex-1 min-w-0 rounded-lg border border-[#243B61] bg-[#0A1628] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[44px] whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4 shrink-0" />
              {t.open}
            </button>
          </form>

          {cameraOpen && (
            <div
              id="abms-qr-camera-region"
              className="mt-3 overflow-hidden rounded-lg border border-[#243B61] bg-[#0A1628] min-h-[220px]"
            />
          )}

          {qrStatus && (
            <p className="mt-2.5 text-xs text-amber-300" role="alert">
              {qrStatus}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5">
          <h3 className="text-base font-bold text-white">{t.importantTasks}</h3>
          <p className="mt-1 text-xs text-slate-400">{t.importantTasksDesc}</p>

          <form onSubmit={handleAddTaskSubmit} className="mt-3 flex gap-2">
            <label htmlFor="dash-task-input" className="sr-only">
              {t.addTaskPlaceholder}
            </label>
            <input
              id="dash-task-input"
              type="text"
              value={taskText}
              onChange={(e) => setTaskText(e.target.value)}
              placeholder={t.addTaskPlaceholder}
              className="flex-1 min-w-0 rounded-lg border border-[#243B61] bg-[#0A1628] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[44px] whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              {t.add}
            </button>
          </form>

          <div className="mt-3 space-y-2 max-h-52 overflow-y-auto">
            {db.tasks.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">{t.noTasksYet}</p>
            ) : (
              db.tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="flex items-center gap-2.5 text-start flex-1 min-h-[36px]"
                  >
                    {task.done ? (
                      <CheckSquare className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span
                      className={`text-sm ${
                        task.done ? 'line-through text-slate-500' : 'text-slate-100'
                      }`}
                    >
                      {task.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`${t.delete} ${task.title}`}
                    onClick={() => onDeleteTask(task.id)}
                    className="p-2 text-slate-400 hover:text-red-400 min-h-[36px] min-w-[36px] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Quick Navigation */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4">
        <h3 className="text-sm font-bold text-white mb-2.5">{t.quickNavigation}</h3>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-2">
          {visibleScreens.map((sc) => {
            const Icon = sc.icon;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onNavigate(sc.id)}
                className="flex flex-col items-start justify-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5 text-start hover:border-[#D4AF37] transition-colors min-h-[54px]"
              >
                <Icon className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span className="text-[11px] sm:text-xs font-semibold leading-tight text-white">
                  {translateScreenLabel(sc.id, language)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

    </div>
  );
};
