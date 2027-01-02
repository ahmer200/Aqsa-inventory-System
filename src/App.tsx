import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { AppShell } from './components/AppShell';
import { AutoResolveModal } from './components/AutoResolveModal';
import { BirthstoneZaichaScreen } from './components/BirthstoneZaichaScreen';
import { CarryInvoiceScreen } from './components/CarryInvoiceScreen';
import { ChatScreen } from './components/ChatScreen';
import { DailyClosingScreen } from './components/DailyClosingScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { DarazOrdersScreen } from './components/DarazOrdersScreen';
import { InventoryScreen, type InventoryScreenTab } from './components/InventoryScreen';
import { InvoiceModal } from './components/InvoiceModal';
import { InvoicePanelScreen } from './components/InvoicePanelScreen';
import { LedgerAssistantScreen } from './components/LedgerAssistantScreen';
import { LoginScreen } from './components/LoginScreen';
import { NewUpdateGate } from './components/NewUpdateGate';
import { NewsRatesScreen } from './components/NewsRatesScreen';
import { OnlineOrdersScreen } from './components/OnlineOrdersScreen';
import { PartyLedgerScreen } from './components/PartyLedgerScreen';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PostLoginSplash } from './components/PostLoginSplash';
import { ProductionScreen } from './components/ProductionScreen';
import { PurchaseScreen } from './components/PurchaseScreen';
import { QRStickerModal } from './components/QRStickerModal';
import { ReportsScreen } from './components/ReportsScreen';
import { RozanaEntryScreen } from './components/RozanaEntryScreen';
import { SaleReturnModal } from './components/SaleReturnModal';
import { SaleReturnScreen } from './components/SaleReturnScreen';
import { SaleProfitScreen } from './components/SaleProfitScreen';
import { SaleScreen } from './components/SaleScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { ShipmentsScreen } from './components/ShipmentsScreen';
import { UserManualModal } from './components/UserManualModal';
import {
  auth,
  googleProvider,
  isFirebaseConfigured,
  setCachedGmailToken,
  testFirebaseConnection,
} from './config/firebaseConfig';
import { downloadFullSoftwareExcel } from './services/excelExportService';
import {
  clearWorkspaceDataInFirestore,
  deleteDarazOrderFromFirestore,
  deleteInventoryItemFromFirestore,
  deletePaymentAccountFromFirestore,
  deletePurchaseFromFirestore,
  deleteRozanaEntryFromFirestore,
  executeQueuedSyncOperation,
  findLocalOwnerUserMatch,
  loadDatabaseForAccount,
  getActiveWorkspaceId,
  loadLocalDatabase,
  pushWorkspaceSnapshotToFirestore,
  saveLocalDatabase,
  setActiveWorkspaceContext,
  subscribeToWorkspaceRealtime,
  syncCashOpeningToFirestore,
  syncConsignmentServiceToFirestore,
  syncCostAuditToFirestore,
  syncCancelledSaleReturnToFirestore,
  syncDamageEntryToFirestore,
  syncDarazOrderToFirestore,
  syncDatabaseFromFirestore,
  syncExcelImportBatchToFirestore,
  syncGoodsReturnToFirestore,
  syncInventoryItemToFirestore,
  syncItemAttributeToFirestore,
  syncItemsInChunks,
  syncKarigarPaymentToFirestore,
  syncKarigarToFirestore,
  syncPartyToFirestore,
  syncPaymentAccountToFirestore,
  syncProductionOrderToFirestore,
  syncPurchaseToFirestore,
  syncRozanaEntryToFirestore,
  syncSaleInvoiceToFirestore,
  syncStockAdjustmentToFirestore,
} from './services/storageService';
import {
  computeDatabaseSyncDiff,
  dequeueConfirmedOperations,
  enqueueSyncOperations,
  loadOfflineSyncQueue,
  mergeRemoteCollectionById,
  saveOfflineSyncQueue,
  type LiveSyncStatus,
  type QueuedSyncOperation,
  type SyncConflictInfo,
} from './utils/realtimeSync';
import type {
  ABMSDatabase,
  CarryInvoice,
  CashOpeningBalance,
  CashSaleEntry,
  ConsignmentService,
  CostAuditRecord,
  CustomerReceivingEntry,
  FontSizeOption,
  InventoryItem,
  LanguageOption,
  LedgerEntry,
  OnlineOrder,
  OnlineOrderStatus,
  OnlinePlatformId,
  PartyRecord,
  PaymentAccount,
  PlatformCredentialConfig,
  RozanaTabId,
  SaleInvoice,
  SaleReturnInvoice,
  ScreenId,
  ThemeMode,
  ThemeModePreference,
  UserAccount,
  VendorPaymentEntry,
} from './types/abms';
import {
  APP_VERSION,
  fetchRemoteAppVersion,
  getUnauthorizedExcelMessage,
  isAppUpdateRequired,
  isAuthorizedExcelUser,
  UPDATE_JUST_INSTALLED_KEY,
  UPDATE_RELOAD_GUARD_KEY,
} from './utils/appVersion';
import {
  applyExcelImport,
  undoExcelImportBatch,
  type ApplyExcelImportResult,
  type ExcelImportParseResult,
} from './utils/excelImport';
import type { ExcelImportMode } from './types/abms';
import { hashPassword, verifyPassword } from './utils/authCrypto';
import {
  applyCreateSaleReturn,
  applyDeletePurchase,
  applyDispatchInvoice,
  applyEditPurchaseUpdate,
  applyStaffPermissionUpdate,
  applyUpdateInvoiceDeliveryDate,
  canUserDispatch,
  canUserViewSaleReturn,
  deductInventoryForCarryInvoice,
  generateNextInvoiceNo,
  getSaleGrandTotal,
  linkLegacyPurchaseToVendor,
  moveSubCategoryItems,
  partitionLegacyPurchases,
  repairMisplacedCourierInPaid,
  restoreInventoryForCarryInvoice,
} from './utils/calculations';
import { formatDateDDMMYYYY, formatPKTDateTime } from './utils/dateUtils';
import {
  applyThemeToDocument,
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  getThemeDefinition,
  getThemeModeForId,
  getUserThemeModePrefKey,
  getWorkspaceThemeStorageKey,
  isValidThemeId,
  resolveSystemThemeMode,
  type ThemeId,
} from './utils/themes';
import {
  createDarazOrder,
  deleteDarazOrder,
  recordDarazOrderPayment,
  transitionDarazOrderStatus,
} from './utils/darazOrders';
import { getTranslations, UIPreferencesProvider } from './utils/i18n';
import {
  extractSkuNumber,
  NA_GEMS_CLEANUP_SYNC_KEY,
  NA_GEMS_SKU_PREFIX,
  runNaGemsInventoryCleanup,
} from './utils/naGemsInventoryCleanup';
import {
  NA_GEMS_31_PARTIES,
  NA_GEMS_PARTIES_SYNC_KEY,
  upsertNaGemsParties,
} from './utils/naGemsParties';
import {
  formatRmbAmount,
  getBatchAamInventoryId,
  getBatchAamPurchaseId,
  NA_GEMS_BATCH_AAM,
  NA_GEMS_BATCH_AAM_SYNC_KEY,
  upsertNaGemsPurchaseBatchAam,
} from './utils/naGemsPurchaseBatchAam';
import {
  NA_GEMS_BATCH_IM,
  NA_GEMS_BATCH_IM_SYNC_KEY,
  upsertNaGemsPurchaseBatchIm,
} from './utils/naGemsPurchaseBatchIm';
import {
  NA_GEMS_DELETE_NA221_SYNC_KEY,
  removeDuplicateNa221,
} from './utils/purchaseDedupe';
import {
  applyNaGemsTargetVendorRmbRate,
  linkNaGemsBatchToVendor,
  NA_GEMS_ANGOOTHI_TO_RING_SYNC_KEY,
  NA_GEMS_BATCH_VENDOR_LINK_SYNC_KEY,
  NA_GEMS_RMB_RATE_SYNC_KEY,
  NA_GEMS_TARGET_RMB_RATE,
  runNaGemsAngoothiToRing,
  runNaGemsBatchVendorAutoLink,
  type BatchVendorResolution,
} from './utils/naGemsTargetedUpdates';
import {
  applyAddProductionLoss,
  applyCreateProductionOrder,
  applyDeleteProductionLoss,
  applyDeleteProductionOrder,
  applyDeleteProductionReceive,
  applyEditProductionOrder,
  applyKarigarPayment,
  applyReceiveProduction,
  applyUpdateProductionMakingRate,
} from './utils/production';
import {
  createEmptyWorkspaceDatabase,
  getExpenseCategories,
  isOwnerEmail,
  OWNER_EMAIL,
} from './utils/seedData';
import {
  applyCancelCustomerSaleReturn,
  applyCancelDamageEntry,
  applyCancelGoodsReturn,
  applyCancelStockAdjustment,
  applyCreateDamageEntry,
  applyCreateGoodsReturn,
  applyCreateStockAdjustment,
  getActiveSaleReturns,
} from './utils/stockMovements';
import {
  canAccessOwnerSubscriptionPanel,
  evaluateSubscriptionAccess,
  isSubscriptionExemptOwner,
  shouldTriggerAdForAuditAction,
  type CompanySubscriptionRecord,
  type PendingPlanRequest,
  type SubscriptionPricing,
} from './utils/subscription';
import {
  ensureCompanySubscription,
  fetchAuthoritativeNowMs,
  fetchSubscriptionPricing,
  readCachedPricing,
  submitSubscriptionPlanRequest,
} from './services/subscriptionService';
import { SubscriptionScreen } from './components/SubscriptionScreen';
import { YearlyOfferAdModal } from './components/YearlyOfferAdModal';
import { OwnerSubscriptionPanel } from './components/OwnerSubscriptionPanel';

const SESSION_KEY = 'abms_active_user_email_v1';
const PREF_FONT_KEY = 'abms_font_size_v1';
const PREF_LANG_KEY = 'abms_language_v1';
const PREF_THEME_KEY = 'abms_theme_v1';
const IDLE_WARNING_MS = 9 * 60 * 1000;
const IDLE_LOGOUT_MS = 10 * 60 * 1000;

interface NavEntry {
  screen: ScreenId;
  rozanaTab?: RozanaTabId;
  rozanaView?: 'list' | 'add';
}

class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string; showAutoResolve: boolean; retryKey: number }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', showAutoResolve: false, retryKey: 0 };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unknown error' };
  }

  componentDidCatch() {
    // Auto-retry once automatically before showing the friendly error screen
    try {
      const retried = sessionStorage.getItem('abms_error_auto_retried');
      if (!retried) {
        sessionStorage.setItem('abms_error_auto_retried', '1');
        window.setTimeout(() => {
          this.setState((prev) => ({
            hasError: false,
            message: '',
            showAutoResolve: false,
            retryKey: prev.retryKey + 1,
          }));
        }, 120);
      }
    } catch {
      // Ignore storage errors
    }
  }

  render() {
    if (this.state.hasError) {
      const savedLang = (() => {
        try {
          return localStorage.getItem(PREF_LANG_KEY) === 'ur' ? 'ur' : 'en';
        } catch {
          return 'en';
        }
      })() as LanguageOption;
      const isUr = savedLang === 'ur';
      const errCode = `UI_ERR_${this.state.message.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12).toUpperCase() || 'UNKNOWN'}`;

      return (
        <div
          dir={isUr ? 'rtl' : 'ltr'}
          className="min-h-screen bg-[#0A1628] text-slate-100 flex items-center justify-center p-6"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/60 bg-[#13233F] p-6 space-y-4 text-center shadow-2xl">
            <h2 className="text-xl font-bold text-[#D4AF37]">
              {isUr ? 'کچھ مسئلہ آ گیا' : 'Something went wrong'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {isUr
                ? 'پریشان نہ ہوں، آپ کا کاروباری ڈیٹا مکمل محفوظ ہے۔ نیچے دیے گئے بٹن سے مسئلہ خود ٹھیک کریں یا دوبارہ کوشش کریں۔'
                : 'Do not worry — your business data is completely safe. Tap Auto Resolve to fix common issues or try again.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ showAutoResolve: true })}
                className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px]"
              >
                {isUr ? 'مسئلہ خود ٹھیک کریں' : 'Auto Resolve'}
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    sessionStorage.removeItem('abms_error_auto_retried');
                  } catch {
                    // Ignore
                  }
                  window.location.reload();
                }}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-5 py-2.5 text-sm font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[44px]"
              >
                {isUr ? 'دوبارہ کوشش کریں' : 'Try Again'}
              </button>
            </div>
            <p dir="ltr" className="pt-2 font-mono-num text-[10px] text-slate-400 break-words">
              Code: {errCode}
            </p>
          </div>

          <AutoResolveModal
            isOpen={this.state.showAutoResolve}
            onClose={() => this.setState({ showAutoResolve: false })}
            language={savedLang}
            triggeredFromCrash
          />
        </div>
      );
    }
    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

function ABMSAppContent() {
  const [db, setDb] = useState<ABMSDatabase>(() => loadLocalDatabase());
  const [activeUserEmail, setActiveUserEmail] = useState<string | null>(() =>
    localStorage.getItem(SESSION_KEY),
  );
  const [activeScreen, setActiveScreen] = useState<ScreenId>('dashboard');
  const [rozanaTab, setRozanaTab] = useState<RozanaTabId>('customer_receiving');
  const [rozanaViewMode, setRozanaViewMode] = useState<'list' | 'add'>('list');
  const [navStack, setNavStack] = useState<NavEntry[]>([{ screen: 'dashboard' }]);
  const navStackRef = useRef<NavEntry[]>([{ screen: 'dashboard' }]);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [dashboardBackToast, setDashboardBackToast] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const popupClosersRef = useRef<{ id: string; close: () => void }[]>([]);
  const dirtyFormsRef = useRef<Map<string, boolean>>(new Map());
  const ignorePopRef = useRef(false);

  // 10-minute idle auto-logout state (9-minute warning)
  const [showIdleWarning, setShowIdleWarning] = useState(false);
  const [idleSecondsLeft, setIdleSecondsLeft] = useState(60);
  const [idleLogoutNotice, setIdleLogoutNotice] = useState(false);
  const lastActivityRef = useRef<number>(Date.now());
  const showIdleWarningRef = useRef(false);
  showIdleWarningRef.current = showIdleWarning;
  const [fontSize, setFontSize] = useState<FontSizeOption>(
    () => (localStorage.getItem(PREF_FONT_KEY) as FontSizeOption) || 'medium',
  );
  const [language, setLanguage] = useState<LanguageOption>(() => {
    const saved = localStorage.getItem(PREF_LANG_KEY);
    return saved === 'ur' ? 'ur' : 'en';
  });
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    const wsId = getActiveWorkspaceId();
    if (wsId) {
      const wsSaved = localStorage.getItem(getWorkspaceThemeStorageKey(wsId));
      if (isValidThemeId(wsSaved)) return wsSaved;
    }
    const modeSaved = localStorage.getItem(PREF_THEME_KEY);
    return modeSaved === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const wsId = getActiveWorkspaceId();
    if (wsId) {
      const wsSaved = localStorage.getItem(getWorkspaceThemeStorageKey(wsId));
      if (isValidThemeId(wsSaved)) return getThemeModeForId(wsSaved);
    }
    const saved = localStorage.getItem(PREF_THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });
  const [themeModePref, setThemeModePref] = useState<ThemeModePreference>(() => {
    const saved = localStorage.getItem(PREF_THEME_KEY);
    return saved === 'light' ? 'light' : saved === 'dark' ? 'dark' : 'dark';
  });
  const [settingsInitialTab, setSettingsInitialTab] = useState<
    'roles' | 'accounts' | 'company' | 'appearance' | 'master' | 'online' | 'backup' | 'audit' | undefined
  >(undefined);
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);
  const [pendingCarryInvoiceNo, setPendingCarryInvoiceNo] = useState<string | null>(null);
  const [openReturnInvoice, setOpenReturnInvoice] = useState<SaleReturnInvoice | null>(null);
  const [saleReturnPrefillInv, setSaleReturnPrefillInv] = useState<string>('');
  const [inventoryTab, setInventoryTab] = useState<InventoryScreenTab>('inventory');
  const [stickerItem, setStickerItem] = useState<InventoryItem | null>(null);
  const [showAutoResolve, setShowAutoResolve] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [qrBanner, setQrBanner] = useState<string>('');
  const [excelErrorBanner, setExcelErrorBanner] = useState<string>('');
  const [naGemsVendorReview, setNaGemsVendorReview] = useState<BatchVendorResolution[]>([]);
  const [linkingBatchVendor, setLinkingBatchVendor] = useState<string>('');
  const naGemsVendorDismissedRef = useRef<Set<string>>(new Set());
  const naGemsAutoHealBusyRef = useRef<boolean>(false);
  const [updateAvailableVersion, setUpdateAvailableVersion] = useState<string | null>(null);
  const [serverNowMs, setServerNowMs] = useState<number>(() => Date.now());
  const [subscriptionPricing, setSubscriptionPricing] = useState<SubscriptionPricing>(() =>
    readCachedPricing(),
  );
  const [subscriptionRecord, setSubscriptionRecord] = useState<CompanySubscriptionRecord | null>(
    null,
  );
  const [showYearlyAdModal, setShowYearlyAdModal] = useState(false);
  const shownLoginAdForEmailRef = useRef<string | null>(null);
  const showYearlyAdAllowedRef = useRef(false);
  const [updateInProgress, setUpdateInProgress] = useState(false);
  const updateRequiredRef = useRef<boolean>(false);
  const [updatedVersionNotice, setUpdatedVersionNotice] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(UPDATE_JUST_INSTALLED_KEY);
      if (saved && saved === APP_VERSION) {
        localStorage.removeItem(UPDATE_JUST_INSTALLED_KEY);
        return saved;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [handledUrlQr, setHandledUrlQr] = useState(false);
  const [showPostLoginSplash, setShowPostLoginSplash] = useState(false);
  const handleSplashComplete = useCallback(() => {
    setShowPostLoginSplash(false);
  }, []);

  navStackRef.current = navStack;

  const openInvoice = useMemo(
    () => (openInvoiceId ? db.sales.find((s) => s.id === openInvoiceId) || null : null),
    [db.sales, openInvoiceId],
  );

  const currentUser = useMemo(() => {
    if (!activeUserEmail) return null;
    return (
      db.users.find(
        (u) => u.active && u.email.toLowerCase() === activeUserEmail.toLowerCase(),
      ) || null
    );
  }, [db.users, activeUserEmail]);

  const ownerUser = useMemo(
    () => db.users.find((u) => u.email.toLowerCase() === OWNER_EMAIL.toLowerCase()),
    [db.users],
  );

  const isNaGemsOwnerWorkspace = useMemo(() => {
    const email = currentUser?.email?.trim().toLowerCase() || '';
    if (!email) return false;
    return isOwnerEmail(email) || Boolean(findLocalOwnerUserMatch(email));
  }, [currentUser?.email]);

  const subscriptionEval = useMemo(
    () =>
      evaluateSubscriptionAccess(
        subscriptionRecord,
        serverNowMs,
        currentUser?.email,
        subscriptionPricing,
      ),
    [subscriptionRecord, serverNowMs, currentUser?.email, subscriptionPricing],
  );
  showYearlyAdAllowedRef.current = subscriptionEval.showYearlyAd;

  const refreshSubscriptionState = async (showAdOnLogin = false) => {
    const email = currentUser?.email?.trim().toLowerCase() || '';
    if (!email) return;
    const [nowMs, livePricing] = await Promise.all([
      fetchAuthoritativeNowMs(),
      fetchSubscriptionPricing(),
    ]);
    setServerNowMs(nowMs);
    setSubscriptionPricing(livePricing);

    if (isSubscriptionExemptOwner(email)) {
      setSubscriptionRecord(null);
      setShowYearlyAdModal(false);
      return;
    }

    const wsId = getActiveWorkspaceId();
    const rec = await ensureCompanySubscription({
      workspaceId: wsId,
      companyName: db.settings.companyName || currentUser?.name || 'Shop',
      ownerName: db.settings.ownerName || currentUser?.name || 'Owner',
      ownerEmail: email,
      ownerPhone: db.settings.phone || '',
      isWorkspaceOwnerRole: currentUser?.role === 'Owner',
      nowMs,
    });
    setSubscriptionRecord(rec);
    const ev = evaluateSubscriptionAccess(rec, nowMs, email, livePricing);
    if (!ev.showYearlyAd) {
      setShowYearlyAdModal(false);
    } else if (showAdOnLogin && shownLoginAdForEmailRef.current !== email) {
      shownLoginAdForEmailRef.current = email;
      window.setTimeout(() => setShowYearlyAdModal(true), 250);
    }
  };

  useEffect(() => {
    if (!currentUser?.email) {
      shownLoginAdForEmailRef.current = null;
      setShowYearlyAdModal(false);
      setSubscriptionRecord(null);
      return;
    }
    void refreshSubscriptionState(true);
    const interval = window.setInterval(() => {
      void refreshSubscriptionState(false);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.email]);

  const handleRequestSubscriptionPlan = async (
    plan: Exclude<PendingPlanRequest, 'none'>,
  ): Promise<{ ok: boolean; error?: string }> => {
    const wsId = getActiveWorkspaceId();
    const nowMs = await fetchAuthoritativeNowMs();
    setServerNowMs(nowMs);
    const res = await submitSubscriptionPlanRequest({ workspaceId: wsId, plan, nowMs });
    if (res.record) setSubscriptionRecord(res.record);
    return { ok: res.ok, error: res.error };
  };

  // Live auto-publish, auto-sync, persistent offline queue & conflict tracking
  const syncQueueRef = useRef<QueuedSyncOperation[]>(loadOfflineSyncQueue());
  const isFlushingSyncRef = useRef(false);
  const dbRef = useRef<ABMSDatabase>(db);
  const remoteNoticeTimerRef = useRef<number | null>(null);
  const [remoteUpdateNotice, setRemoteUpdateNotice] = useState<SyncConflictInfo | null>(null);
  const [liveSyncStatus, setLiveSyncStatus] = useState<LiveSyncStatus>(() => ({
    kind:
      typeof navigator !== 'undefined' && !navigator.onLine
        ? 'offline_pending'
        : syncQueueRef.current.length > 0
        ? 'syncing'
        : 'saved',
    pendingCount: syncQueueRef.current.length,
  }));

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const showRemoteConflictNotice = useCallback((info: SyncConflictInfo) => {
    setRemoteUpdateNotice(info);
    setLiveSyncStatus((prev) => ({ ...prev, lastRemoteChange: info }));
    if (remoteNoticeTimerRef.current) {
      window.clearTimeout(remoteNoticeTimerRef.current);
    }
    remoteNoticeTimerRef.current = window.setTimeout(() => {
      setRemoteUpdateNotice(null);
    }, 5000);
  }, []);

  const flushOfflineSyncQueue = useCallback(async () => {
    if (isFlushingSyncRef.current) return;
    if (syncQueueRef.current.length === 0) {
      setLiveSyncStatus((prev) => ({
        ...prev,
        kind: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline_pending' : 'saved',
        pendingCount: 0,
      }));
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLiveSyncStatus((prev) => ({
        ...prev,
        kind: 'offline_pending',
        pendingCount: syncQueueRef.current.length,
      }));
      return;
    }
    if (!isFirebaseConfigured || !auth?.currentUser || !auth.currentUser.emailVerified) {
      setLiveSyncStatus((prev) => ({
        ...prev,
        kind: 'saved',
        pendingCount: 0,
        lastSavedAt: formatPKTDateTime(),
      }));
      return;
    }

    isFlushingSyncRef.current = true;
    setLiveSyncStatus((prev) => ({
      ...prev,
      kind: 'syncing',
      pendingCount: syncQueueRef.current.length,
    }));

    const batch = [...syncQueueRef.current];
    const confirmed: QueuedSyncOperation[] = [];
    let encounteredOfflineOrError = false;

    for (const op of batch) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        encounteredOfflineOrError = true;
        break;
      }
      try {
        await executeQueuedSyncOperation(op, dbRef.current);
        confirmed.push(op);
      } catch {
        encounteredOfflineOrError = true;
      }
    }

    if (confirmed.length > 0) {
      syncQueueRef.current = dequeueConfirmedOperations(syncQueueRef.current, confirmed);
      saveOfflineSyncQueue(syncQueueRef.current);
    }

    isFlushingSyncRef.current = false;
    const remaining = syncQueueRef.current.length;
    const isNowOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    setLiveSyncStatus((prev) => ({
      ...prev,
      kind: isNowOffline || encounteredOfflineOrError || remaining > 0 ? 'offline_pending' : 'saved',
      pendingCount: remaining,
      lastSavedAt: remaining === 0 ? formatPKTDateTime() : prev.lastSavedAt,
      lastSavedBy:
        remaining === 0
          ? currentUser?.name || dbRef.current.settings.ownerName || 'User'
          : prev.lastSavedBy,
    }));
  }, [currentUser?.name]);

  // Listen to browser online/offline transitions to auto-flush queued edits the instant internet returns
  useEffect(() => {
    const handleOnline = () => {
      void flushOfflineSyncQueue();
    };
    const handleOffline = () => {
      setLiveSyncStatus((prev) => ({
        ...prev,
        kind: 'offline_pending',
        pendingCount: syncQueueRef.current.length,
      }));
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (navigator.onLine && syncQueueRef.current.length > 0) {
      void flushOfflineSyncQueue();
    }
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (remoteNoticeTimerRef.current) {
        window.clearTimeout(remoteNoticeTimerRef.current);
      }
    };
  }, [flushOfflineSyncQueue]);

  // Attach real-time Firestore onSnapshot listeners so changes from ANY phone, staff, or PC appear live without refresh
  useEffect(() => {
    if (!isFirebaseConfigured || !auth?.currentUser || !currentUser?.email) return;
    const wsId = getActiveWorkspaceId();
    if (!wsId) return;
    const myName = currentUser.name || dbRef.current.settings.ownerName || '';

    const unsubscribe = subscribeToWorkspaceRealtime(wsId, {
      onWorkspaceDoc: (wsData, fromCache) => {
        if (fromCache && !navigator.onLine) return;
        const remoteModBy = typeof wsData.lastModifiedBy === 'string' ? wsData.lastModifiedBy.trim() : '';
        const remoteModAt = typeof wsData.lastModifiedAt === 'string' ? wsData.lastModifiedAt : '';
        const remoteModMs = typeof wsData.lastModifiedAtMs === 'number' ? wsData.lastModifiedAtMs : 0;
        const hasPendingWs = syncQueueRef.current.some((q) => q.collection === 'workspace');
        if (hasPendingWs) return;

        setDb((prev) => {
          const nextSettings = {
            ...prev.settings,
            ...(typeof wsData.companyName === 'string' && wsData.companyName ? { companyName: wsData.companyName } : {}),
            ...(typeof wsData.subtitle === 'string' ? { subtitle: wsData.subtitle } : {}),
            ...(typeof wsData.ownerName === 'string' && wsData.ownerName ? { ownerName: wsData.ownerName } : {}),
            ...(typeof wsData.address === 'string' ? { address: wsData.address } : {}),
            ...(typeof wsData.phone === 'string' ? { phone: wsData.phone } : {}),
            ...(typeof wsData.email === 'string' ? { email: wsData.email } : {}),
            ...(typeof wsData.city === 'string' ? { city: wsData.city } : {}),
            ...(typeof wsData.ntnGst === 'string' ? { ntnGst: wsData.ntnGst } : {}),
            ...(typeof wsData.logoUrl === 'string' ? { logoUrl: wsData.logoUrl } : {}),
            ...(isValidThemeId(wsData.themeId) ? { themeId: wsData.themeId } : {}),
            ...(typeof wsData.showLogoOnInvoice === 'boolean'
              ? { showLogoOnInvoice: wsData.showLogoOnInvoice }
              : {}),
            ...(typeof wsData.rmbRate === 'number' ? { rmbRate: wsData.rmbRate } : {}),
            ...(typeof wsData.lowStockLimit === 'number' ? { lowStockLimit: wsData.lowStockLimit } : {}),
            ...(typeof wsData.defaultCourierCharges === 'number'
              ? { defaultCourierCharges: wsData.defaultCourierCharges }
              : {}),
          };
          const nextMasterData =
            wsData.masterData && typeof wsData.masterData === 'object'
              ? { ...prev.masterData, ...(wsData.masterData as Partial<ABMSDatabase['masterData']>) }
              : prev.masterData;
          const nextOnlineActive =
            typeof wsData.onlineActive === 'boolean' ? wsData.onlineActive : prev.onlineState.active;
          const settingsChanged = JSON.stringify(prev.settings) !== JSON.stringify(nextSettings);
          const masterChanged = JSON.stringify(prev.masterData) !== JSON.stringify(nextMasterData);
          const onlineChanged = prev.onlineState.active !== nextOnlineActive;
          if (!settingsChanged && !masterChanged && !onlineChanged) return prev;
          const merged: ABMSDatabase = {
            ...prev,
            settings: nextSettings,
            masterData: nextMasterData,
            onlineState: { ...prev.onlineState, active: nextOnlineActive },
          };
          saveLocalDatabase(merged);
          if (remoteModBy && remoteModBy.toLowerCase() !== myName.toLowerCase()) {
            showRemoteConflictNotice({
              collection: 'workspace',
              docId: wsId,
              lastModifiedBy: remoteModBy,
              lastModifiedAt: remoteModAt || formatPKTDateTime(new Date(remoteModMs || Date.now())),
              lastModifiedAtMs: remoteModMs || Date.now(),
              label: 'سیٹنگ',
            });
          }
          return merged;
        });
      },
      onCollectionSnapshot: (col, remoteItems, fromCache) => {
        setDb((prev) => {
          const queue = syncQueueRef.current;
          const mergeOpts = {
            collection: col,
            pendingQueue: queue,
            fromCache,
            preserveLocalWhenRemoteEmpty: fromCache,
            currentUserName: myName,
            onConflict: showRemoteConflictNotice,
          };
          let merged: ABMSDatabase = prev;
          if (col === 'inventory') {
            const nextArr = mergeRemoteCollectionById(
              prev.inventory,
              remoteItems as unknown as ABMSDatabase['inventory'],
              mergeOpts,
            );
            if (JSON.stringify(nextArr) === JSON.stringify(prev.inventory)) return prev;
            merged = { ...prev, inventory: nextArr };
          } else if (col === 'sales') {
            const nextArr = mergeRemoteCollectionById(
              prev.sales,
              remoteItems as unknown as ABMSDatabase['sales'],
              mergeOpts,
            );
            if (JSON.stringify(nextArr) === JSON.stringify(prev.sales)) return prev;
            merged = { ...prev, sales: nextArr };
          } else if (col === 'saleReturns') {
            const nextArr = mergeRemoteCollectionById(
              prev.saleReturns,
              remoteItems as unknown as ABMSDatabase['saleReturns'],
              { ...mergeOpts, preserveLocalWhenRemoteEmpty: true },
            );
            if (JSON.stringify(nextArr) === JSON.stringify(prev.saleReturns)) return prev;
            merged = { ...prev, saleReturns: nextArr };
          } else if (col === 'purchases') {
            const nextArr = mergeRemoteCollectionById(
              prev.purchases,
              remoteItems as unknown as ABMSDatabase['purchases'],
              mergeOpts,
            );
            if (JSON.stringify(nextArr) === JSON.stringify(prev.purchases)) return prev;
            merged = { ...prev, purchases: nextArr };
          } else if (col === 'shipments') {
            const nextArr = mergeRemoteCollectionById(
              prev.shipments,
              remoteItems as unknown as ABMSDatabase['shipments'],
              mergeOpts,
            );
            if (JSON.stringify(nextArr) === JSON.stringify(prev.shipments)) return prev;
            merged = { ...prev, shipments: nextArr };
          } else if (col === 'parties') {
            const nextArr = mergeRemoteCollectionById(
              prev.parties,
              remoteItems as unknown as ABMSDatabase['parties'],
              mergeOpts,
            );
            if (JSON.stringify(nextArr) === JSON.stringify(prev.parties)) return prev;
            merged = { ...prev, parties: nextArr };
          } else if (col === 'tasks') {
            const nextArr = mergeRemoteCollectionById(
              prev.tasks,
              remoteItems as unknown as ABMSDatabase['tasks'],
              mergeOpts,
            );
            if (JSON.stringify(nextArr) === JSON.stringify(prev.tasks)) return prev;
            merged = { ...prev, tasks: nextArr };
          } else if (col === 'chatMessages') {
            const nextArr = mergeRemoteCollectionById(
              prev.chatMessages,
              remoteItems as unknown as ABMSDatabase['chatMessages'],
              mergeOpts,
            );
            if (JSON.stringify(nextArr) === JSON.stringify(prev.chatMessages)) return prev;
            merged = { ...prev, chatMessages: nextArr };
          } else if (col === 'onlineOrders') {
            const nextArr = mergeRemoteCollectionById(
              prev.onlineState.orders,
              remoteItems as unknown as ABMSDatabase['onlineState']['orders'],
              mergeOpts,
            );
            if (JSON.stringify(nextArr) === JSON.stringify(prev.onlineState.orders)) return prev;
            merged = { ...prev, onlineState: { ...prev.onlineState, orders: nextArr } };
          } else {
            return prev;
          }
          saveLocalDatabase(merged);
          return merged;
        });
      },
      onLedgerSnapshot: (entries, fromCache) => {
        setDb((prev) => {
          const queue = syncQueueRef.current;
          const byKind = (kind: string) => entries.filter((e) => e.kind === kind);
          const mergeKind = <T extends { id: string }>(
            col: Parameters<typeof mergeRemoteCollectionById>[2]['collection'],
            localArr: T[] | undefined,
            kind: string,
          ) =>
            mergeRemoteCollectionById<T>(
              localArr || [],
              byKind(kind) as unknown as T[],
              {
                collection: col,
                pendingQueue: queue,
                fromCache,
                preserveLocalWhenRemoteEmpty: true,
                currentUserName: myName,
                onConflict: showRemoteConflictNotice,
              },
            );

          const nextExpenses = mergeKind('expenses', prev.expenses, 'expense');
          const nextCarries = mergeKind('carries', prev.carries, 'carry');
          const nextVendorPayments = mergeKind('vendorPayments', prev.vendorPayments, 'vendor_payment');
          const nextCustomerReceivings = mergeKind(
            'customerReceivings',
            prev.customerReceivings,
            'customer_receiving',
          );
          const nextCashSales = mergeKind('cashSales', prev.cashSales, 'cash_sale');
          const nextCarryInvoices = mergeKind('carryInvoices', prev.carryInvoices, 'carry_invoice');
          const nextPaymentAccounts = mergeKind('paymentAccounts', prev.paymentAccounts, 'payment_account');
          const nextGoodsReturns = mergeKind('goodsReturns', prev.goodsReturns, 'goods_return');
          const nextDamageEntries = mergeKind('damageEntries', prev.damageEntries, 'damage_entry');
          const nextStockAdjustments = mergeKind(
            'stockAdjustments',
            prev.stockAdjustments,
            'stock_adjustment',
          );
          const nextKarigars = mergeKind('karigars', prev.karigars, 'karigar');
          const nextProductionOrders = mergeKind(
            'productionOrders',
            prev.productionOrders,
            'production_order',
          );
          const nextKarigarPayments = mergeKind(
            'karigarPayments',
            prev.karigarPayments,
            'karigar_payment',
          );
          const nextDarazOrders = mergeKind(
            'darazOrders',
            prev.darazOrders,
            'daraz_order',
          );
          const openingRemote = entries.find(
            (e) => e.kind === 'opening_balance' && e.id === 'cash_opening_balance',
          );
          const hasPendingOpening = queue.some((q) => q.collection === 'cashOpening');
          const nextOpening =
            openingRemote && !hasPendingOpening
              ? {
                  amount: Number(openingRemote.amount) || 0,
                  date: typeof openingRemote.date === 'string' ? openingRemote.date : prev.cashOpening?.date || '',
                  updatedAt: typeof openingRemote.updatedAt === 'string' ? openingRemote.updatedAt : undefined,
                }
              : prev.cashOpening;
          const nextCancelledIds = Array.from(
            new Set([
              ...(prev.cancelledSaleReturnIds || []),
              ...byKind('cancelled_sale_return')
                .map((e) => (typeof e.saleReturnId === 'string' ? e.saleReturnId : ''))
                .filter(Boolean),
            ]),
          );

          const merged: ABMSDatabase = {
            ...prev,
            expenses: nextExpenses,
            carries: nextCarries,
            vendorPayments: nextVendorPayments,
            customerReceivings: nextCustomerReceivings,
            cashSales: nextCashSales,
            carryInvoices: nextCarryInvoices,
            paymentAccounts: nextPaymentAccounts,
            goodsReturns: nextGoodsReturns,
            damageEntries: nextDamageEntries,
            stockAdjustments: nextStockAdjustments,
            karigars: nextKarigars,
            productionOrders: nextProductionOrders,
            karigarPayments: nextKarigarPayments,
            darazOrders: nextDarazOrders,
            cashOpening: nextOpening,
            cancelledSaleReturnIds: nextCancelledIds,
          };

          if (
            JSON.stringify(prev.expenses) === JSON.stringify(merged.expenses) &&
            JSON.stringify(prev.carries) === JSON.stringify(merged.carries) &&
            JSON.stringify(prev.vendorPayments) === JSON.stringify(merged.vendorPayments) &&
            JSON.stringify(prev.customerReceivings) === JSON.stringify(merged.customerReceivings) &&
            JSON.stringify(prev.cashSales) === JSON.stringify(merged.cashSales) &&
            JSON.stringify(prev.carryInvoices) === JSON.stringify(merged.carryInvoices) &&
            JSON.stringify(prev.paymentAccounts) === JSON.stringify(merged.paymentAccounts) &&
            JSON.stringify(prev.goodsReturns) === JSON.stringify(merged.goodsReturns) &&
            JSON.stringify(prev.damageEntries) === JSON.stringify(merged.damageEntries) &&
            JSON.stringify(prev.stockAdjustments) === JSON.stringify(merged.stockAdjustments) &&
            JSON.stringify(prev.karigars) === JSON.stringify(merged.karigars) &&
            JSON.stringify(prev.productionOrders) === JSON.stringify(merged.productionOrders) &&
            JSON.stringify(prev.karigarPayments) === JSON.stringify(merged.karigarPayments) &&
            JSON.stringify(prev.darazOrders || []) === JSON.stringify(merged.darazOrders || []) &&
            JSON.stringify(prev.cashOpening) === JSON.stringify(merged.cashOpening) &&
            JSON.stringify(prev.cancelledSaleReturnIds) === JSON.stringify(merged.cancelledSaleReturnIds)
          ) {
            return prev;
          }
          saveLocalDatabase(merged);
          return merged;
        });
      },
      onError: (err, path) => {
        console.warn('Realtime sync listener warning:', path, err);
      },
    });

    // Ensure any queued offline edits flush immediately upon connecting
    if (navigator.onLine && syncQueueRef.current.length > 0) {
      void flushOfflineSyncQueue();
    }

    return () => {
      unsubscribe();
    };
  }, [currentUser?.email, currentUser?.name, flushOfflineSyncQueue, showRemoteConflictNotice]);

  // Reactive N.A Gems safeguard: whenever Firestore snapshots update inventory, purchases, parties, or categories,
  // immediately eliminate any remaining Angoothi -> Ring, auto-link exact existing Batch IM / Aam / PB:9 AZM vendors,
  // and ensure RMB exchange rate 45.1 is set on those 3 vendors' zero-rate bills.
  useEffect(() => {
    if (!isNaGemsOwnerWorkspace || naGemsAutoHealBusyRef.current) return;
    const angoothiRes = runNaGemsAngoothiToRing(db, true);
    const baseDb = angoothiRes.changed ? angoothiRes.db : db;
    const vendorLinkRes = runNaGemsBatchVendorAutoLink(baseDb, true);
    const postLinkDb = vendorLinkRes.changed ? vendorLinkRes.db : baseDb;
    const rmbRateRes = applyNaGemsTargetVendorRmbRate(postLinkDb, true, NA_GEMS_TARGET_RMB_RATE);

    if (angoothiRes.changed || vendorLinkRes.changed || rmbRateRes.changed) {
      naGemsAutoHealBusyRef.current = true;
      const nextDb = rmbRateRes.changed ? rmbRateRes.db : postLinkDb;
      setDb(nextDb);
      saveLocalDatabase(nextDb);

      const invMap = new Map<string, InventoryItem>();
      angoothiRes.updatedInventory.forEach((it) => invMap.set(it.id, it));
      vendorLinkRes.updatedInventory.forEach((it) => invMap.set(it.id, it));
      const purMap = new Map<string, ABMSDatabase['purchases'][number]>();
      angoothiRes.updatedPurchases.forEach((p) => purMap.set(p.id, p));
      vendorLinkRes.updatedPurchases.forEach((p) => purMap.set(p.id, p));
      rmbRateRes.updatedPurchases.forEach((p) => purMap.set(p.id, p));

      const tasks: Promise<unknown>[] = [];
      if (invMap.size > 0) {
        tasks.push(syncItemsInChunks(Array.from(invMap.values()), syncInventoryItemToFirestore, 20));
      }
      if (purMap.size > 0) {
        tasks.push(syncItemsInChunks(Array.from(purMap.values()), syncPurchaseToFirestore, 20));
      }
      if (angoothiRes.masterCategoriesChanged) {
        tasks.push(pushWorkspaceSnapshotToFirestore(nextDb).catch(() => {}));
      }
      if (angoothiRes.productionOrdersChanged) {
        for (const o of nextDb.productionOrders || []) {
          tasks.push(syncProductionOrderToFirestore(o).catch(() => {}));
        }
      }
      Promise.all(tasks).finally(() => {
        naGemsAutoHealBusyRef.current = false;
      });
    }

    const visiblePending = vendorLinkRes.pendingManualReview.filter(
      (r) => !naGemsVendorDismissedRef.current.has(r.batch),
    );
    setNaGemsVendorReview((prev) => {
      const prevSig = prev
        .map(
          (r) =>
            `${r.batch}:${r.status}:${r.unlinkedInventoryCount || 0}:${r.unlinkedPurchaseCount || 0}:${r.candidates.map((c) => `${c.id}:${c.type}`).join(',')}`,
        )
        .join('|');
      const nextSig = visiblePending
        .map(
          (r) =>
            `${r.batch}:${r.status}:${r.unlinkedInventoryCount || 0}:${r.unlinkedPurchaseCount || 0}:${r.candidates.map((c) => `${c.id}:${c.type}`).join(',')}`,
        )
        .join('|');
      return prevSig === nextSig ? prev : visiblePending;
    });
  }, [
    isNaGemsOwnerWorkspace,
    db.inventory,
    db.purchases,
    db.parties,
    db.masterData.categories,
    db.productionOrders,
  ]);

  // Persist database changes locally AND auto-publish/auto-sync every change in real time (zero manual Publish button)
  const updateDatabase = (updater: (prev: ABMSDatabase) => ABMSDatabase, auditAction?: string) => {
    const nowMs = Date.now();
    const actorName = currentUser?.name || dbRef.current.settings.ownerName || 'User';
    setDb((prev) => {
      const next = updater(prev);
      const withAudit: ABMSDatabase = auditAction
        ? {
            ...next,
            auditLogs: [
              {
                id: `audit_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
                time: formatPKTDateTime(new Date(nowMs)),
                user: actorName,
                action: auditAction,
              },
              ...next.auditLogs,
            ].slice(0, 300),
          }
        : next;
      saveLocalDatabase(withAudit);
      dbRef.current = withAudit;

      const diffOps = computeDatabaseSyncDiff(prev, withAudit, actorName, nowMs);
      if (diffOps.length > 0) {
        syncQueueRef.current = enqueueSyncOperations(syncQueueRef.current, diffOps);
        saveOfflineSyncQueue(syncQueueRef.current);
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setLiveSyncStatus((s) => ({
            ...s,
            kind: 'offline_pending',
            pendingCount: syncQueueRef.current.length,
          }));
        } else {
          window.setTimeout(() => {
            void flushOfflineSyncQueue();
          }, 0);
        }
      } else {
        setLiveSyncStatus((s) => ({
          ...s,
          kind: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline_pending' : 'saved',
          pendingCount: syncQueueRef.current.length,
          lastSavedAt: formatPKTDateTime(new Date(nowMs)),
          lastSavedBy: actorName,
        }));
      }
      return withAudit;
    });

    if (showYearlyAdAllowedRef.current && shouldTriggerAdForAuditAction(auditAction)) {
      window.setTimeout(() => {
        if (showYearlyAdAllowedRef.current) {
          setShowYearlyAdModal(true);
        }
      }, 60);
    }
  };

  // Boot Firebase connection check + auth listener
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    testFirebaseConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || !fbUser.email || updateRequiredRef.current) return;
      const cleanEmail = fbUser.email.trim().toLowerCase();
      setActiveWorkspaceContext(cleanEmail, fbUser.uid);
      const localWs = loadDatabaseForAccount(cleanEmail, fbUser.displayName || '', fbUser.uid);
      const cloudDb = await syncDatabaseFromFirestore();
      const rawEffectiveDb = cloudDb || localWs;
      const isOwnerOrStaff = isOwnerEmail(cleanEmail) || Boolean(findLocalOwnerUserMatch(cleanEmail));
      const repairRes = repairMisplacedCourierInPaid(rawEffectiveDb, isOwnerOrStaff);
      const partyUpsert = upsertNaGemsParties(repairRes.db.parties, isOwnerOrStaff);
      const batchAamUpsert = upsertNaGemsPurchaseBatchAam(
        repairRes.db.inventory,
        repairRes.db.purchases,
        isOwnerOrStaff,
      );
      const batchImUpsert = upsertNaGemsPurchaseBatchIm(
        batchAamUpsert.inventory,
        batchAamUpsert.purchases,
        isOwnerOrStaff,
      );
      const nextAuditLogs = [...repairRes.db.auditLogs];
      if (repairRes.changed) {
        nextAuditLogs.unshift({
          id: `audit_courier_paid_fix_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `Removed misplaced courier charges from Paid (${repairRes.fixedSales.length} invoice(s) reset, ${repairRes.removedReceivingIds.length} receiving entry removed)`,
        });
      }
      if (partyUpsert.changed) {
        nextAuditLogs.unshift({
          id: `audit_na_gems_parties_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems parties sync: ${partyUpsert.addedCount} added, ${partyUpsert.updatedCount} updated (no duplicates)`,
        });
      }
      if (batchAamUpsert.changed) {
        nextAuditLogs.unshift({
          id: `audit_na_gems_batch_aam_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Batch # ${NA_GEMS_BATCH_AAM} RMB Purchase: ${batchAamUpsert.addedInventoryCount} added, ${batchAamUpsert.updatedInventoryCount} updated, Total ${formatRmbAmount(batchAamUpsert.totalRmb)}`,
        });
      }
      if (batchImUpsert.changed) {
        nextAuditLogs.unshift({
          id: `audit_na_gems_batch_im_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Batch # ${NA_GEMS_BATCH_IM} RMB Purchase: ${batchImUpsert.addedInventoryCount} added, ${batchImUpsert.updatedInventoryCount} updated, Total ${formatRmbAmount(batchImUpsert.totalRmb)}`,
        });
      }
      const preCleanupDb: ABMSDatabase =
        repairRes.changed || partyUpsert.changed || batchAamUpsert.changed || batchImUpsert.changed
          ? {
              ...repairRes.db,
              parties: partyUpsert.parties,
              inventory: batchImUpsert.inventory,
              purchases: batchImUpsert.purchases,
              auditLogs: nextAuditLogs.slice(0, 300),
            }
          : rawEffectiveDb;
      const cleanupRes = runNaGemsInventoryCleanup(preCleanupDb, isOwnerOrStaff);
      if (cleanupRes.changed) {
        nextAuditLogs.unshift({
          id: `audit_na_gems_cleanup_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Inventory Cleanup: ${cleanupRes.report.skuRange}, ${cleanupRes.report.movedOutOfMixed} categorized, ${cleanupRes.report.pcsCount} Pcs / ${cleanupRes.report.gramCount} Gram (0 KG)`,
        });
      }
      const postCleanupDb: ABMSDatabase = cleanupRes.changed
        ? { ...cleanupRes.db, auditLogs: nextAuditLogs.slice(0, 300) }
        : preCleanupDb;
      const na221Res = removeDuplicateNa221(postCleanupDb, isOwnerOrStaff);
      if (na221Res.deleted) {
        nextAuditLogs.unshift({
          id: `audit_na221_delete_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `Deleted duplicate NA-221 (Mix Glass Black Oval), kept NA-220 • Stock: ${na221Res.remainingStockQty} ${na221Res.remainingUnit} • Vendor reduced: PKR ${na221Res.vendorAmountReducedPkr} / ${na221Res.vendorAmountReducedRmb} RMB`,
        });
      }
      const postNa221Db: ABMSDatabase = na221Res.deleted
        ? { ...na221Res.db, auditLogs: nextAuditLogs.slice(0, 300) }
        : postCleanupDb;
      const legacyLinkRes = partitionLegacyPurchases(postNa221Db.purchases, postNa221Db.parties);
      if (legacyLinkRes.changed) {
        nextAuditLogs.unshift({
          id: `audit_legacy_vendor_link_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `Legacy Purchases Auto-Linked: ${legacyLinkRes.autoLinkedCount} matched to unified vendors (${legacyLinkRes.unlinkedPurchases.length} unlinked left for manual selection)`,
        });
      }
      const postLegacyDb: ABMSDatabase = legacyLinkRes.changed
        ? { ...postNa221Db, purchases: legacyLinkRes.nextPurchases, auditLogs: nextAuditLogs.slice(0, 300) }
        : postNa221Db;
      const angoothiRes = runNaGemsAngoothiToRing(postLegacyDb, isOwnerOrStaff);
      if (angoothiRes.changed) {
        nextAuditLogs.unshift({
          id: `audit_na_gems_angoothi_ring_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Angoothi -> Ring: ${angoothiRes.angoothiInventoryCount} items, ${angoothiRes.angoothiPurchaseCount} purchases renamed (stock, qty, rate, batch unchanged)`,
        });
      }
      const postAngoothiDb: ABMSDatabase = angoothiRes.changed
        ? { ...angoothiRes.db, auditLogs: nextAuditLogs.slice(0, 300) }
        : postLegacyDb;
      const vendorLinkRes = runNaGemsBatchVendorAutoLink(postAngoothiDb, isOwnerOrStaff);
      if (vendorLinkRes.changed) {
        nextAuditLogs.unshift({
          id: `audit_na_gems_batch_vendor_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Batch Vendor Auto-Link: ${vendorLinkRes.updatedInventory.length} items, ${vendorLinkRes.updatedPurchases.length} purchases linked (IM -> ${vendorLinkRes.imResolution.status}, Aam -> ${vendorLinkRes.aamResolution.status}${vendorLinkRes.pb9AzmInspection.found ? `, PB:9 AZM -> ${vendorLinkRes.pb9AzmResolution.status}` : ''})`,
        });
      }
      setNaGemsVendorReview(isOwnerOrStaff ? vendorLinkRes.pendingManualReview : []);
      const postVendorLinkDb: ABMSDatabase = vendorLinkRes.changed
        ? { ...vendorLinkRes.db, auditLogs: nextAuditLogs.slice(0, 300) }
        : postAngoothiDb;
      const rmbRateRes = applyNaGemsTargetVendorRmbRate(
        postVendorLinkDb,
        isOwnerOrStaff,
        NA_GEMS_TARGET_RMB_RATE,
      );
      if (rmbRateRes.changed) {
        nextAuditLogs.unshift({
          id: `audit_na_gems_rmb_rate_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems RMB->PKR rate ${NA_GEMS_TARGET_RMB_RATE} applied to ${rmbRateRes.updatedCount} bill(s) (IM: ${rmbRateRes.batchImUpdatedCount}, Aam: ${rmbRateRes.batchAamUpdatedCount}, PB:9 AZM: ${rmbRateRes.batchPb9UpdatedCount}) — stock, qty & centRmb unchanged`,
        });
      }
      const effectiveDb: ABMSDatabase = rmbRateRes.changed
        ? { ...rmbRateRes.db, auditLogs: nextAuditLogs.slice(0, 300) }
        : postVendorLinkDb;
      if (legacyLinkRes.changed && fbUser.emailVerified) {
        syncItemsInChunks(legacyLinkRes.autoLinkedPurchases, syncPurchaseToFirestore, 20).catch(() => {});
      }
      if (repairRes.changed && fbUser.emailVerified) {
        repairRes.fixedSales.forEach((s) => {
          syncSaleInvoiceToFirestore(s).catch(() => {});
        });
        repairRes.removedReceivingIds.forEach((rid) => {
          deleteRozanaEntryFromFirestore(rid).catch(() => {});
        });
      }
      if (isOwnerOrStaff && fbUser.emailVerified) {
        const partiesToPush = partyUpsert.changed
          ? [...partyUpsert.addedParties, ...partyUpsert.updatedParties]
          : localStorage.getItem(NA_GEMS_PARTIES_SYNC_KEY) !== 'done'
          ? effectiveDb.parties.filter((p) =>
              NA_GEMS_31_PARTIES.some((t) => t.id === p.id || t.name.toLowerCase() === p.name.toLowerCase()),
            )
          : [];
        if (partiesToPush.length > 0) {
          Promise.all(partiesToPush.map((p) => syncPartyToFirestore(p).catch(() => {}))).then(() => {
            try {
              localStorage.setItem(NA_GEMS_PARTIES_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needBatchPush =
          batchAamUpsert.changed || localStorage.getItem(NA_GEMS_BATCH_AAM_SYNC_KEY) !== 'done';
        if (needBatchPush) {
          const invToPush = batchAamUpsert.changed
            ? [...batchAamUpsert.addedInventory, ...batchAamUpsert.updatedInventory]
            : effectiveDb.inventory.filter(
                (it) =>
                  it.batch === NA_GEMS_BATCH_AAM &&
                  it.id.startsWith(getBatchAamInventoryId(1).slice(0, 11)),
              );
          const purToPush = batchAamUpsert.changed
            ? [...batchAamUpsert.addedPurchases, ...batchAamUpsert.updatedPurchases]
            : effectiveDb.purchases.filter((p) =>
                p.id.startsWith(getBatchAamPurchaseId(1).slice(0, 11)),
              );
          Promise.all([
            syncItemsInChunks(invToPush, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(purToPush, syncPurchaseToFirestore, 20),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_BATCH_AAM_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needBatchImPush =
          batchImUpsert.changed || localStorage.getItem(NA_GEMS_BATCH_IM_SYNC_KEY) !== 'done';
        if (needBatchImPush) {
          const invImToPush = batchImUpsert.changed
            ? [...batchImUpsert.addedInventory, ...batchImUpsert.updatedInventory]
            : effectiveDb.inventory.filter(
                (it) => it.batch === NA_GEMS_BATCH_IM && it.id.startsWith('inv_na_im_'),
              );
          const purImToPush = batchImUpsert.changed
            ? [...batchImUpsert.addedPurchases, ...batchImUpsert.updatedPurchases]
            : effectiveDb.purchases.filter((p) => p.id.startsWith('pur_na_im_'));
          Promise.all([
            syncItemsInChunks(invImToPush, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(purImToPush, syncPurchaseToFirestore, 20),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_BATCH_IM_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needCleanupPush =
          cleanupRes.changed || localStorage.getItem(NA_GEMS_CLEANUP_SYNC_KEY) !== 'done';
        if (needCleanupPush) {
          const invCleanToPush = cleanupRes.changed
            ? cleanupRes.updatedInventory
            : effectiveDb.inventory;
          const purCleanToPush = cleanupRes.changed
            ? cleanupRes.updatedPurchases
            : effectiveDb.purchases;
          Promise.all([
            syncItemsInChunks(invCleanToPush, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(purCleanToPush, syncPurchaseToFirestore, 20),
            pushWorkspaceSnapshotToFirestore(effectiveDb).catch(() => {}),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_CLEANUP_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        if (na221Res.deleted) {
          Promise.all([
            ...na221Res.deletedInventoryIds.map((id) =>
              deleteInventoryItemFromFirestore(id).catch(() => {}),
            ),
            ...na221Res.deletedPurchaseIds.map((id) =>
              deletePurchaseFromFirestore(id).catch(() => {}),
            ),
            ...na221Res.deletedAuditIds.map((id) =>
              deleteRozanaEntryFromFirestore(id).catch(() => {}),
            ),
            pushWorkspaceSnapshotToFirestore(effectiveDb).catch(() => {}),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_DELETE_NA221_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needAngoothiPush =
          angoothiRes.changed || localStorage.getItem(NA_GEMS_ANGOOTHI_TO_RING_SYNC_KEY) !== 'done';
        if (needAngoothiPush) {
          const invToPush = angoothiRes.changed
            ? angoothiRes.updatedInventory
            : effectiveDb.inventory.filter(
                (it) => /\bring\b/i.test(it.name) || /\bring\b/i.test(it.category || ''),
              );
          const purToPush = angoothiRes.changed
            ? angoothiRes.updatedPurchases
            : effectiveDb.purchases.filter(
                (p) => /\bring\b/i.test(p.name) || /\bring\b/i.test(p.category || ''),
              );
          Promise.all([
            syncItemsInChunks(invToPush, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(purToPush, syncPurchaseToFirestore, 20),
            angoothiRes.masterCategoriesChanged
              ? pushWorkspaceSnapshotToFirestore(effectiveDb).catch(() => {})
              : Promise.resolve(),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_ANGOOTHI_TO_RING_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needBatchVendorPush =
          vendorLinkRes.changed ||
          (vendorLinkRes.pendingManualReview.length === 0 &&
            localStorage.getItem(NA_GEMS_BATCH_VENDOR_LINK_SYNC_KEY) !== 'done');
        if (needBatchVendorPush) {
          Promise.all([
            syncItemsInChunks(vendorLinkRes.updatedInventory, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(vendorLinkRes.updatedPurchases, syncPurchaseToFirestore, 20),
          ]).then(() => {
            if (vendorLinkRes.pendingManualReview.length === 0) {
              try {
                localStorage.setItem(NA_GEMS_BATCH_VENDOR_LINK_SYNC_KEY, 'done');
              } catch {
                // Ignore storage quota errors
              }
            }
          });
        }
        if (rmbRateRes.changed || localStorage.getItem(NA_GEMS_RMB_RATE_SYNC_KEY) !== 'done') {
          syncItemsInChunks(rmbRateRes.updatedPurchases, syncPurchaseToFirestore, 20).then(() => {
            try {
              localStorage.setItem(NA_GEMS_RMB_RATE_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
      }
      if (na221Res.deleted) {
        setQrBanner(
          `Duplicate NA-221 deleted (Mix Glass Black Oval), NA-220 preserved • Stock: ${na221Res.remainingStockQty} ${na221Res.remainingUnit} • Vendor reduced: ${na221Res.vendorAmountReducedPkr > 0 ? `Rs ${na221Res.vendorAmountReducedPkr.toLocaleString('en-US')}` : `${na221Res.vendorAmountReducedRmb.toFixed(2)} RMB`}`,
        );
      } else if (vendorLinkRes.changed || angoothiRes.changed) {
        setQrBanner(
          `N.A Gems updated: ${angoothiRes.angoothiInventoryCount} Angoothi→Ring • Batch vendors linked (${vendorLinkRes.updatedInventory.length} items, ${vendorLinkRes.updatedPurchases.length} purchases)`,
        );
      } else if (cleanupRes.changed) {
        setQrBanner(
          `Inventory Updated: ${cleanupRes.report.skuRange} • ${cleanupRes.report.movedOutOfMixed} categorized • ${cleanupRes.report.pcsCount} Pcs / ${cleanupRes.report.gramCount} Gram (0 KG)`,
        );
      } else if (batchImUpsert.changed) {
        setQrBanner(
          `N.A Gems Batch # ${NA_GEMS_BATCH_IM}: ${batchImUpsert.addedInventoryCount} added, ${batchImUpsert.updatedInventoryCount} updated • Total ${formatRmbAmount(batchImUpsert.totalRmb)}`,
        );
      } else if (batchAamUpsert.changed) {
        setQrBanner(
          `N.A Gems Batch # ${NA_GEMS_BATCH_AAM}: ${batchAamUpsert.addedInventoryCount} new added, ${batchAamUpsert.updatedInventoryCount} updated • Total ${formatRmbAmount(batchAamUpsert.totalRmb)}`,
        );
      } else if (partyUpsert.changed) {
        setQrBanner(
          `N.A Gems Parties updated: ${partyUpsert.addedCount} added, ${partyUpsert.updatedCount} updated (no duplicates).`,
        );
      }
      setDb(effectiveDb);
      saveLocalDatabase(effectiveDb);
      if (updateRequiredRef.current) return;
      const matched = effectiveDb.users.find(
        (u) => u.active && u.email.toLowerCase() === cleanEmail,
      );
      if (matched) {
        localStorage.setItem(SESSION_KEY, matched.email);
        setActiveUserEmail(matched.email);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clean temporary ?_u= cache-bust query param after an update reload
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_u')) {
        url.searchParams.delete('_u');
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore
    }
  }, []);

  // Multi-tab logout sync: if another tab removes SESSION_KEY (e.g. update auto-logout), log out here immediately
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === SESSION_KEY && !ev.newValue) {
        setActiveUserEmail(null);
        setShowPostLoginSplash(false);
        setShowIdleWarning(false);
      }
      if (ev.key === UPDATE_JUST_INSTALLED_KEY && ev.newValue && isAppUpdateRequired(ev.newValue)) {
        updateRequiredRef.current = true;
        setUpdateAvailableVersion(ev.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Continuous update check across all open devices/tabs — forces immediate auto-logout & update gate when a new version is live
  useEffect(() => {
    let cancelled = false;
    const checkForAppUpdate = async () => {
      try {
        if (navigator.serviceWorker) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update().catch(() => {});
          }
        }
        const remoteVersion = await fetchRemoteAppVersion();
        if (!cancelled && isAppUpdateRequired(remoteVersion)) {
          updateRequiredRef.current = true;
          try {
            localStorage.setItem(UPDATE_JUST_INSTALLED_KEY, remoteVersion!);
          } catch {
            // Ignore storage errors
          }
          setUpdateAvailableVersion(remoteVersion);
        }
      } catch {
        // Offline or transient network issue — ignore silently
      }
    };

    checkForAppUpdate();
    const intervalId = window.setInterval(checkForAppUpdate, 60 * 1000);
    const onFocus = () => {
      checkForAppUpdate();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForAppUpdate();
      }
    };
    const onOnline = () => {
      checkForAppUpdate();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const executeSafeAppUpdate = useCallback(async () => {
    setUpdateInProgress(true);
    const targetVersion = updateAvailableVersion || '';
    try {
      sessionStorage.setItem(
        UPDATE_RELOAD_GUARD_KEY,
        JSON.stringify({ version: targetVersion, ts: Date.now() }),
      );
    } catch {
      // Ignore sessionStorage errors
    }
    try {
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      }
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update().catch(() => {});
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }
    } catch {
      // Proceed to reload even if cache clearing fails
    }
    try {
      const nextUrl = new URL(window.location.href);
      if (targetVersion) {
        nextUrl.searchParams.set('_u', targetVersion);
      }
      window.location.replace(nextUrl.toString());
    } catch {
      window.location.reload();
    }
  }, [updateAvailableVersion]);

  // Handle QR deep links ?inv=NA-1215 or ?carry=CI-1001 AFTER login
  useEffect(() => {
    if (!currentUser || handledUrlQr) return;
    const params = new URLSearchParams(window.location.search);
    const carryParam = params.get('carry') || params.get('ci');
    if (carryParam) {
      const foundCarry = (db.carryInvoices || []).find(
        (ci) => ci.invoiceNo.toLowerCase() === carryParam.trim().toLowerCase(),
      );
      setActiveScreen('invoice_panel');
      setPendingCarryInvoiceNo(foundCarry ? foundCarry.invoiceNo : carryParam.trim());
      if (foundCarry) {
        setQrBanner(
          `Carry Invoice Found! Invoice No: ${foundCarry.invoiceNo}, Party: ${foundCarry.linkedShipmentPartyName || foundCarry.customerName}, Amount: Rs ${foundCarry.amount.toLocaleString('en-PK')}`,
        );
      } else {
        setQrBanner(`QR Scanned (${carryParam}), but Carry Invoice is not in local records.`);
      }
      setHandledUrlQr(true);
      return;
    }
    const srParam = params.get('sr') || params.get('return');
    if (srParam) {
      const foundReturn = (db.saleReturns || []).find(
        (sr) => sr.returnNo.toLowerCase() === srParam.trim().toLowerCase(),
      );
      if (foundReturn) {
        setQrBanner(
          `Sale Return Found! Return No: ${foundReturn.returnNo}, Customer: ${foundReturn.customerName}, Amount: Rs ${foundReturn.totalReturnAmount.toLocaleString('en-PK')}`,
        );
        setOpenReturnInvoice(foundReturn);
      } else {
        setQrBanner(`QR Scanned (${srParam}), but Sale Return Invoice is not in local records.`);
      }
      setHandledUrlQr(true);
      return;
    }
    const invParam = params.get('inv');
    if (invParam) {
      const found = db.sales.find(
        (s) => s.invoiceNo.toLowerCase() === invParam.trim().toLowerCase(),
      );
      if (found) {
        setQrBanner(
          `Invoice Found! Invoice No: ${found.invoiceNo}, Customer: ${found.customerName}, Amount: Rs ${Math.round(getSaleGrandTotal(found)).toLocaleString('en-PK')}`,
        );
        setOpenInvoiceId(found.id);
      } else {
        const cust = params.get('cust') || 'Unknown';
        const amt = params.get('amt') || '0';
        setQrBanner(
          `QR Scanned (${invParam} · ${cust} · Rs ${amt}), but invoice is not in local records.`,
        );
      }
      setHandledUrlQr(true);
    }
  }, [currentUser, handledUrlQr, db.sales, db.carryInvoices]);

  // Sync per-user Light / Dark / System preference and company themeId
  useEffect(() => {
    const wsId = getActiveWorkspaceId();
    if (!currentUser || !wsId) return;
    try {
      const userPrefRaw = localStorage.getItem(getUserThemeModePrefKey(currentUser.id));
      const pref: ThemeModePreference | null =
        userPrefRaw === 'light' || userPrefRaw === 'dark' || userPrefRaw === 'system'
          ? userPrefRaw
          : null;
      if (pref) {
        setThemeModePref(pref);
        if (pref === 'system') {
          const sysMode = resolveSystemThemeMode();
          const sysId = sysMode === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
          setTheme(sysMode);
          setThemeId(sysId);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    if (isValidThemeId(db.settings.themeId)) {
      setThemeId(db.settings.themeId);
      setTheme(getThemeModeForId(db.settings.themeId));
      try {
        localStorage.setItem(getWorkspaceThemeStorageKey(wsId), db.settings.themeId);
      } catch {
        // ignore quota errors
      }
      return;
    }
    const wsSaved = localStorage.getItem(getWorkspaceThemeStorageKey(wsId));
    if (isValidThemeId(wsSaved)) {
      setThemeId(wsSaved);
      setTheme(getThemeModeForId(wsSaved));
    } else {
      const modeFallback = localStorage.getItem(PREF_THEME_KEY) === 'light' ? 'light' : 'dark';
      const fallbackId =
        modeFallback === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
      setThemeId(fallbackId);
      setTheme(modeFallback);
    }
  }, [currentUser, db.settings.themeId]);

  useEffect(() => {
    if (themeModePref !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const applySys = () => {
      const mode: ThemeMode = mq.matches ? 'dark' : 'light';
      const nextId = mode === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
      setTheme(mode);
      setThemeId(nextId);
    };
    applySys();
    mq.addEventListener?.('change', applySys);
    return () => mq.removeEventListener?.('change', applySys);
  }, [themeModePref]);

  useEffect(() => {
    const def = applyThemeToDocument(themeId, theme);
    document.documentElement.classList.toggle('dark', def.mode === 'dark');
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
  }, [themeId, theme, language]);

  const handleFontSizeChange = (size: FontSizeOption) => {
    setFontSize(size);
    localStorage.setItem(PREF_FONT_KEY, size);
  };

  const handleLanguageChange = useCallback((lang: LanguageOption) => {
    setLanguage(lang);
    localStorage.setItem(PREF_LANG_KEY, lang);
  }, []);

  const handleSelectTheme = (nextId: ThemeId) => {
    const def = getThemeDefinition(nextId);
    setThemeId(def.id);
    setTheme(def.mode);
    applyThemeToDocument(def.id, def.mode);
    const wsId = getActiveWorkspaceId();
    try {
      if (wsId) {
        localStorage.setItem(getWorkspaceThemeStorageKey(wsId), def.id);
      }
      localStorage.setItem(PREF_THEME_KEY, def.mode);
    } catch {
      // ignore storage errors
    }
    if (currentUser && currentUser.role === 'Owner') {
      updateDatabase(
        (prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            themeId: def.id,
          },
        }),
        `Changed company theme to ${def.name} (${def.nameUr})`,
      );
    }
  };

  const handleThemeChange = useCallback((next: ThemeMode) => {
    const nextId = next === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
    setTheme(next);
    setThemeId(nextId);
    localStorage.setItem(PREF_THEME_KEY, next);
  }, []);

  const handleSelectThemeModePref = (nextPref: ThemeModePreference) => {
    setThemeModePref(nextPref);
    try {
      if (currentUser?.id) {
        localStorage.setItem(getUserThemeModePrefKey(currentUser.id), nextPref);
      }
    } catch {
      // ignore storage errors
    }
    const resolvedMode: ThemeMode =
      nextPref === 'system' ? resolveSystemThemeMode() : nextPref;
    const targetId =
      resolvedMode === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
    setTheme(resolvedMode);
    setThemeId(targetId);
    applyThemeToDocument(targetId, resolvedMode);
    try {
      localStorage.setItem(PREF_THEME_KEY, resolvedMode);
    } catch {
      // ignore
    }
  };

  const handleToggleTheme = () => {
    const pairedMap: Record<ThemeId, ThemeId> = {
      light_safed: 'dark_gehra_neela',
      light_neela: 'dark_gehra_neela',
      light_hara: 'dark_gehra_hara',
      light_sunehra: 'dark_kaala',
      light_gulabi: 'dark_gehra_lal',
      dark_gehra_neela: 'light_safed',
      dark_kaala: 'light_sunehra',
      dark_gehra_hara: 'light_hara',
      dark_baingani: 'light_gulabi',
      dark_gehra_lal: 'light_gulabi',
    };
    const nextId = pairedMap[themeId] || (theme === 'dark' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID);
    handleSelectTheme(nextId);
  };

  const registerPopupCloser = useCallback((id: string, close: () => void) => {
    popupClosersRef.current = [
      ...popupClosersRef.current.filter((item) => item.id !== id),
      { id, close },
    ];
    return () => {
      popupClosersRef.current = popupClosersRef.current.filter((item) => item.id !== id);
    };
  }, []);

  const setDirtyForm = useCallback((id: string, dirty: boolean) => {
    if (dirty) dirtyFormsRef.current.set(id, true);
    else dirtyFormsRef.current.delete(id);
  }, []);

  const hasDirtyForm = useCallback(() => {
    for (const val of dirtyFormsRef.current.values()) {
      if (val) return true;
    }
    return false;
  }, []);

  const showOnDashboardToast = useCallback(() => {
    setDashboardBackToast(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setDashboardBackToast(false);
    }, 2600);
  }, []);

  const pushHistoryEntry = useCallback((entry: NavEntry) => {
    const prevStack = navStackRef.current;
    const top = prevStack[prevStack.length - 1];
    if (
      top &&
      top.screen === entry.screen &&
      top.rozanaTab === entry.rozanaTab &&
      top.rozanaView === entry.rozanaView
    ) {
      return;
    }
    const nextStack = [...prevStack, entry];
    navStackRef.current = nextStack;
    setNavStack(nextStack);
    try {
      window.history.pushState({ abmsLoggedIn: true, abmsDepth: nextStack.length }, '');
    } catch {
      // Ignore history API restrictions in sandboxed environments
    }
  }, []);

  const applyNavEntry = useCallback((entry: NavEntry) => {
    setActiveScreen(entry.screen);
    if (entry.screen === 'rozana_entry') {
      if (entry.rozanaTab) setRozanaTab(entry.rozanaTab);
      setRozanaViewMode(entry.rozanaView || 'list');
    }
  }, []);

  const executePopBack = useCallback(() => {
    dirtyFormsRef.current.clear();
    const prevStack = navStackRef.current;
    if (prevStack.length > 1) {
      const nextStack = prevStack.slice(0, -1);
      navStackRef.current = nextStack;
      setNavStack(nextStack);
      const target = nextStack[nextStack.length - 1];
      applyNavEntry(target);
      return;
    }
    // Already at Dashboard: never logout or exit
    showOnDashboardToast();
    try {
      window.history.pushState({ abmsLoggedIn: true, abmsDepth: 1 }, '');
    } catch {
      // Ignore
    }
  }, [applyNavEntry, showOnDashboardToast]);

  const handleGoBack = useCallback(() => {
    // 1. Close top-most open popup/modal first
    if (showUnsavedModal) {
      setShowUnsavedModal(false);
      return;
    }
    if (showAutoResolve) {
      setShowAutoResolve(false);
      return;
    }
    if (showManual) {
      setShowManual(false);
      return;
    }
    if (openInvoiceId) {
      setOpenInvoiceId(null);
      return;
    }
    if (openReturnInvoice) {
      setOpenReturnInvoice(null);
      return;
    }
    if (stickerItem) {
      setStickerItem(null);
      return;
    }
    if (popupClosersRef.current.length > 0) {
      const top = popupClosersRef.current[popupClosersRef.current.length - 1];
      top.close();
      return;
    }
    // 2. Confirm if active form has unsaved edits
    if (hasDirtyForm()) {
      setShowUnsavedModal(true);
      return;
    }
    // 3. Step back one level (or show "You are on Dashboard" toast)
    executePopBack();
  }, [showUnsavedModal, showAutoResolve, showManual, openInvoiceId, openReturnInvoice, stickerItem, hasDirtyForm, executePopBack]);

  // Guard browser / hardware Back button
  useEffect(() => {
    if (!currentUser) {
      // Logged-out guard: prevent Back from ever re-entering Dashboard
      try {
        window.history.replaceState({ abmsLoggedOut: true }, '');
        window.history.pushState({ abmsLoggedOutGuard: true }, '');
      } catch {
        // Ignore
      }
      const onLoggedOutPop = () => {
        try {
          window.history.pushState({ abmsLoggedOutGuard: true }, '');
        } catch {
          // Ignore
        }
      };
      window.addEventListener('popstate', onLoggedOutPop);
      return () => window.removeEventListener('popstate', onLoggedOutPop);
    }

    // Ensure at least one guard entry exists while logged in
    try {
      window.history.replaceState({ abmsLoggedIn: true, abmsDepth: 1 }, '');
      window.history.pushState({ abmsLoggedIn: true, abmsDepth: 1 }, '');
    } catch {
      // Ignore
    }

    const onPopState = () => {
      if (ignorePopRef.current) {
        ignorePopRef.current = false;
        return;
      }
      // Keep the user inside the app (never return to Login or exit)
      try {
        window.history.pushState(
          { abmsLoggedIn: true, abmsDepth: navStackRef.current.length },
          '',
        );
      } catch {
        // Ignore
      }
      handleGoBackRef.current();
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(currentUser)]);

  // Keep handleGoBack ref fresh for popstate listener
  const handleGoBackRef = useRef(handleGoBack);
  handleGoBackRef.current = handleGoBack;

  const uiContextValue = useMemo(
    () => ({
      language,
      theme,
      t: getTranslations(language),
      setLanguage: handleLanguageChange,
      setTheme: handleThemeChange,
      toggleTheme: handleToggleTheme,
      registerPopupCloser,
      setDirtyForm,
    }),
    [language, theme, handleLanguageChange, handleThemeChange, handleToggleTheme, registerPopupCloser, setDirtyForm],
  );

  const handleEmailLogin = async (
    email: string,
    password: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const remoteVersion = await fetchRemoteAppVersion();
    if (isAppUpdateRequired(remoteVersion) || updateRequiredRef.current) {
      const target = remoteVersion || updateAvailableVersion;
      if (target) {
        updateRequiredRef.current = true;
        try {
          localStorage.setItem(UPDATE_JUST_INSTALLED_KEY, target);
        } catch {
          // Ignore
        }
        setUpdateAvailableVersion(target);
      }
      return {
        ok: false,
        error:
          language === 'ur'
            ? 'نیا اپڈیٹ آ گیا ہے۔ پہلے ایپ اپڈیٹ کریں، پھر لاگ ان کریں۔'
            : 'New Update available. Please update the app before logging in.',
      };
    }

    const cleanEmail = email.trim().toLowerCase();
    const targetDb = loadDatabaseForAccount(cleanEmail);
    const user = targetDb.users.find(
      (u) => u.active && u.email.toLowerCase() === cleanEmail,
    );

    if (!user) {
      return {
        ok: false,
        error:
          'Account not found. New users should sign in with Google to create their own blank company profile.',
      };
    }

    const finalizeEmailLogin = (nextDb: ABMSDatabase, logMsg: string) => {
      const withAudit: ABMSDatabase = {
        ...nextDb,
        auditLogs: [
          {
            id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            time: formatPKTDateTime(),
            user: user.name,
            action: logMsg,
          },
          ...nextDb.auditLogs,
        ].slice(0, 300),
      };
      localStorage.setItem(SESSION_KEY, user.email);
      setActiveWorkspaceContext(user.email);
      setDb(withAudit);
      saveLocalDatabase(withAudit);
      pushWorkspaceSnapshotToFirestore(withAudit).catch(() => {});
      setIdleLogoutNotice(false);
      setShowIdleWarning(false);
      lastActivityRef.current = Date.now();
      setActiveUserEmail(user.email);
      setActiveScreen('dashboard');
      setNavStack([{ screen: 'dashboard' }]);
      navStackRef.current = [{ screen: 'dashboard' }];
      setShowPostLoginSplash(true);
    };

    // First-run Owner password claim if Owner has not set a password yet
    if (user.role === 'Owner' && !user.passwordHash) {
      if (password.length < 6) {
        return {
          ok: false,
          error: 'First-time Owner password must be at least 6 characters.',
        };
      }
      const { hash, salt } = await hashPassword(password);
      const updatedDb: ABMSDatabase = {
        ...targetDb,
        users: targetDb.users.map((u) =>
          u.id === user.id ? { ...u, passwordHash: hash, passwordSalt: salt } : u,
        ),
      };
      finalizeEmailLogin(updatedDb, `Owner ${user.name} activated password & logged in`);
      return { ok: true };
    }

    // Try local salted hash verification first
    if (user.passwordHash && user.passwordSalt) {
      const valid = await verifyPassword(password, user.passwordHash, user.passwordSalt);
      if (valid) {
        finalizeEmailLogin(targetDb, `User logged in: ${user.name} (${user.role})`);
        return { ok: true };
      }
    }

    // Try Firebase Email/Password auth if enabled
    if (isFirebaseConfigured && auth) {
      try {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        finalizeEmailLogin(targetDb, `User logged in via Firebase: ${user.name}`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Incorrect email or password.' };
      }
    }

    return { ok: false, error: 'Incorrect email or password.' };
  };

  const handleGoogleLogin = async (): Promise<{ ok: boolean; error?: string }> => {
    const remoteVersion = await fetchRemoteAppVersion();
    if (isAppUpdateRequired(remoteVersion) || updateRequiredRef.current) {
      const target = remoteVersion || updateAvailableVersion;
      if (target) {
        updateRequiredRef.current = true;
        try {
          localStorage.setItem(UPDATE_JUST_INSTALLED_KEY, target);
        } catch {
          // Ignore
        }
        setUpdateAvailableVersion(target);
      }
      return {
        ok: false,
        error:
          language === 'ur'
            ? 'نیا اپڈیٹ آ گیا ہے۔ پہلے ایپ اپڈیٹ کریں، پھر لاگ ان کریں۔'
            : 'New Update available. Please update the app before logging in.',
      };
    }

    if (!isFirebaseConfigured || !auth || !googleProvider) {
      return {
        ok: false,
        error: 'Firebase Google Sign-In is not configured. Use Email & Password login.',
      };
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      if (oauthCred?.accessToken) {
        setCachedGmailToken(oauthCred.accessToken);
      }
      const email = cred.user.email?.toLowerCase();
      if (!email) {
        return { ok: false, error: 'Google account has no email address.' };
      }
      const displayName = cred.user.displayName || email.split('@')[0];
      const isMainOwner = isOwnerEmail(email);
      const isOwnerStaff = Boolean(findLocalOwnerUserMatch(email));

      setActiveWorkspaceContext(email, cred.user.uid);
      localStorage.setItem(SESSION_KEY, email);

      // Load Owner workspace (`na_gems`) ONLY for Owner or Owner's invited staff;
      // every other user gets their own completely BLANK isolated workspace (`ws_<uid>`).
      const localWs = loadDatabaseForAccount(email, displayName, cred.user.uid);
      const cloudDb = await syncDatabaseFromFirestore();
      const rawEffectiveDb = cloudDb || localWs;
      const belongsToOwner = isMainOwner || isOwnerStaff;
      const repairRes = repairMisplacedCourierInPaid(rawEffectiveDb, belongsToOwner);
      const partyUpsert = upsertNaGemsParties(repairRes.db.parties, belongsToOwner);
      const batchAamUpsert = upsertNaGemsPurchaseBatchAam(
        repairRes.db.inventory,
        repairRes.db.purchases,
        belongsToOwner,
      );
      const batchImUpsert = upsertNaGemsPurchaseBatchIm(
        batchAamUpsert.inventory,
        batchAamUpsert.purchases,
        belongsToOwner,
      );
      const loginAuditLogs = [...repairRes.db.auditLogs];
      if (partyUpsert.changed) {
        loginAuditLogs.unshift({
          id: `audit_na_gems_parties_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems parties sync: ${partyUpsert.addedCount} added, ${partyUpsert.updatedCount} updated (no duplicates)`,
        });
      }
      if (batchAamUpsert.changed) {
        loginAuditLogs.unshift({
          id: `audit_na_gems_batch_aam_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Batch # ${NA_GEMS_BATCH_AAM} RMB Purchase: ${batchAamUpsert.addedInventoryCount} added, ${batchAamUpsert.updatedInventoryCount} updated, Total ${formatRmbAmount(batchAamUpsert.totalRmb)}`,
        });
      }
      if (batchImUpsert.changed) {
        loginAuditLogs.unshift({
          id: `audit_na_gems_batch_im_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Batch # ${NA_GEMS_BATCH_IM} RMB Purchase: ${batchImUpsert.addedInventoryCount} added, ${batchImUpsert.updatedInventoryCount} updated, Total ${formatRmbAmount(batchImUpsert.totalRmb)}`,
        });
      }
      const preCleanupLoginDb: ABMSDatabase =
        partyUpsert.changed || batchAamUpsert.changed || batchImUpsert.changed
          ? {
              ...repairRes.db,
              parties: partyUpsert.parties,
              inventory: batchImUpsert.inventory,
              purchases: batchImUpsert.purchases,
              auditLogs: loginAuditLogs.slice(0, 300),
            }
          : repairRes.db;
      const cleanupLoginRes = runNaGemsInventoryCleanup(preCleanupLoginDb, belongsToOwner);
      if (cleanupLoginRes.changed) {
        loginAuditLogs.unshift({
          id: `audit_na_gems_cleanup_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Inventory Cleanup: ${cleanupLoginRes.report.skuRange}, ${cleanupLoginRes.report.movedOutOfMixed} categorized, ${cleanupLoginRes.report.pcsCount} Pcs / ${cleanupLoginRes.report.gramCount} Gram (0 KG)`,
        });
      }
      const postCleanupLoginDb: ABMSDatabase = cleanupLoginRes.changed
        ? { ...cleanupLoginRes.db, auditLogs: loginAuditLogs.slice(0, 300) }
        : preCleanupLoginDb;
      const na221LoginRes = removeDuplicateNa221(postCleanupLoginDb, belongsToOwner);
      if (na221LoginRes.deleted) {
        loginAuditLogs.unshift({
          id: `audit_na221_delete_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `Deleted duplicate NA-221 (Mix Glass Black Oval), kept NA-220 • Stock: ${na221LoginRes.remainingStockQty} ${na221LoginRes.remainingUnit} • Vendor reduced: PKR ${na221LoginRes.vendorAmountReducedPkr} / ${na221LoginRes.vendorAmountReducedRmb} RMB`,
        });
      }
      const postNa221LoginDb: ABMSDatabase = na221LoginRes.deleted
        ? { ...na221LoginRes.db, auditLogs: loginAuditLogs.slice(0, 300) }
        : postCleanupLoginDb;
      const legacyLinkLoginRes = partitionLegacyPurchases(postNa221LoginDb.purchases, postNa221LoginDb.parties);
      if (legacyLinkLoginRes.changed) {
        loginAuditLogs.unshift({
          id: `audit_legacy_vendor_link_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `Legacy Purchases Auto-Linked: ${legacyLinkLoginRes.autoLinkedCount} matched to unified vendors (${legacyLinkLoginRes.unlinkedPurchases.length} unlinked left for manual selection)`,
        });
      }
      const postLegacyLoginDb: ABMSDatabase = legacyLinkLoginRes.changed
        ? { ...postNa221LoginDb, purchases: legacyLinkLoginRes.nextPurchases, auditLogs: loginAuditLogs.slice(0, 300) }
        : postNa221LoginDb;
      const angoothiLoginRes = runNaGemsAngoothiToRing(postLegacyLoginDb, belongsToOwner);
      if (angoothiLoginRes.changed) {
        loginAuditLogs.unshift({
          id: `audit_na_gems_angoothi_ring_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Angoothi -> Ring: ${angoothiLoginRes.angoothiInventoryCount} items, ${angoothiLoginRes.angoothiPurchaseCount} purchases renamed (stock, qty, rate, batch unchanged)`,
        });
      }
      const postAngoothiLoginDb: ABMSDatabase = angoothiLoginRes.changed
        ? { ...angoothiLoginRes.db, auditLogs: loginAuditLogs.slice(0, 300) }
        : postLegacyLoginDb;
      const vendorLinkLoginRes = runNaGemsBatchVendorAutoLink(postAngoothiLoginDb, belongsToOwner);
      if (vendorLinkLoginRes.changed) {
        loginAuditLogs.unshift({
          id: `audit_na_gems_batch_vendor_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems Batch Vendor Auto-Link: ${vendorLinkLoginRes.updatedInventory.length} items, ${vendorLinkLoginRes.updatedPurchases.length} purchases linked (IM -> ${vendorLinkLoginRes.imResolution.status}, Aam -> ${vendorLinkLoginRes.aamResolution.status}${vendorLinkLoginRes.pb9AzmInspection.found ? `, PB:9 AZM -> ${vendorLinkLoginRes.pb9AzmResolution.status}` : ''})`,
        });
      }
      setNaGemsVendorReview(belongsToOwner ? vendorLinkLoginRes.pendingManualReview : []);
      const postVendorLinkLoginDb: ABMSDatabase = vendorLinkLoginRes.changed
        ? { ...vendorLinkLoginRes.db, auditLogs: loginAuditLogs.slice(0, 300) }
        : postAngoothiLoginDb;
      const rmbRateLoginRes = applyNaGemsTargetVendorRmbRate(
        postVendorLinkLoginDb,
        belongsToOwner,
        NA_GEMS_TARGET_RMB_RATE,
      );
      if (rmbRateLoginRes.changed) {
        loginAuditLogs.unshift({
          id: `audit_na_gems_rmb_rate_${Date.now()}`,
          time: formatPKTDateTime(),
          user: 'System',
          action: `N.A Gems RMB->PKR rate ${NA_GEMS_TARGET_RMB_RATE} applied to ${rmbRateLoginRes.updatedCount} bill(s) (IM: ${rmbRateLoginRes.batchImUpdatedCount}, Aam: ${rmbRateLoginRes.batchAamUpdatedCount}, PB:9 AZM: ${rmbRateLoginRes.batchPb9UpdatedCount}) — stock, qty & centRmb unchanged`,
        });
      }
      let effectiveDb: ABMSDatabase = rmbRateLoginRes.changed
        ? { ...rmbRateLoginRes.db, auditLogs: loginAuditLogs.slice(0, 300) }
        : postVendorLinkLoginDb;
      if (legacyLinkLoginRes.changed && cred.user.emailVerified) {
        syncItemsInChunks(legacyLinkLoginRes.autoLinkedPurchases, syncPurchaseToFirestore, 20).catch(() => {});
      }
      if (repairRes.changed && cred.user.emailVerified) {
        repairRes.fixedSales.forEach((s) => {
          syncSaleInvoiceToFirestore(s).catch(() => {});
        });
        repairRes.removedReceivingIds.forEach((rid) => {
          deleteRozanaEntryFromFirestore(rid).catch(() => {});
        });
      }
      if (belongsToOwner && cred.user.emailVerified) {
        const partiesToPush = partyUpsert.changed
          ? [...partyUpsert.addedParties, ...partyUpsert.updatedParties]
          : localStorage.getItem(NA_GEMS_PARTIES_SYNC_KEY) !== 'done'
          ? effectiveDb.parties.filter((p) =>
              NA_GEMS_31_PARTIES.some((t) => t.id === p.id || t.name.toLowerCase() === p.name.toLowerCase()),
            )
          : [];
        if (partiesToPush.length > 0) {
          Promise.all(partiesToPush.map((p) => syncPartyToFirestore(p).catch(() => {}))).then(() => {
            try {
              localStorage.setItem(NA_GEMS_PARTIES_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needBatchPush =
          batchAamUpsert.changed || localStorage.getItem(NA_GEMS_BATCH_AAM_SYNC_KEY) !== 'done';
        if (needBatchPush) {
          const invToPush = batchAamUpsert.changed
            ? [...batchAamUpsert.addedInventory, ...batchAamUpsert.updatedInventory]
            : effectiveDb.inventory.filter(
                (it) =>
                  it.batch === NA_GEMS_BATCH_AAM &&
                  it.id.startsWith(getBatchAamInventoryId(1).slice(0, 11)),
              );
          const purToPush = batchAamUpsert.changed
            ? [...batchAamUpsert.addedPurchases, ...batchAamUpsert.updatedPurchases]
            : effectiveDb.purchases.filter((p) =>
                p.id.startsWith(getBatchAamPurchaseId(1).slice(0, 11)),
              );
          Promise.all([
            syncItemsInChunks(invToPush, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(purToPush, syncPurchaseToFirestore, 20),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_BATCH_AAM_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needBatchImPush =
          batchImUpsert.changed || localStorage.getItem(NA_GEMS_BATCH_IM_SYNC_KEY) !== 'done';
        if (needBatchImPush) {
          const invImToPush = batchImUpsert.changed
            ? [...batchImUpsert.addedInventory, ...batchImUpsert.updatedInventory]
            : effectiveDb.inventory.filter(
                (it) => it.batch === NA_GEMS_BATCH_IM && it.id.startsWith('inv_na_im_'),
              );
          const purImToPush = batchImUpsert.changed
            ? [...batchImUpsert.addedPurchases, ...batchImUpsert.updatedPurchases]
            : effectiveDb.purchases.filter((p) => p.id.startsWith('pur_na_im_'));
          Promise.all([
            syncItemsInChunks(invImToPush, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(purImToPush, syncPurchaseToFirestore, 20),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_BATCH_IM_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needCleanupLoginPush =
          cleanupLoginRes.changed || localStorage.getItem(NA_GEMS_CLEANUP_SYNC_KEY) !== 'done';
        if (needCleanupLoginPush) {
          const invCleanToPush = cleanupLoginRes.changed
            ? cleanupLoginRes.updatedInventory
            : effectiveDb.inventory;
          const purCleanToPush = cleanupLoginRes.changed
            ? cleanupLoginRes.updatedPurchases
            : effectiveDb.purchases;
          Promise.all([
            syncItemsInChunks(invCleanToPush, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(purCleanToPush, syncPurchaseToFirestore, 20),
            pushWorkspaceSnapshotToFirestore(effectiveDb).catch(() => {}),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_CLEANUP_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        if (na221LoginRes.deleted) {
          Promise.all([
            ...na221LoginRes.deletedInventoryIds.map((id) =>
              deleteInventoryItemFromFirestore(id).catch(() => {}),
            ),
            ...na221LoginRes.deletedPurchaseIds.map((id) =>
              deletePurchaseFromFirestore(id).catch(() => {}),
            ),
            ...na221LoginRes.deletedAuditIds.map((id) =>
              deleteRozanaEntryFromFirestore(id).catch(() => {}),
            ),
            pushWorkspaceSnapshotToFirestore(effectiveDb).catch(() => {}),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_DELETE_NA221_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needAngoothiLoginPush =
          angoothiLoginRes.changed || localStorage.getItem(NA_GEMS_ANGOOTHI_TO_RING_SYNC_KEY) !== 'done';
        if (needAngoothiLoginPush) {
          const invToPush = angoothiLoginRes.changed
            ? angoothiLoginRes.updatedInventory
            : effectiveDb.inventory.filter(
                (it) => /\bring\b/i.test(it.name) || /\bring\b/i.test(it.category || ''),
              );
          const purToPush = angoothiLoginRes.changed
            ? angoothiLoginRes.updatedPurchases
            : effectiveDb.purchases.filter(
                (p) => /\bring\b/i.test(p.name) || /\bring\b/i.test(p.category || ''),
              );
          Promise.all([
            syncItemsInChunks(invToPush, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(purToPush, syncPurchaseToFirestore, 20),
            angoothiLoginRes.masterCategoriesChanged
              ? pushWorkspaceSnapshotToFirestore(effectiveDb).catch(() => {})
              : Promise.resolve(),
          ]).then(() => {
            try {
              localStorage.setItem(NA_GEMS_ANGOOTHI_TO_RING_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
        const needBatchVendorLoginPush =
          vendorLinkLoginRes.changed ||
          (vendorLinkLoginRes.pendingManualReview.length === 0 &&
            localStorage.getItem(NA_GEMS_BATCH_VENDOR_LINK_SYNC_KEY) !== 'done');
        if (needBatchVendorLoginPush) {
          Promise.all([
            syncItemsInChunks(vendorLinkLoginRes.updatedInventory, syncInventoryItemToFirestore, 20),
            syncItemsInChunks(vendorLinkLoginRes.updatedPurchases, syncPurchaseToFirestore, 20),
          ]).then(() => {
            if (vendorLinkLoginRes.pendingManualReview.length === 0) {
              try {
                localStorage.setItem(NA_GEMS_BATCH_VENDOR_LINK_SYNC_KEY, 'done');
              } catch {
                // Ignore storage quota errors
              }
            }
          });
        }
        if (rmbRateLoginRes.changed || localStorage.getItem(NA_GEMS_RMB_RATE_SYNC_KEY) !== 'done') {
          syncItemsInChunks(rmbRateLoginRes.updatedPurchases, syncPurchaseToFirestore, 20).then(() => {
            try {
              localStorage.setItem(NA_GEMS_RMB_RATE_SYNC_KEY, 'done');
            } catch {
              // Ignore storage quota errors
            }
          });
        }
      }
      if (na221LoginRes.deleted) {
        setQrBanner(
          `Duplicate NA-221 deleted (Mix Glass Black Oval), NA-220 preserved • Stock: ${na221LoginRes.remainingStockQty} ${na221LoginRes.remainingUnit} • Vendor reduced: ${na221LoginRes.vendorAmountReducedPkr > 0 ? `Rs ${na221LoginRes.vendorAmountReducedPkr.toLocaleString('en-US')}` : `${na221LoginRes.vendorAmountReducedRmb.toFixed(2)} RMB`}`,
        );
      } else if (vendorLinkLoginRes.changed || angoothiLoginRes.changed) {
        setQrBanner(
          `N.A Gems updated: ${angoothiLoginRes.angoothiInventoryCount} Angoothi→Ring • Batch vendors linked (${vendorLinkLoginRes.updatedInventory.length} items, ${vendorLinkLoginRes.updatedPurchases.length} purchases)`,
        );
      } else if (cleanupLoginRes.changed) {
        setQrBanner(
          `Inventory Updated: ${cleanupLoginRes.report.skuRange} • ${cleanupLoginRes.report.movedOutOfMixed} categorized • ${cleanupLoginRes.report.pcsCount} Pcs / ${cleanupLoginRes.report.gramCount} Gram (0 KG)`,
        );
      } else if (batchImUpsert.changed) {
        setQrBanner(
          `N.A Gems Batch # ${NA_GEMS_BATCH_IM}: ${batchImUpsert.addedInventoryCount} added, ${batchImUpsert.updatedInventoryCount} updated • Total ${formatRmbAmount(batchImUpsert.totalRmb)}`,
        );
      } else if (batchAamUpsert.changed) {
        setQrBanner(
          `N.A Gems Batch # ${NA_GEMS_BATCH_AAM}: ${batchAamUpsert.addedInventoryCount} new added, ${batchAamUpsert.updatedInventoryCount} updated • Total ${formatRmbAmount(batchAamUpsert.totalRmb)}`,
        );
      } else if (partyUpsert.changed) {
        setQrBanner(
          `N.A Gems Parties updated: ${partyUpsert.addedCount} added, ${partyUpsert.updatedCount} updated (no duplicates).`,
        );
      }

      const matched = effectiveDb.users.find(
        (u) => u.active && u.email.toLowerCase() === email,
      );
      if (!matched && !isMainOwner && !isOwnerStaff) {
        effectiveDb = createEmptyWorkspaceDatabase(email, displayName);
      }
      const resolvedUser = effectiveDb.users.find(
        (u) => u.active && u.email.toLowerCase() === email,
      );
      if (!resolvedUser) {
        await signOut(auth);
        localStorage.removeItem(SESSION_KEY);
        setActiveWorkspaceContext(null, null);
        return {
          ok: false,
          error: `Could not initialize workspace for ${email}. Please try again.`,
        };
      }

      const withAudit: ABMSDatabase = {
        ...effectiveDb,
        auditLogs: [
          {
            id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            time: formatPKTDateTime(),
            user: resolvedUser.name,
            action: `Google Sign-In: ${resolvedUser.name} (${resolvedUser.role})`,
          },
          ...effectiveDb.auditLogs,
        ].slice(0, 300),
      };
      setDb(withAudit);
      saveLocalDatabase(withAudit);
      pushWorkspaceSnapshotToFirestore(withAudit).catch(() => {});
      setIdleLogoutNotice(false);
      setShowIdleWarning(false);
      lastActivityRef.current = Date.now();
      setActiveUserEmail(resolvedUser.email);
      setActiveScreen('dashboard');
      setNavStack([{ screen: 'dashboard' }]);
      navStackRef.current = [{ screen: 'dashboard' }];
      setShowPostLoginSplash(true);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Google Sign-In popup was closed or blocked.',
      };
    }
  };

  const handleResetPassword = async (
    email: string,
  ): Promise<{ ok: boolean; message: string }> => {
    const clean = email.trim().toLowerCase();
    if (!clean) return { ok: false, message: 'Enter an email address.' };
    if (isFirebaseConfigured && auth) {
      try {
        await sendPasswordResetEmail(auth, clean);
        return {
          ok: true,
          message: 'Firebase password reset link sent (if Email/Password provider is enabled).',
        };
      } catch {
        // Fall through to helpful local guidance
      }
    }
    if (clean === OWNER_EMAIL.toLowerCase()) {
      return {
        ok: true,
        message: 'Owner can sign in directly with Google Sign-In or contact system admin.',
      };
    }
    return {
      ok: true,
      message: 'Ask the Owner to update your Staff password inside Settings > Role Assign.',
    };
  };

  const performLogout = useCallback(async (reason: 'manual' | 'idle' | 'update' = 'manual') => {
    localStorage.removeItem(SESSION_KEY);
    setActiveWorkspaceContext(null, null);
    setActiveUserEmail(null);
    setDb(createEmptyWorkspaceDatabase());
    setSettingsInitialTab(undefined);
    const savedMode = localStorage.getItem(PREF_THEME_KEY) === 'light' ? 'light' : 'dark';
    setTheme(savedMode);
    setThemeId(savedMode === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID);
    setOpenInvoiceId(null);
    setOpenReturnInvoice(null);
    setStickerItem(null);
    setShowUnsavedModal(false);
    setShowIdleWarning(false);
    setDashboardBackToast(false);
    setSaleReturnPrefillInv('');
    setQrBanner('');
    setShowPostLoginSplash(false);
    setActiveScreen('dashboard');
    setRozanaTab('customer_receiving');
    setRozanaViewMode('list');
    setNavStack([{ screen: 'dashboard' }]);
    navStackRef.current = [{ screen: 'dashboard' }];
    dirtyFormsRef.current.clear();
    popupClosersRef.current = [];
    setIdleLogoutNotice(reason === 'idle');
    try {
      window.history.replaceState({ abmsLoggedOut: true }, '', window.location.pathname);
      window.history.pushState({ abmsLoggedOutGuard: true }, '', window.location.pathname);
    } catch {
      // Ignore
    }
    if (auth?.currentUser) {
      await signOut(auth).catch(() => {});
    }
  }, []);

  // Immediately auto-logout all active sessions whenever a new app update is detected
  useEffect(() => {
    if (!updateAvailableVersion) return;
    updateRequiredRef.current = true;
    performLogout('update');
  }, [updateAvailableVersion, performLogout]);

  const handleLogout = useCallback(() => {
    performLogout('manual');
  }, [performLogout]);

  const handleStayLoggedIn = useCallback(() => {
    lastActivityRef.current = Date.now();
    setShowIdleWarning(false);
    setIdleSecondsLeft(60);
  }, []);

  // 10-minute inactivity auto-logout (warning at 9 minutes) for Owner & Staff
  useEffect(() => {
    if (!currentUser) return;
    lastActivityRef.current = Date.now();
    setShowIdleWarning(false);
    setIdleSecondsLeft(60);

    let lastMoveStamp = 0;
    const bumpActivity = (ev: Event) => {
      if (showIdleWarningRef.current) return;
      if (ev.type === 'mousemove') {
        const now = Date.now();
        if (now - lastMoveStamp < 1000) return;
        lastMoveStamp = now;
      }
      lastActivityRef.current = Date.now();
    };

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'mousedown',
      'touchstart',
      'click',
      'keydown',
      'scroll',
      'wheel',
      'input',
      'mousemove',
    ];
    events.forEach((ev) => window.addEventListener(ev, bumpActivity, { capture: true, passive: true }));

    const intervalId = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= IDLE_LOGOUT_MS) {
        performLogout('idle');
      } else if (elapsed >= IDLE_WARNING_MS) {
        const secs = Math.max(1, Math.ceil((IDLE_LOGOUT_MS - elapsed) / 1000));
        setIdleSecondsLeft(secs);
        setShowIdleWarning(true);
      } else if (showIdleWarningRef.current) {
        setShowIdleWarning(false);
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bumpActivity, { capture: true }));
      window.clearInterval(intervalId);
    };
  }, [currentUser, performLogout]);

  const handleNavigate = (screen: ScreenId) => {
    if (!currentUser) return;
    if (screen === 'online' && !db.onlineState.active) return;
    if (screen === 'owner_subscriptions' && !canAccessOwnerSubscriptionPanel(currentUser.email)) {
      return;
    }
    if (screen === 'subscription' && isSubscriptionExemptOwner(currentUser.email)) {
      return;
    }
    if (
      screen !== 'news_rates' &&
      screen !== 'rozana_entry' &&
      screen !== 'carry_invoice' &&
      screen !== 'invoice_panel' &&
      screen !== 'ledger_assistant' &&
      screen !== 'birthstone_zaicha' &&
      screen !== 'production' &&
      screen !== 'subscription' &&
      screen !== 'owner_subscriptions' &&
      screen !== 'sale_return' &&
      screen !== 'settings' &&
      currentUser.role !== 'Owner' &&
      !currentUser.allowedScreens.includes(screen)
    ) {
      return;
    }
    if (screen === 'sale_return' && !canUserViewSaleReturn(currentUser)) return;
    if (screen !== 'settings') {
      setSettingsInitialTab(undefined);
    }
    setActiveScreen(screen);
    if (screen === 'rozana_entry') {
      setRozanaViewMode('list');
      pushHistoryEntry({ screen, rozanaTab, rozanaView: 'list' });
    } else {
      pushHistoryEntry({ screen });
    }
  };

  const handleOpenInvoiceByNumber = (invoiceNo: string) => {
    const cleaned = invoiceNo.trim().toLowerCase();
    const foundSale = db.sales.find((s) => s.invoiceNo.toLowerCase() === cleaned);
    if (foundSale) {
      setQrBanner(
        `Invoice Found! Invoice No: ${foundSale.invoiceNo}, Customer: ${foundSale.customerName}, Amount: Rs ${Math.round(getSaleGrandTotal(foundSale)).toLocaleString('en-PK')}`,
      );
      setOpenInvoiceId(foundSale.id);
      return;
    }
    const foundCarry = (db.carryInvoices || []).find(
      (ci) => ci.invoiceNo.toLowerCase() === cleaned,
    );
    if (foundCarry) {
      setQrBanner(
        `Carry Invoice Found! Invoice No: ${foundCarry.invoiceNo}, Party: ${foundCarry.linkedShipmentPartyName || foundCarry.customerName}, Amount: Rs ${foundCarry.amount.toLocaleString('en-PK')}`,
      );
      setActiveScreen('invoice_panel');
      setPendingCarryInvoiceNo(foundCarry.invoiceNo);
      return;
    }
    const foundReturn = (db.saleReturns || []).find(
      (sr) => sr.returnNo.toLowerCase() === cleaned,
    );
    if (foundReturn) {
      setQrBanner(
        `Sale Return Found! Return No: ${foundReturn.returnNo}, Customer: ${foundReturn.customerName}, Amount: Rs ${foundReturn.totalReturnAmount.toLocaleString('en-PK')}`,
      );
      setOpenReturnInvoice(foundReturn);
    }
  };

  const handleCompleteSale = (sale: SaleInvoice) => {
    const actor = currentUser;
    const effectiveDispatched = Boolean(sale.dispatched && canUserDispatch(actor));
    const nowDateTime = formatPKTDateTime();
    const committedSale: SaleInvoice = {
      ...sale,
      grandTotal: getSaleGrandTotal(sale),
      paidAmount: Math.max(0, Number(sale.paidAmount) || 0),
      dispatched: effectiveDispatched,
      stockDeducted: effectiveDispatched,
      ...(effectiveDispatched
        ? {
            dispatchedBy: actor?.name || 'Owner',
            dispatchedByEmail: actor?.email || OWNER_EMAIL,
            dispatchedAt: nowDateTime,
          }
        : {}),
    };

    updateDatabase((prev) => {
      // Only deduct stock if the invoice is immediately marked Dispatched by an authorized user
      const updatedInv = effectiveDispatched
        ? prev.inventory.map((it) => {
            const soldQty = committedSale.items
              .filter((l) => l.itemId === it.id)
              .reduce((sum, l) => sum + l.qty, 0);
            if (soldQty <= 0) return it;
            return {
              ...it,
              inHand: Math.max(0, Number((it.inHand - soldQty).toFixed(3))),
              updatedAt: formatDateDDMMYYYY(),
            };
          })
        : prev.inventory;

      const hasCustomer = prev.parties.some(
        (p) =>
          p.type === 'customer' &&
          p.name.trim().toLowerCase() === committedSale.customerName.trim().toLowerCase(),
      );
      const nextParties = hasCustomer
        ? prev.parties
        : [
            ...prev.parties,
            {
              id: `cust_${Date.now()}`,
              type: 'customer' as const,
              name: committedSale.customerName,
              phone: committedSale.customerPhone || '',
              city: committedSale.city,
              billingAddress: '',
              openingBalance: 0,
            },
          ];

      return {
        ...prev,
        inventory: updatedInv,
        sales: [committedSale, ...prev.sales],
        parties: nextParties,
      };
    }, `Sale created: ${committedSale.invoiceNo} (${committedSale.customerName}, Rs ${Math.round(getSaleGrandTotal(committedSale))}, ${effectiveDispatched ? 'Dispatched' : 'Not Dispatched — Stock Reserved'})`);
    setOpenInvoiceId(committedSale.id);
  };

  const handleDispatchInvoice = (invoiceId: string): { ok: boolean; error?: string } => {
    if (!currentUser) {
      return { ok: false, error: 'You must be logged in to dispatch invoices.' };
    }
    const target = db.sales.find((s) => s.id === invoiceId);
    const preview = applyDispatchInvoice(db, invoiceId, currentUser);
    if (!preview.ok) {
      return { ok: false, error: preview.error };
    }
    if (preview.alreadyDispatched) {
      return { ok: true };
    }
    updateDatabase((prev) => {
      const res = applyDispatchInvoice(prev, invoiceId, currentUser);
      return res.ok ? res.db : prev;
    }, `Invoice marked Dispatched (locked): ${target?.invoiceNo || invoiceId} by ${currentUser.name}`);
    return { ok: true };
  };

  const handleUpdateDeliveryDate = (
    invoiceId: string,
    deliveryDate: string,
  ): { ok: boolean; error?: string } => {
    if (!currentUser) return { ok: false, error: 'Not signed in.' };
    const target = db.sales.find((s) => s.id === invoiceId);
    const preview = applyUpdateInvoiceDeliveryDate(db, invoiceId, deliveryDate);
    if (!preview.ok) return { ok: false, error: preview.error };
    updateDatabase((prev) => {
      const res = applyUpdateInvoiceDeliveryDate(prev, invoiceId, deliveryDate);
      return res.ok ? res.db : prev;
    }, `Updated Delivery Date for ${target?.invoiceNo || invoiceId}: ${deliveryDate || 'cleared'}`);
    return { ok: true };
  };

  const handleCreateSaleReturn = (params: {
    invoiceId: string;
    items: { itemId: string; sku: string; qty: number }[];
    courierCharges?: number;
    reason?: string;
  }): { ok: boolean; error?: string; returnInvoice?: SaleReturnInvoice } => {
    if (!currentUser) {
      return { ok: false, error: 'You must be logged in to create a sale return.' };
    }
    const preview = applyCreateSaleReturn(db, {
      ...params,
      actor: currentUser,
    });
    if (!preview.ok || !preview.returnInvoice) {
      return { ok: false, error: preview.error || 'Could not create sale return.' };
    }
    const committedReturn = preview.returnInvoice;
    updateDatabase((prev) => {
      const res = applyCreateSaleReturn(prev, {
        ...params,
        actor: currentUser,
        existingReturnId: committedReturn.id,
      });
      return res.ok ? res.db : prev;
    }, `Sale Return created: ${committedReturn.returnNo} for ${committedReturn.originalInvoiceNo} (Rs ${committedReturn.totalReturnAmount})`);
    setOpenReturnInvoice(committedReturn);
    return { ok: true, returnInvoice: committedReturn };
  };

  const handleUpdateStaffPermissions = (
    staffId: string,
    updates: Partial<Pick<UserAccount['permissions'], 'canDispatch' | 'canCreateSaleReturn'>>,
  ) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    const target = db.users.find((u) => u.id === staffId);
    const summary = Object.entries(updates)
      .map(([k, v]) => `${k}=${v ? 'ON' : 'OFF'}`)
      .join(', ');
    updateDatabase((prev) => {
      const res = applyStaffPermissionUpdate(prev, currentUser, staffId, updates);
      return res.ok ? res.db : prev;
    }, `Updated permissions for ${target?.name || staffId}: ${summary}`);
  };

  const handleOpenSaleReturnSection = (invoiceNo?: string) => {
    setOpenInvoiceId(null);
    setSaleReturnPrefillInv(invoiceNo || '');
    handleNavigate('sale_return');
  };

  const handleOpenRozanaTab = (tab: RozanaTabId) => {
    setRozanaTab(tab);
    setRozanaViewMode('list');
    setActiveScreen('rozana_entry');
    pushHistoryEntry({ screen: 'rozana_entry', rozanaTab: tab, rozanaView: 'list' });
  };

  const handleChangeRozanaTab = (tab: RozanaTabId) => {
    setRozanaTab(tab);
    setRozanaViewMode('list');
    pushHistoryEntry({ screen: 'rozana_entry', rozanaTab: tab, rozanaView: 'list' });
  };

  const handleChangeRozanaViewMode = (mode: 'list' | 'add') => {
    setRozanaViewMode(mode);
    if (mode === 'add') {
      pushHistoryEntry({ screen: 'rozana_entry', rozanaTab, rozanaView: 'add' });
    } else {
      // Saving or clicking "Back to List" replaces/pops back to list cleanly
      const prev = navStackRef.current;
      if (prev.length > 1 && prev[prev.length - 1].rozanaView === 'add') {
        const next = prev.slice(0, -1);
        navStackRef.current = next;
        setNavStack(next);
      }
    }
  };

  // ---------------- Rozana Entry Handlers ----------------
  const handleAddCashSale = (entry: CashSaleEntry) => {
    updateDatabase((prev) => {
      const updatedInv = prev.inventory.map((it) => {
        if (it.id !== entry.itemId) return it;
        return {
          ...it,
          inHand: Math.max(0, Number((it.inHand - entry.qty).toFixed(3))),
          updatedAt: formatDateDDMMYYYY(),
        };
      });
      return {
        ...prev,
        inventory: updatedInv,
        cashSales: [entry, ...(prev.cashSales || [])],
      };
    }, `Cash sale added: ${entry.itemName} x ${entry.qty} — Rs ${entry.total} (${entry.method})`);
    syncRozanaEntryToFirestore({ ...entry, kind: 'cash_sale' }).catch(() => {});
  };

  const handleUpdateCashSale = (updated: CashSaleEntry) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    updateDatabase((prev) => {
      const old = (prev.cashSales || []).find((c) => c.id === updated.id);
      const updatedInv = prev.inventory.map((it) => {
        if (!old) return it;
        if (old.itemId === updated.itemId && it.id === updated.itemId) {
          const delta = updated.qty - old.qty;
          return {
            ...it,
            inHand: Math.max(0, Number((it.inHand - delta).toFixed(3))),
            updatedAt: formatDateDDMMYYYY(),
          };
        }
        if (it.id === old.itemId) {
          return {
            ...it,
            inHand: Number((it.inHand + old.qty).toFixed(3)),
            updatedAt: formatDateDDMMYYYY(),
          };
        }
        if (it.id === updated.itemId) {
          return {
            ...it,
            inHand: Math.max(0, Number((it.inHand - updated.qty).toFixed(3))),
            updatedAt: formatDateDDMMYYYY(),
          };
        }
        return it;
      });
      return {
        ...prev,
        inventory: updatedInv,
        cashSales: (prev.cashSales || []).map((c) => (c.id === updated.id ? updated : c)),
      };
    }, `Cash sale updated: ${updated.itemName} x ${updated.qty} — Rs ${updated.total} (${updated.method})`);
    syncRozanaEntryToFirestore({ ...updated, kind: 'cash_sale' }).catch(() => {});
  };

  const handleDeleteCashSale = (id: string) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    const target = (db.cashSales || []).find((c) => c.id === id);
    updateDatabase((prev) => {
      const old = (prev.cashSales || []).find((c) => c.id === id);
      const updatedInv = old
        ? prev.inventory.map((it) =>
            it.id === old.itemId
              ? {
                  ...it,
                  inHand: Number((it.inHand + old.qty).toFixed(3)),
                  updatedAt: formatDateDDMMYYYY(),
                }
              : it,
          )
        : prev.inventory;
      return {
        ...prev,
        inventory: updatedInv,
        cashSales: (prev.cashSales || []).filter((c) => c.id !== id),
      };
    }, `Cash sale deleted: ${target?.itemName || id} — Rs ${target?.total || 0}`);
    deleteRozanaEntryFromFirestore(id).catch(() => {});
  };

  const handleAddVendorPayment = (entry: VendorPaymentEntry) => {
    updateDatabase(
      (prev) => ({
        ...prev,
        vendorPayments: [entry, ...(prev.vendorPayments || [])],
      }),
      `Vendor payment added: ${entry.vendorName} — Rs ${entry.amount} (${entry.method})${entry.isAdvance ? ' [Advance]' : ''}`,
    );
    syncRozanaEntryToFirestore({ ...entry, kind: 'vendor_payment' }).catch(() => {});
  };

  const handleUpdateVendorPayment = (entry: VendorPaymentEntry) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    updateDatabase(
      (prev) => ({
        ...prev,
        vendorPayments: (prev.vendorPayments || []).map((v) =>
          v.id === entry.id ? entry : v,
        ),
      }),
      `Vendor payment updated: ${entry.vendorName} — Rs ${entry.amount} (${entry.method})`,
    );
    syncRozanaEntryToFirestore({ ...entry, kind: 'vendor_payment' }).catch(() => {});
  };

  const handleDeleteVendorPayment = (id: string) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    const target = (db.vendorPayments || []).find((v) => v.id === id);
    updateDatabase(
      (prev) => ({
        ...prev,
        vendorPayments: (prev.vendorPayments || []).filter((v) => v.id !== id),
      }),
      `Vendor payment deleted: ${target?.vendorName || id} — Rs ${target?.amount || 0}`,
    );
    deleteRozanaEntryFromFirestore(id).catch(() => {});
  };

  const handleAddExpense = (entry: LedgerEntry) => {
    updateDatabase(
      (prev) => ({
        ...prev,
        expenses: [entry, ...prev.expenses],
      }),
      `Expense added: ${entry.category || 'Other'} — ${entry.detail} (Rs ${entry.amount}, ${entry.paidBy})`,
    );
    syncRozanaEntryToFirestore(entry).catch(() => {});
  };

  const handleUpdateExpense = (entry: LedgerEntry) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    updateDatabase(
      (prev) => ({
        ...prev,
        expenses: prev.expenses.map((ex) => (ex.id === entry.id ? entry : ex)),
      }),
      `Expense updated: ${entry.category || 'Other'} — ${entry.detail} (Rs ${entry.amount})`,
    );
    syncRozanaEntryToFirestore(entry).catch(() => {});
  };

  const handleDeleteExpense = (id: string) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    const target = db.expenses.find((ex) => ex.id === id);
    updateDatabase(
      (prev) => ({
        ...prev,
        expenses: prev.expenses.filter((ex) => ex.id !== id),
      }),
      `Expense deleted: ${target?.category || ''} ${target?.detail || id} (Rs ${target?.amount || 0})`,
    );
    deleteRozanaEntryFromFirestore(id).catch(() => {});
  };

  const handleAddExpenseCategory = (category: string) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    const clean = category.trim();
    if (!clean) return;
    updateDatabase(
      (prev) => ({
        ...prev,
        masterData: {
          ...prev.masterData,
          expenseCategories: getExpenseCategories([
            ...(prev.masterData.expenseCategories || []),
            clean,
          ]),
        },
      }),
      `Added custom expense category: ${clean}`,
    );
  };

  const handleAddCustomerReceiving = (entry: CustomerReceivingEntry) => {
    updateDatabase(
      (prev) => ({
        ...prev,
        customerReceivings: [entry, ...(prev.customerReceivings || [])],
      }),
      `Customer receiving added: ${entry.customerName} — Rs ${entry.amount} (${entry.method})${entry.isAdvance ? ' [Advance]' : ''}`,
    );
    syncRozanaEntryToFirestore({ ...entry, kind: 'customer_receiving' }).catch(() => {});
  };

  const handleUpdateCustomerReceiving = (entry: CustomerReceivingEntry) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    updateDatabase(
      (prev) => ({
        ...prev,
        customerReceivings: (prev.customerReceivings || []).map((c) =>
          c.id === entry.id ? entry : c,
        ),
      }),
      `Customer receiving updated: ${entry.customerName} — Rs ${entry.amount} (${entry.method})`,
    );
    syncRozanaEntryToFirestore({ ...entry, kind: 'customer_receiving' }).catch(() => {});
  };

  const handleDeleteCustomerReceiving = (id: string) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    const target = (db.customerReceivings || []).find((c) => c.id === id);
    updateDatabase(
      (prev) => ({
        ...prev,
        customerReceivings: (prev.customerReceivings || []).filter((c) => c.id !== id),
      }),
      `Customer receiving deleted: ${target?.customerName || id} — Rs ${target?.amount || 0}`,
    );
    deleteRozanaEntryFromFirestore(id).catch(() => {});
  };

  // ---------------- Carry Invoice Handlers (Linked to Inventory + Ledger + Shipment) ----------------
  const handleAddCarryInvoice = (invoice: CarryInvoice) => {
    let syncedInvoice: CarryInvoice = invoice;
    updateDatabase((prev) => {
      const { inventory, deductedItems } = deductInventoryForCarryInvoice(prev.inventory, invoice);
      syncedInvoice =
        deductedItems.length > 0
          ? { ...invoice, stockDeducted: true, deductedItems }
          : invoice;
      return {
        ...prev,
        inventory,
        carryInvoices: [syncedInvoice, ...(prev.carryInvoices || [])],
      };
    }, `Carry Invoice created: ${invoice.invoiceNo} (${invoice.customerName}, ${invoice.via}, Rs ${invoice.amount})`);
    syncRozanaEntryToFirestore({ ...syncedInvoice, kind: 'carry_invoice' }).catch(() => {});
  };

  const handleUpdateCarryInvoice = (invoice: CarryInvoice) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    let syncedInvoice: CarryInvoice = invoice;
    updateDatabase((prev) => {
      const oldInv = (prev.carryInvoices || []).find((ci) => ci.id === invoice.id);
      const restoredInv = restoreInventoryForCarryInvoice(prev.inventory, oldInv);
      const freshForDeduct: CarryInvoice = {
        ...invoice,
        stockDeducted: false,
        deductedItems: undefined,
      };
      const { inventory, deductedItems } = deductInventoryForCarryInvoice(
        restoredInv,
        freshForDeduct,
      );
      syncedInvoice =
        deductedItems.length > 0
          ? { ...invoice, stockDeducted: true, deductedItems }
          : { ...invoice, stockDeducted: false, deductedItems: undefined };
      return {
        ...prev,
        inventory,
        carryInvoices: (prev.carryInvoices || []).map((ci) =>
          ci.id === invoice.id ? syncedInvoice : ci,
        ),
      };
    }, `Carry Invoice updated: ${invoice.invoiceNo} (${invoice.customerName}, Rs ${invoice.amount})`);
    syncRozanaEntryToFirestore({ ...syncedInvoice, kind: 'carry_invoice' }).catch(() => {});
  };

  const handleAddCostAuditRecord = (record: CostAuditRecord) => {
    updateDatabase(
      (prev) => ({
        ...prev,
        costAuditHistory: [record, ...(prev.costAuditHistory || [])],
      }),
      `Cost Audit saved: ${record.sku} (${record.itemName}) — Rs ${record.costPerGramPkr.toFixed(2)} / Gram`,
    );
    syncCostAuditToFirestore(record).catch(() => {});
  };

  // ---------------- Goods Return (GR), Damage (DMG), Stock Adjustment (ADJ) & Cancel Sale Return ----------------
  const handleCreateGoodsReturn = (params: {
    vendorId: string;
    vendorName: string;
    date: string;
    batch: string;
    itemId: string;
    qty: number;
    reason: string;
  }) => {
    if (!currentUser) return { ok: false, error: 'Please log in first.' };
    const result = applyCreateGoodsReturn(db, currentUser, params);
    if (!result.ok || !result.record) return { ok: false, error: result.error };
    const rec = result.record;
    const updatedItem = result.db.inventory.find((i) => i.id === rec.itemId);
    updateDatabase(
      () => result.db,
      `Goods Return ${rec.returnNo}: ${rec.sku} (${rec.itemName}) Qty ${rec.qty} @ ${rec.rateRmb.toFixed(6)} RMB — ${rec.vendorName}`,
    );
    syncGoodsReturnToFirestore(rec).catch(() => {});
    if (updatedItem) syncInventoryItemToFirestore(updatedItem).catch(() => {});
    return { ok: true, record: rec };
  };

  const handleCancelGoodsReturn = (returnId: string) => {
    if (!currentUser || (currentUser.role !== 'Owner' && !currentUser.permissions.canDelete)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const result = applyCancelGoodsReturn(db, returnId);
    if (!result.ok || !result.removed) return { ok: false, error: result.error };
    const rem = result.removed;
    const updatedItem = result.db.inventory.find((i) => i.id === rem.itemId);
    updateDatabase(
      () => result.db,
      `Goods Return ${rem.returnNo} cancelled — restored ${rem.qty} ${rem.unit} of ${rem.sku} (${rem.itemName})`,
    );
    deleteRozanaEntryFromFirestore(rem.id).catch(() => {});
    if (updatedItem) syncInventoryItemToFirestore(updatedItem).catch(() => {});
    return { ok: true };
  };

  const handleCreateDamageEntry = (params: {
    date: string;
    batch: string;
    itemId: string;
    qty: number;
    reason: string;
  }) => {
    if (!currentUser) return { ok: false, error: 'Please log in first.' };
    const result = applyCreateDamageEntry(db, currentUser, params);
    if (!result.ok || !result.record) return { ok: false, error: result.error };
    const rec = result.record;
    const updatedItem = result.db.inventory.find((i) => i.id === rec.itemId);
    updateDatabase(
      () => result.db,
      `Damage ${rec.damageNo}: ${rec.sku} (${rec.itemName}) Qty ${rec.qty} — ${rec.reason || 'Toot Phoot'}`,
    );
    syncDamageEntryToFirestore(rec).catch(() => {});
    if (updatedItem) syncInventoryItemToFirestore(updatedItem).catch(() => {});
    return { ok: true, record: rec };
  };

  const handleCancelDamageEntry = (damageId: string) => {
    if (!currentUser || (currentUser.role !== 'Owner' && !currentUser.permissions.canDelete)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const result = applyCancelDamageEntry(db, damageId);
    if (!result.ok || !result.removed) return { ok: false, error: result.error };
    const rem = result.removed;
    const updatedItem = result.db.inventory.find((i) => i.id === rem.itemId);
    updateDatabase(
      () => result.db,
      `Damage ${rem.damageNo} cancelled — restored ${rem.qty} ${rem.unit} of ${rem.sku} (${rem.itemName})`,
    );
    deleteRozanaEntryFromFirestore(rem.id).catch(() => {});
    if (updatedItem) syncInventoryItemToFirestore(updatedItem).catch(() => {});
    return { ok: true };
  };

  const handleCreateStockAdjustment = (params: {
    date: string;
    batch: string;
    itemId: string;
    direction: 'increase' | 'decrease';
    qty: number;
    reason: string;
  }) => {
    if (!currentUser) return { ok: false, error: 'Please log in first.' };
    const result = applyCreateStockAdjustment(db, currentUser, params);
    if (!result.ok || !result.record) return { ok: false, error: result.error };
    const rec = result.record;
    const updatedItem = result.db.inventory.find((i) => i.id === rec.itemId);
    updateDatabase(
      () => result.db,
      `Stock Adjustment ${rec.adjNo}: ${rec.sku} (${rec.itemName}) ${rec.direction === 'increase' ? '+' : '-'}${rec.qty} (${rec.previousQty} → ${rec.newQty})`,
    );
    syncStockAdjustmentToFirestore(rec).catch(() => {});
    if (updatedItem) syncInventoryItemToFirestore(updatedItem).catch(() => {});
    return { ok: true, record: rec };
  };

  const handleCancelStockAdjustment = (adjId: string) => {
    if (!currentUser || (currentUser.role !== 'Owner' && !currentUser.permissions.canDelete)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const result = applyCancelStockAdjustment(db, adjId);
    if (!result.ok || !result.removed) return { ok: false, error: result.error };
    const rem = result.removed;
    const updatedItem = result.db.inventory.find((i) => i.id === rem.itemId);
    updateDatabase(
      () => result.db,
      `Stock Adjustment ${rem.adjNo} cancelled — reversed ${rem.direction === 'increase' ? '+' : '-'}${rem.qty} of ${rem.sku}`,
    );
    deleteRozanaEntryFromFirestore(rem.id).catch(() => {});
    if (updatedItem) syncInventoryItemToFirestore(updatedItem).catch(() => {});
    return { ok: true };
  };

  const handleCancelSaleReturn = (returnId: string) => {
    if (!currentUser || (currentUser.role !== 'Owner' && !currentUser.permissions.canDelete)) {
      return { ok: false, error: 'Permission denied.' };
    }
    const result = applyCancelCustomerSaleReturn(db, returnId);
    if (!result.ok || !result.cancelled) return { ok: false, error: result.error };
    const sr = result.cancelled;
    const updatedSale = result.db.sales.find((s) => s.id === sr.originalInvoiceId);
    const touchedIds = new Set(sr.items.map((li) => li.itemId));
    const touchedSkus = new Set(sr.items.map((li) => li.sku));
    const updatedItems = result.db.inventory.filter(
      (it) => touchedIds.has(it.id) || (it.sku && touchedSkus.has(it.sku)),
    );
    updateDatabase(
      () => result.db,
      `Customer Sale Return ${sr.returnNo} cancelled (Ref ${sr.originalInvoiceNo}, ${sr.customerName}) — stock & balance reversed`,
    );
    syncCancelledSaleReturnToFirestore(sr.id).catch(() => {});
    if (updatedSale) syncSaleInvoiceToFirestore(updatedSale).catch(() => {});
    updatedItems.forEach((it) => syncInventoryItemToFirestore(it).catch(() => {}));
    return { ok: true };
  };

  const handleDeleteCarryInvoice = (id: string) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    const target = (db.carryInvoices || []).find((ci) => ci.id === id);
    updateDatabase(
      (prev) => {
        const oldInv = (prev.carryInvoices || []).find((ci) => ci.id === id);
        return {
          ...prev,
          inventory: restoreInventoryForCarryInvoice(prev.inventory, oldInv),
          carryInvoices: (prev.carryInvoices || []).filter((ci) => ci.id !== id),
        };
      },
      `Carry Invoice deleted: ${target?.invoiceNo || id} (${target?.customerName || ''})`,
    );
    deleteRozanaEntryFromFirestore(id).catch(() => {});
  };

  const handleSaveCashOpening = (opening: CashOpeningBalance) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    updateDatabase(
      (prev) => ({
        ...prev,
        cashOpening: opening,
      }),
      `Updated Cash Opening Balance: Rs ${opening.amount} (Date: ${opening.date})`,
    );
    syncCashOpeningToFirestore(opening).catch(() => {});
  };

  const handleSavePaymentAccount = (account: PaymentAccount) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    updateDatabase((prev) => {
      const existing = prev.paymentAccounts || [];
      const exists = existing.some((a) => a.id === account.id);
      return {
        ...prev,
        paymentAccounts: exists
          ? existing.map((a) => (a.id === account.id ? account : a))
          : [...existing, account],
      };
    }, `Saved ${account.type} account: ${account.name && account.title && account.name !== account.title ? `${account.name} - ${account.title}` : account.name || account.title} (Opening Rs ${account.openingBalance})`);
    syncPaymentAccountToFirestore(account).catch(() => {});
  };

  const handleDeletePaymentAccount = (accountId: string) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    const target = (db.paymentAccounts || []).find((a) => a.id === accountId);
    updateDatabase(
      (prev) => ({
        ...prev,
        paymentAccounts: (prev.paymentAccounts || []).filter((a) => a.id !== accountId),
      }),
      `Deleted ${target?.type || 'payment'} account: ${target?.name || target?.title || accountId}`,
    );
    deletePaymentAccountFromFirestore(accountId).catch(() => {});
  };

  const handleAddCustomer = (customer: PartyRecord) => {
    updateDatabase(
      (prev) => ({
        ...prev,
        parties: [customer, ...prev.parties],
      }),
      `Added new customer: ${customer.name} (${customer.phone || 'No phone'})`,
    );
  };

  const handleResetCompanyData = async () => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    await clearWorkspaceDataInFirestore().catch(() => {});
    const today = formatDateDDMMYYYY();
    updateDatabase(
      (prev) => ({
        ...prev,
        cashOpening: { amount: 0, date: today, updatedAt: new Date().toISOString() },
        paymentAccounts: [],
        inventory: [],
        sales: [],
        saleReturns: [],
        purchases: [],
        shipments: [],
        parties: [],
        expenses: [],
        carries: [],
        vendorPayments: [],
        customerReceivings: [],
        cashSales: [],
        carryInvoices: [],
        tasks: [],
        chatMessages: [],
        onlineState: {
          ...prev.onlineState,
          orders: [],
        },
      }),
      'Company business data reset to zero (login accounts preserved, emergency backup saved)',
    );
    setActiveScreen('dashboard');
  };

  const handleAddConsignmentService = (service: ConsignmentService) => {
    updateDatabase((prev) => {
      const existing = prev.consignmentServices || [];
      if (existing.some((s) => s.name.trim().toLowerCase() === service.name.trim().toLowerCase())) {
        return prev;
      }
      return {
        ...prev,
        consignmentServices: [...existing, service],
      };
    }, `Added consignment service: ${service.name} (UAN: ${service.uanNumber || '—'})`);
    syncConsignmentServiceToFirestore(service).catch(() => {});
  };

  const handleAddMasterAttribute = (
    field: 'sizes' | 'colours' | 'shapes',
    rawValue: string,
  ) => {
    const clean = rawValue.trim();
    if (!clean) return;
    updateDatabase((prev) => {
      const existing = prev.masterData[field] || [];
      if (existing.some((v) => v.trim().toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      return {
        ...prev,
        masterData: {
          ...prev.masterData,
          [field]: [...existing, clean],
        },
      };
    }, `Added new ${field.slice(0, -1)}: ${clean}`);
    syncItemAttributeToFirestore(field, clean).catch(() => {});
  };

  const handleAddCategory = (rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
    updateDatabase((prev) => {
      const existing = prev.masterData.categories || [];
      if (existing.some((c) => c.trim().toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      return {
        ...prev,
        masterData: {
          ...prev.masterData,
          categories: [...existing, clean],
        },
      };
    }, `Added new category: ${clean}`);
  };

  const handleAddSubCategory = (parentCategory: string, rawName: string) => {
    const parent = parentCategory.trim();
    const clean = rawName.trim();
    if (!parent || !clean) return;
    updateDatabase((prev) => {
      const existing = prev.masterData.subCategories || [];
      const dup = existing.some(
        (sc) =>
          sc.category.trim().toLowerCase() === parent.toLowerCase() &&
          sc.name.trim().toLowerCase() === clean.toLowerCase(),
      );
      if (dup) return prev;
      return {
        ...prev,
        masterData: {
          ...prev.masterData,
          subCategories: [
            ...existing,
            { id: `sub_${Date.now()}`, name: clean, category: parent },
          ],
        },
      };
    }, `Added new sub-category: ${clean} (${parent})`);
  };

  const handleEmergencyResetAll = async () => {
    await clearWorkspaceDataInFirestore().catch(() => {});
    const today = formatDateDDMMYYYY();
    updateDatabase(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          logoUrl: undefined,
          ownerMobile: '',
          ptclNumber: '',
          assignedPersonNumber: '',
          ntnGst: '',
        },
        cashOpening: { amount: 0, date: today, updatedAt: new Date().toISOString() },
        paymentAccounts: [],
        consignmentServices: [],
        inventory: [],
        sales: [],
        saleReturns: [],
        purchases: [],
        shipments: [],
        parties: [],
        expenses: [],
        carries: [],
        vendorPayments: [],
        customerReceivings: [],
        cashSales: [],
        carryInvoices: [],
        tasks: [],
        chatMessages: [],
        onlineState: {
          ...prev.onlineState,
          orders: [],
        },
      }),
      `Emergency Backup emailed to ${currentUser?.email || 'user'} and company workspace reset`,
    );
    setActiveScreen('dashboard');
  };

  const handleDownloadFullExcel = async () => {
    if (!isAuthorizedExcelUser(currentUser?.email)) {
      setExcelErrorBanner(getUnauthorizedExcelMessage(language));
      return;
    }
    const res = await downloadFullSoftwareExcel(db, language, currentUser!.email);
    if (!res.ok) {
      setExcelErrorBanner(res.error || getUnauthorizedExcelMessage(language));
      return;
    }
    setExcelErrorBanner('');
    updateDatabase((prev) => prev, 'Downloaded Excel Workbook');
  };

  const handleCommitExcelImport = async (params: {
    parsed: ExcelImportParseResult;
    mode: ExcelImportMode;
    mergeExisting: boolean;
  }): Promise<ApplyExcelImportResult> => {
    const res = applyExcelImport({
      db,
      parsed: params.parsed,
      mode: params.mode,
      mergeExisting: params.mergeExisting,
      currentUser: currentUser!,
    });
    if (!res.ok) return res;

    updateDatabase(
      () => res.nextDb,
      `Excel Import (${res.batch.mode === 'opening_stock' ? 'Opening Stock' : 'Purchase'}): ${res.summary.importedCount} rows from ${res.batch.fileName}`,
    );

    await Promise.all([
      syncExcelImportBatchToFirestore(res.batch).catch(() => {}),
      res.createdItems.length > 0
        ? syncItemsInChunks(res.createdItems, syncInventoryItemToFirestore, 20).catch(() => {})
        : Promise.resolve(),
      res.updatedItems.length > 0
        ? syncItemsInChunks(res.updatedItems, syncInventoryItemToFirestore, 20).catch(() => {})
        : Promise.resolve(),
      res.createdPurchases.length > 0
        ? syncItemsInChunks(res.createdPurchases, syncPurchaseToFirestore, 20).catch(() => {})
        : Promise.resolve(),
      res.createdVendors.length > 0
        ? syncItemsInChunks(res.createdVendors, syncPartyToFirestore, 20).catch(() => {})
        : Promise.resolve(),
    ]);
    return res;
  };

  const handleUndoExcelImportBatch = async (
    batchId: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = undoExcelImportBatch(db, batchId);
    if (!res.ok) return { ok: false, error: res.error };

    updateDatabase(() => res.nextDb, `Undo Excel Import batch: ${batchId}`);

    await Promise.all([
      res.updatedBatch
        ? syncExcelImportBatchToFirestore(res.updatedBatch).catch(() => {})
        : Promise.resolve(),
      res.restoredItems.length > 0
        ? syncItemsInChunks(res.restoredItems, syncInventoryItemToFirestore, 20).catch(() => {})
        : Promise.resolve(),
      ...res.deletedItemIds.map((id) => deleteInventoryItemFromFirestore(id).catch(() => {})),
      ...res.deletedPurchaseIds.map((id) => deletePurchaseFromFirestore(id).catch(() => {})),
    ]);
    return { ok: true };
  };

  const handleCreateInvoiceFromOnlineOrder = (order: OnlineOrder) => {
    if (order.linkedInvoiceNo) {
      handleOpenInvoiceByNumber(order.linkedInvoiceNo);
      return;
    }
    const invoiceNo = generateNextInvoiceNo(db.sales);
    const today = formatDateDDMMYYYY();
    const newSale: SaleInvoice = {
      id: `sale_${Date.now()}`,
      invoiceNo,
      date: today,
      customerName: order.customerName,
      city: order.city,
      shippingAddress: '',
      consignmentNo: '',
      expectedDelivery: '',
      items: [
        {
          itemId: 'online_order_item',
          sku: order.orderId,
          detail: `[${order.platform.toUpperCase()}] ${order.itemDetail}`,
          qty: 1,
          unit: 'Order',
          basePricePkr: order.amount,
          ratePkr: order.amount,
          amountPkr: order.amount,
          costPkrAtSale: 0,
        },
      ],
      subtotal: order.amount,
      courierCharges: 0,
      grandTotal: order.amount,
      paidAmount: 0,
      paymentMethod: 'Bank',
      dispatched: false,
      returned: false,
      createdBy: currentUser?.name || 'Owner',
      updatedAt: today,
    };

    updateDatabase(
      (prev) => ({
        ...prev,
        sales: [newSale, ...prev.sales],
        onlineState: {
          ...prev.onlineState,
          orders: prev.onlineState.orders.map((o) =>
            o.id === order.id ? { ...o, linkedInvoiceNo: invoiceNo } : o,
          ),
        },
      }),
      `Online order ${order.orderId} (${order.platform}) converted to invoice ${invoiceNo}`,
    );
    setOpenInvoiceId(newSale.id);
  };

  // Hard gate: block both the old app AND login form until the latest update finishes loading
  if (updateAvailableVersion) {
    return (
      <UIPreferencesProvider value={uiContextValue}>
        <NewUpdateGate
          remoteVersion={updateAvailableVersion}
          language={language}
          updating={updateInProgress}
          onUpdateNow={executeSafeAppUpdate}
        />
      </UIPreferencesProvider>
    );
  }

  if (!currentUser) {
    return (
      <UIPreferencesProvider value={uiContextValue}>
        <LoginScreen
          companySettings={db.settings}
          fontSize={fontSize}
          language={language}
          theme={theme}
          onFontSizeChange={handleFontSizeChange}
          onLanguageChange={handleLanguageChange}
          onToggleTheme={handleToggleTheme}
          onEmailLogin={handleEmailLogin}
          onGoogleLogin={handleGoogleLogin}
          onResetOwnerPasswordRequest={handleResetPassword}
          ownerHasPassword={Boolean(ownerUser?.passwordHash)}
          firebaseReady={isFirebaseConfigured}
          idleLogoutNotice={idleLogoutNotice}
          onDismissIdleNotice={() => setIdleLogoutNotice(false)}
          updatedVersionNotice={updatedVersionNotice}
          onDismissUpdatedNotice={() => setUpdatedVersionNotice(null)}
        />
        <OfflineIndicator />
      </UIPreferencesProvider>
    );
  }

  // Hard Lock Screen when Trial / Subscription expired or Company blocked (NEVER locks owner ahmer.iqbal.khan@gmail.com)
  if (subscriptionEval.isLocked) {
    return (
      <UIPreferencesProvider value={uiContextValue}>
        <SubscriptionScreen
          evaluation={subscriptionEval}
          record={subscriptionRecord}
          pricing={subscriptionPricing}
          companyName={db.settings.companyName || currentUser.name}
          userEmail={currentUser.email}
          isLockedMode
          onRequestPlan={handleRequestSubscriptionPlan}
          onRefreshStatus={() => refreshSubscriptionState(false)}
          onLogout={handleLogout}
        />
      </UIPreferencesProvider>
    );
  }

  return (
    <UIPreferencesProvider value={uiContextValue}>
      <AppShell
        companySettings={db.settings}
        currentUser={currentUser}
        activeScreen={activeScreen}
        onlineActive={db.onlineState.active}
        fontSize={fontSize}
        language={language}
        theme={theme}
        trialBanner={
          subscriptionEval.showTrialBanner
            ? {
                text: subscriptionEval.bannerText,
                urgent: subscriptionEval.showReminder,
                onSubscribe: () => handleNavigate('subscription'),
              }
            : null
        }
        liveSyncStatus={liveSyncStatus}
        onFontSizeChange={handleFontSizeChange}
        onLanguageChange={handleLanguageChange}
        onToggleTheme={handleToggleTheme}
        onNavigate={handleNavigate}
        onGoBack={handleGoBack}
        onOpenAutoResolve={() => setShowAutoResolve(true)}
        onOpenManual={() => setShowManual(true)}
        onOpenThemeSettings={() => {
          setSettingsInitialTab('appearance');
          handleNavigate('settings');
        }}
        onLogout={handleLogout}
      >
        {remoteUpdateNotice && (
          <div
            role="status"
            data-testid="remote-update-notice"
            className="no-print mb-3 flex items-center justify-between gap-3 rounded-lg border border-emerald-400/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-100"
          >
            <span>
              <strong>{remoteUpdateNotice.lastModifiedBy}</strong> ne{' '}
              <strong>{remoteUpdateNotice.label}</strong> abhi update kiya ({remoteUpdateNotice.lastModifiedAt})
            </span>
            <button
              type="button"
              onClick={() => setRemoteUpdateNotice(null)}
              className="rounded border border-emerald-400/40 px-2 py-0.5 text-[10px] text-emerald-100"
            >
              {uiContextValue.t.close}
            </button>
          </div>
        )}
        {excelErrorBanner && (
          <div
            role="alert"
            className="no-print mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-500/50 bg-rose-950/60 px-4 py-3 text-xs sm:text-sm text-rose-100"
          >
            <span className="font-semibold">{excelErrorBanner}</span>
            <button
              type="button"
              onClick={() => setExcelErrorBanner('')}
              className="rounded border border-rose-400/40 px-2.5 py-1 text-xs text-rose-100"
            >
              {uiContextValue.t.close}
            </button>
          </div>
        )}

        {qrBanner && (
          <div className="no-print mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37] bg-[#13233F] px-4 py-3 text-xs sm:text-sm text-[#F5E6B3]">
            <span className="font-semibold">{qrBanner}</span>
            <button
              type="button"
              onClick={() => setQrBanner('')}
              className="rounded border border-[#243B61] px-2.5 py-1 text-xs text-slate-200"
            >
              Dismiss
            </button>
          </div>
        )}

        {isNaGemsOwnerWorkspace && naGemsVendorReview.length > 0 && (
          <div className="no-print mb-4 rounded-xl border border-amber-400/70 bg-[#1A2236] p-4 text-xs sm:text-sm text-amber-100 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-bold text-amber-300">
                  N.A Gems Batch Vendor Tasdeeq Panel
                </p>
                <p className="text-xs text-slate-300 mt-0.5">
                  System naya vendor khud nahi banata aur ghalti se link nahi karta. Neeche button par 1 click kar ke sahi maujooda vendor chun lein:
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  naGemsVendorReview.forEach((r) => naGemsVendorDismissedRef.current.add(r.batch));
                  setNaGemsVendorReview([]);
                }}
                className="rounded border border-amber-400/40 px-2.5 py-1 text-xs text-amber-200 hover:bg-amber-400/10"
              >
                Baad me
              </button>
            </div>
            <div className="space-y-2.5">
              {naGemsVendorReview.map((item) => (
                <div
                  key={item.batch}
                  className="rounded-lg border border-[#243B61] bg-[#0F172A] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      Batch <span className="text-[#D4AF37]">{item.batch}</span> →{' '}
                      <span className="text-amber-300">{item.targetName}</span>
                      {typeof item.totalPurchaseCount === 'number' && (
                        <span className="ml-2 text-xs font-normal text-slate-300">
                          ({item.unlinkedInventoryCount ?? 0}/{item.totalInventoryCount ?? 0} inventory,{' '}
                          {item.unlinkedPurchaseCount ?? 0}/{item.totalPurchaseCount} purchases baqi)
                        </span>
                      )}
                    </span>
                    <span className="rounded px-2 py-0.5 text-[11px] font-semibold bg-amber-500/20 text-amber-200">
                      {item.status === 'ambiguous'
                        ? `${item.candidates.length} duplicate naam`
                        : item.status === 'similar'
                        ? 'Milta-julta naam / Party mila'
                        : 'Vendor list me nahi mila'}
                    </span>
                  </div>
                  {item.note && (
                    <p className="text-[11px] font-semibold text-amber-200">{item.note}</p>
                  )}
                  {item.candidates.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {item.candidates.map((cand) => {
                        const btnKey = `${item.batch}:${cand.id}`;
                        const busy = linkingBatchVendor === btnKey;
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            disabled={Boolean(linkingBatchVendor)}
                            onClick={async () => {
                              if (!isNaGemsOwnerWorkspace) return;
                              setLinkingBatchVendor(btnKey);
                              try {
                                const res = linkNaGemsBatchToVendor(db, item.batch, cand, true);
                                updateDatabase(
                                  () => res.db,
                                  `N.A Gems Batch ${item.batch} manually linked to existing ${cand.type}: ${cand.name} (${res.linkedInventoryCount} items, ${res.linkedPurchaseCount} purchases)`,
                                );
                                await Promise.all([
                                  syncItemsInChunks(res.updatedInventory, syncInventoryItemToFirestore, 20),
                                  syncItemsInChunks(res.updatedPurchases, syncPurchaseToFirestore, 20),
                                ]);
                                naGemsVendorDismissedRef.current.add(item.batch);
                                setNaGemsVendorReview((prev) =>
                                  prev.filter((r) => r.batch !== item.batch),
                                );
                                setQrBanner(
                                  `Batch ${item.batch} linked to ${cand.name} (${res.linkedInventoryCount} items, ${res.linkedPurchaseCount} purchases) • Balance: PKR ${res.vendorBalancePkr.toLocaleString('en-US')} / ${formatRmbAmount(res.vendorPurchaseRmb)}.`,
                                );
                              } finally {
                                setLinkingBatchVendor('');
                              }
                            }}
                            className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60"
                          >
                            {busy
                              ? 'Linking...'
                              : `Link to: ${cand.name} (${cand.type === 'vendor' ? 'Vendor' : 'Customer'})`}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-300">
                      Parties / Vendors me <span className="font-semibold text-white">{item.targetName}</span> is naam se nahi mila. Vendors screen par ja kar naam check karein (system khud duplicate vendor nahi banata).
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeScreen === 'dashboard' && !db.settings.companyName.trim() && (
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/60 bg-[#13233F] px-4 py-3 text-xs sm:text-sm text-[#F5E6B3]">
            <span className="font-semibold">
              {language === 'ur'
                ? 'اپنی کمپنی پروفائل مکمل کریں — Settings میں جا کر اپنا نام، لوگو، پتہ، فون، ای میل اور NTN شامل کریں۔'
                : 'Welcome! Complete your Company Profile — add your Company Name, Logo, Address, Phone, Email & NTN in Settings.'}
            </span>
            <button
              type="button"
              onClick={() => handleNavigate('settings')}
              className="rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e]"
            >
              {language === 'ur' ? 'سیٹنگز کھولیں' : 'Open Settings'}
            </button>
          </div>
        )}

        {activeScreen === 'dashboard' && (
          <DashboardScreen
            db={db}
            currentUser={currentUser}
            workspaceId={getActiveWorkspaceId()}
            isNaGemsWorkspace={isNaGemsOwnerWorkspace}
            onNavigate={handleNavigate}
            onOpenRozanaTab={handleOpenRozanaTab}
            onOpenInvoiceByNumber={handleOpenInvoiceByNumber}
            onDownloadFullExcel={handleDownloadFullExcel}
            onAddTask={(title) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  tasks: [
                    {
                      id: `task_${Date.now()}`,
                      title,
                      done: false,
                      createdAt: formatPKTDateTime(),
                    },
                    ...prev.tasks,
                  ],
                }),
                `Added task: ${title}`,
              )
            }
            onToggleTask={(id) =>
              updateDatabase((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
              }))
            }
            onDeleteTask={(id) =>
              updateDatabase((prev) => ({
                ...prev,
                tasks: prev.tasks.filter((t) => t.id !== id),
              }))
            }
          />
        )}

        {activeScreen === 'rozana_entry' && (
          <RozanaEntryScreen
            db={db}
            currentUser={currentUser}
            initialTab={rozanaTab}
            activeTabOverride={rozanaTab}
            viewModeOverride={rozanaViewMode}
            onChangeTab={handleChangeRozanaTab}
            onChangeViewMode={handleChangeRozanaViewMode}
            onAddCashSale={handleAddCashSale}
            onUpdateCashSale={handleUpdateCashSale}
            onDeleteCashSale={handleDeleteCashSale}
            onAddVendorPayment={handleAddVendorPayment}
            onUpdateVendorPayment={handleUpdateVendorPayment}
            onDeleteVendorPayment={handleDeleteVendorPayment}
            onAddExpense={handleAddExpense}
            onUpdateExpense={handleUpdateExpense}
            onDeleteExpense={handleDeleteExpense}
            onAddExpenseCategory={handleAddExpenseCategory}
            onAddCustomerReceiving={handleAddCustomerReceiving}
            onUpdateCustomerReceiving={handleUpdateCustomerReceiving}
            onDeleteCustomerReceiving={handleDeleteCustomerReceiving}
            onSaveCashOpening={handleSaveCashOpening}
            onSavePaymentAccount={handleSavePaymentAccount}
            onDeletePaymentAccount={handleDeletePaymentAccount}
          />
        )}

        {activeScreen === 'carry_invoice' && (
          <CarryInvoiceScreen
            db={db}
            currentUser={currentUser}
            onAddCarryInvoice={handleAddCarryInvoice}
            onUpdateCarryInvoice={handleUpdateCarryInvoice}
            onDeleteCarryInvoice={handleDeleteCarryInvoice}
            onAddCustomer={handleAddCustomer}
            onAddConsignmentService={handleAddConsignmentService}
          />
        )}

        {activeScreen === 'invoice_panel' && (
          <InvoicePanelScreen
            db={db}
            onOpenSaleInvoice={(inv) => setOpenInvoiceId(inv.id)}
            onOpenSaleReturnInvoice={(sr) => setOpenReturnInvoice(sr)}
            initialOpenCarryInvoiceNo={pendingCarryInvoiceNo}
            onClearInitialCarryInvoice={() => setPendingCarryInvoiceNo(null)}
          />
        )}

        {activeScreen === 'sale' && (
          <SaleScreen
            db={db}
            currentUser={currentUser}
            onCompleteSale={handleCompleteSale}
            onOpenInvoice={(inv) => setOpenInvoiceId(inv.id)}
            onOpenSaleReturnSection={handleOpenSaleReturnSection}
          />
        )}

        {activeScreen === 'sale_return' && (
          <SaleReturnScreen
            key={saleReturnPrefillInv || 'sr_default'}
            db={db}
            currentUser={currentUser}
            initialInvoiceNo={saleReturnPrefillInv}
            onCreateSaleReturn={handleCreateSaleReturn}
            onCancelSaleReturn={handleCancelSaleReturn}
            onOpenReturnInvoice={(sr) => setOpenReturnInvoice(sr)}
            onOpenSaleInvoice={(inv) => setOpenInvoiceId(inv.id)}
          />
        )}

        {activeScreen === 'purchase' && (
          <PurchaseScreen
            db={db}
            currentUser={currentUser}
            onAddPurchase={async (purchase, inventoryItem, costAuditRecord, options) => {
              const isMerge = options?.mode === 'merge_existing';
              const newVendorId = purchase.vendorId || `vend_${Date.now()}`;
              let createdVendor: PartyRecord | undefined;
              let finalPurchase = purchase;
              updateDatabase((prev) => {
                const matchedVendor =
                  (purchase.vendorId &&
                    prev.parties.find((p) => p.type === 'vendor' && p.id === purchase.vendorId)) ||
                  prev.parties.find(
                    (p) =>
                      p.type === 'vendor' &&
                      p.name.trim().toLowerCase() === purchase.supplier.trim().toLowerCase(),
                  );
                if (!matchedVendor && purchase.supplier.trim()) {
                  createdVendor = {
                    id: newVendorId,
                    type: 'vendor',
                    name: purchase.supplier.trim(),
                    phone: '',
                    city: '',
                    openingBalance: 0,
                  };
                  finalPurchase = { ...purchase, vendorId: createdVendor.id, supplier: createdVendor.name };
                } else if (matchedVendor) {
                  finalPurchase = { ...purchase, vendorId: matchedVendor.id, supplier: matchedVendor.name };
                }
                const newNum = extractSkuNumber(inventoryItem.sku, NA_GEMS_SKU_PREFIX);
                const nextLastSku = Math.max(Number(prev.masterData.lastSkuNumber) || 0, newNum);
                const nextInventory = isMerge
                  ? prev.inventory.map((i) => (i.id === inventoryItem.id ? inventoryItem : i))
                  : [inventoryItem, ...prev.inventory];
                return {
                  ...prev,
                  masterData: {
                    ...prev.masterData,
                    lastSkuNumber: nextLastSku > 0 ? nextLastSku : prev.masterData.lastSkuNumber,
                  },
                  purchases: [finalPurchase, ...prev.purchases],
                  inventory: nextInventory,
                  costAuditHistory: costAuditRecord
                    ? [costAuditRecord, ...(prev.costAuditHistory || [])]
                    : prev.costAuditHistory || [],
                  parties: createdVendor ? [...prev.parties, createdVendor] : prev.parties,
                };
              }, isMerge
                ? `Purchase merged into existing SKU: ${purchase.sku} (${purchase.name}, +${purchase.qty})`
                : `Purchase saved: ${purchase.sku} (${purchase.name}, Qty ${purchase.qty}, Vendor: ${purchase.supplier})`);
              await Promise.all([
                syncInventoryItemToFirestore(inventoryItem).catch(() => {}),
                syncPurchaseToFirestore(finalPurchase).catch(() => {}),
                createdVendor ? syncPartyToFirestore(createdVendor).catch(() => {}) : Promise.resolve(),
                costAuditRecord ? syncCostAuditToFirestore(costAuditRecord).catch(() => {}) : Promise.resolve(),
              ]);
            }}
            onUpdatePurchase={async (updatedPurchase) => {
              let itemToSync: InventoryItem | undefined;
              let purchaseToSync = updatedPurchase;
              updateDatabase((prev) => {
                const res = applyEditPurchaseUpdate(prev, updatedPurchase);
                itemToSync = res.updatedItem;
                purchaseToSync = res.updatedPurchase;
                return res.nextDb;
              }, `Purchase updated: ${updatedPurchase.sku} (${updatedPurchase.name}, Vendor: ${updatedPurchase.supplier}, ${updatedPurchase.pieces ?? 0} Pcs, ${updatedPurchase.totalWeightGrams ?? 0} g)`);
              await Promise.all([
                syncPurchaseToFirestore(purchaseToSync).catch(() => {}),
                itemToSync ? syncInventoryItemToFirestore(itemToSync).catch(() => {}) : Promise.resolve(),
              ]);
            }}
            onDeletePurchase={async (purchaseId) => {
              let deletedPurchaseSku = '';
              let deletedPurchaseVendor = '';
              let itemToSync: InventoryItem | undefined;
              updateDatabase((prev) => {
                const res = applyDeletePurchase(prev, purchaseId);
                if (!res.deleted || !res.deletedPurchase) return prev;
                deletedPurchaseSku = res.deletedPurchase.sku;
                deletedPurchaseVendor = res.deletedPurchase.supplier || '—';
                itemToSync = res.updatedItem;
                return res.nextDb;
              }, `Purchase deleted: ${deletedPurchaseSku || purchaseId} (Vendor: ${deletedPurchaseVendor || '—'})`);
              await Promise.all([
                deletePurchaseFromFirestore(purchaseId).catch(() => {}),
                itemToSync ? syncInventoryItemToFirestore(itemToSync).catch(() => {}) : Promise.resolve(),
              ]);
            }}
            onAddVendor={async (vendor) => {
              updateDatabase((prev) => {
                if (prev.parties.some((p) => p.type === 'vendor' && p.id === vendor.id)) {
                  return prev;
                }
                return {
                  ...prev,
                  parties: [...prev.parties, vendor],
                };
              }, `Vendor added from Purchase screen: ${vendor.name}`);
              await syncPartyToFirestore(vendor).catch(() => {});
            }}
            onLinkPurchaseVendor={async (purchaseId, vendor) => {
              let purchaseToSync: typeof db.purchases[number] | undefined;
              let itemToSync: InventoryItem | undefined;
              updateDatabase((prev) => {
                const res = linkLegacyPurchaseToVendor(prev, purchaseId, vendor);
                if (!res.linked) return prev;
                purchaseToSync = res.updatedPurchase;
                itemToSync = res.updatedItem;
                return res.nextDb;
              }, `Legacy purchase linked to vendor: ${vendor.name}`);
              await Promise.all([
                purchaseToSync ? syncPurchaseToFirestore(purchaseToSync).catch(() => {}) : Promise.resolve(),
                itemToSync ? syncInventoryItemToFirestore(itemToSync).catch(() => {}) : Promise.resolve(),
              ]);
            }}
            onDeleteDuplicateEntry={async ({ source, sku, purchaseId, inventoryId, itemName }) => {
              const deletedAuditIds: string[] = [];
              let deletedInvIdToSync: string | undefined = inventoryId;
              updateDatabase((prev) => {
                const delNum = extractSkuNumber(sku, NA_GEMS_SKU_PREFIX);
                let maxNum = Math.max(Number(prev.masterData.lastSkuNumber) || 0, delNum);
                for (const it of prev.inventory) {
                  const n = extractSkuNumber(it.sku, NA_GEMS_SKU_PREFIX);
                  if (n > maxNum) maxNum = n;
                }
                const nextPurchases =
                  source === 'purchase' && purchaseId
                    ? prev.purchases.filter((p) => p.id !== purchaseId)
                    : prev.purchases;
                const invTarget =
                  source === 'inventory' && inventoryId
                    ? inventoryId
                    : prev.inventory.find(
                        (it) =>
                          it.sku.trim().toUpperCase() === sku.trim().toUpperCase() &&
                          it.name.trim().toLowerCase() === itemName.trim().toLowerCase(),
                      )?.id;
                if (source === 'purchase' && invTarget && prev.inventory.filter((it) => it.sku.trim().toUpperCase() === sku.trim().toUpperCase()).length === 1) {
                  const remainingPurSameSku = nextPurchases.some(
                    (p) => p.sku.trim().toUpperCase() === sku.trim().toUpperCase(),
                  );
                  if (!remainingPurSameSku) {
                    deletedInvIdToSync = invTarget;
                  }
                }
                const nextInventory = deletedInvIdToSync
                  ? prev.inventory.filter((i) => i.id !== deletedInvIdToSync)
                  : prev.inventory;
                const nextAudits = (prev.costAuditHistory || []).filter((c) => {
                  const shouldRemove =
                    (deletedInvIdToSync && c.itemId === deletedInvIdToSync) ||
                    (c.sku.trim().toUpperCase() === sku.trim().toUpperCase() &&
                      c.itemName.trim().toLowerCase() === itemName.trim().toLowerCase());
                  if (shouldRemove) deletedAuditIds.push(c.id);
                  return !shouldRemove;
                });
                return {
                  ...prev,
                  masterData: {
                    ...prev.masterData,
                    lastSkuNumber: maxNum > 0 ? maxNum : prev.masterData.lastSkuNumber,
                  },
                  purchases: nextPurchases,
                  inventory: nextInventory,
                  costAuditHistory: nextAudits,
                };
              }, `Manually deleted duplicate entry: ${sku} (${itemName})`);
              await Promise.all([
                purchaseId ? deletePurchaseFromFirestore(purchaseId).catch(() => {}) : Promise.resolve(),
                deletedInvIdToSync ? deleteInventoryItemFromFirestore(deletedInvIdToSync).catch(() => {}) : Promise.resolve(),
                ...deletedAuditIds.map((aid) => deleteRozanaEntryFromFirestore(aid).catch(() => {})),
              ]);
            }}
            onOpenSticker={(item) => setStickerItem(item)}
            onAddMasterAttribute={handleAddMasterAttribute}
            onAddCategory={handleAddCategory}
            onAddSubCategory={handleAddSubCategory}
            onOpenGoodsReturn={() => {
              setInventoryTab('goods_return');
              setActiveScreen('inventory');
            }}
          />
        )}

        {activeScreen === 'inventory' && (
          <InventoryScreen
            db={db}
            currentUser={currentUser}
            initialTab={inventoryTab}
            onUpdateRmbRate={(rate) =>
              updateDatabase(
                (prev) => ({ ...prev, settings: { ...prev.settings, rmbRate: rate } }),
                `Updated RMB to PKR rate: ${rate}`,
              )
            }
            onUpdateItem={(updated) => {
              updateDatabase(
                (prev) => ({
                  ...prev,
                  inventory: prev.inventory.map((i) => (i.id === updated.id ? updated : i)),
                }),
                `Updated inventory item: ${updated.sku} (${updated.name})`,
              );
              syncInventoryItemToFirestore(updated).catch(() => {});
            }}
            onDeleteItem={(itemId) => {
              updateDatabase((prev) => {
                const deleted = prev.inventory.find((i) => i.id === itemId);
                const delNum = deleted ? extractSkuNumber(deleted.sku, NA_GEMS_SKU_PREFIX) : 0;
                let maxNum = Math.max(Number(prev.masterData.lastSkuNumber) || 0, delNum);
                for (const it of prev.inventory) {
                  const n = extractSkuNumber(it.sku, NA_GEMS_SKU_PREFIX);
                  if (n > maxNum) maxNum = n;
                }
                return {
                  ...prev,
                  masterData: {
                    ...prev.masterData,
                    lastSkuNumber: maxNum > 0 ? maxNum : prev.masterData.lastSkuNumber,
                  },
                  inventory: prev.inventory.filter((i) => i.id !== itemId),
                };
              }, `Deleted inventory item ID: ${itemId}`);
              deleteInventoryItemFromFirestore(itemId).catch(() => {});
            }}
            onOpenSticker={(item) => setStickerItem(item)}
            onAddMasterAttribute={handleAddMasterAttribute}
            onAddCostAuditRecord={handleAddCostAuditRecord}
            onOpenSaleReturn={() => setActiveScreen('sale_return')}
            onCreateGoodsReturn={handleCreateGoodsReturn}
            onCancelGoodsReturn={handleCancelGoodsReturn}
            onCreateDamageEntry={handleCreateDamageEntry}
            onCancelDamageEntry={handleCancelDamageEntry}
            onCreateStockAdjustment={handleCreateStockAdjustment}
            onCancelStockAdjustment={handleCancelStockAdjustment}
            onCommitExcelImport={handleCommitExcelImport}
            onUndoExcelImportBatch={handleUndoExcelImportBatch}
          />
        )}

        {activeScreen === 'ledger_assistant' && <LedgerAssistantScreen db={db} />}

        {activeScreen === 'birthstone_zaicha' && <BirthstoneZaichaScreen />}

        {activeScreen === 'subscription' && !isSubscriptionExemptOwner(currentUser.email) && (
          <SubscriptionScreen
            evaluation={subscriptionEval}
            record={subscriptionRecord}
            pricing={subscriptionPricing}
            companyName={db.settings.companyName || currentUser.name}
            userEmail={currentUser.email}
            isLockedMode={false}
            onRequestPlan={handleRequestSubscriptionPlan}
            onRefreshStatus={() => refreshSubscriptionState(false)}
          />
        )}

        {activeScreen === 'owner_subscriptions' &&
          canAccessOwnerSubscriptionPanel(currentUser.email) && (
            <OwnerSubscriptionPanel
              currentUserEmail={currentUser.email}
              pricing={subscriptionPricing}
              onPricingUpdated={(next) => setSubscriptionPricing(next)}
            />
          )}

        {activeScreen === 'daraz_orders' && (
          <DarazOrdersScreen
            db={db}
            currentUser={currentUser}
            isNaGemsWorkspace={isNaGemsOwnerWorkspace}
            onCreateOrder={(params) => {
              const res = createDarazOrder(dbRef.current, {
                ...params,
                createdBy: currentUser.name,
              });
              if (!res.ok || !res.order) return { ok: false, error: res.error };
              updateDatabase(() => res.db, `Daraz order created: ${res.order!.orderNo} (${res.order!.status})`);
              void syncDarazOrderToFirestore(res.order);
              if (res.order.stockDeducted) {
                const affectedIds = new Set(res.order.items.map((it) => it.itemId));
                res.db.inventory
                  .filter((inv) => affectedIds.has(inv.id))
                  .forEach((inv) => void syncInventoryItemToFirestore(inv));
              }
              return { ok: true };
            }}
            onUpdateStatus={(orderId, status) => {
              const res = transitionDarazOrderStatus(dbRef.current, orderId, status);
              if (!res.ok || !res.order) return { ok: false, error: res.error };
              updateDatabase(() => res.db, `Daraz order ${res.order!.orderNo} status → ${status}`);
              void syncDarazOrderToFirestore(res.order);
              if (res.changedInventoryIds.length > 0) {
                const idSet = new Set(res.changedInventoryIds);
                res.db.inventory
                  .filter((inv) => idSet.has(inv.id))
                  .forEach((inv) => void syncInventoryItemToFirestore(inv));
              }
              return { ok: true };
            }}
            onRecordPayment={(orderId, amountPkr, date) => {
              const res = recordDarazOrderPayment(dbRef.current, orderId, amountPkr, date);
              if (!res.ok || !res.order) return { ok: false, error: res.error };
              updateDatabase(() => res.db, `Daraz payment recorded for ${res.order!.orderNo}: Rs ${amountPkr}`);
              void syncDarazOrderToFirestore(res.order);
              return { ok: true };
            }}
            onDeleteOrder={(orderId) => {
              const res = deleteDarazOrder(dbRef.current, orderId);
              if (!res.ok) return;
              updateDatabase(() => res.db, `Deleted Daraz order ID: ${orderId}`);
              void deleteDarazOrderFromFirestore(orderId);
              if (res.changedInventoryIds.length > 0) {
                const idSet = new Set(res.changedInventoryIds);
                res.db.inventory
                  .filter((inv) => idSet.has(inv.id))
                  .forEach((inv) => void syncInventoryItemToFirestore(inv));
              }
            }}
          />
        )}

        {activeScreen === 'sale_profit' && (
          <SaleProfitScreen
            db={db}
            isNaGemsWorkspace={isNaGemsOwnerWorkspace}
            onOpenDamageEntry={() => {
              setInventoryTab('damage');
              handleNavigate('inventory');
            }}
          />
        )}

        {activeScreen === 'production' && (
          <ProductionScreen
            db={db}
            currentUser={currentUser}
            onCreateOrder={async (params) => {
              const res = applyCreateProductionOrder(db, params);
              updateDatabase(
                () => res.db,
                `Production me gaya: ${res.order.prodNo} (${res.order.ringDesignName}, Karigar: ${res.order.karigarName})`,
              );
              await Promise.all([
                res.isNewKarigar ? syncKarigarToFirestore(res.karigar).catch(() => {}) : Promise.resolve(),
                syncProductionOrderToFirestore(res.order).catch(() => {}),
                ...res.updatedInventory.map((it) => syncInventoryItemToFirestore(it).catch(() => {})),
              ]);
            }}
            onReceiveOrder={async (params) => {
              const res = applyReceiveProduction(db, params);
              updateDatabase(
                () => res.db,
                `Production receive: ${res.order.prodNo} — ${res.receiveRecord.ringsProduced} Pcs @ Cost Rs ${res.receiveRecord.costPerRingPkr}/ring (Mazdori Rs ${res.receiveRecord.mazdoriPerRing}) → ${res.ringItem.sku}`,
              );
              await Promise.all([
                syncProductionOrderToFirestore(res.order).catch(() => {}),
                ...res.updatedInventory.map((it) => syncInventoryItemToFirestore(it).catch(() => {})),
              ]);
            }}
            onEditOrder={async (params) => {
              const res = applyEditProductionOrder(db, params);
              updateDatabase(
                () => res.db,
                `Production updated: ${res.order.prodNo} (${res.order.ringDesignName})`,
              );
              await Promise.all([
                syncProductionOrderToFirestore(res.order).catch(() => {}),
                ...res.updatedInventory.map((it) => syncInventoryItemToFirestore(it).catch(() => {})),
              ]);
            }}
            onDeleteOrder={async (orderId) => {
              const target = (db.productionOrders || []).find((o) => o.id === orderId);
              const res = applyDeleteProductionOrder(db, orderId);
              updateDatabase(
                () => res.db,
                `Production deleted: ${target?.prodNo || orderId} (stock & karigar ledger reversed)`,
              );
              await Promise.all([
                deleteRozanaEntryFromFirestore(orderId).catch(() => {}),
                ...res.updatedInventory.map((it) => syncInventoryItemToFirestore(it).catch(() => {})),
                ...res.deletedInventoryIds.map((id) => deleteInventoryItemFromFirestore(id).catch(() => {})),
              ]);
            }}
            onAddLoss={async (params) => {
              const res = applyAddProductionLoss(db, params);
              updateDatabase(
                () => res.db,
                `Production ${res.lossRecord.kind}: ${res.order.prodNo} — ${res.lossRecord.pieces} Pcs / ${res.lossRecord.weightGrams}g (${res.lossRecord.reason})`,
              );
              await Promise.all([
                syncProductionOrderToFirestore(res.order).catch(() => {}),
                ...res.updatedInventory.map((it) => syncInventoryItemToFirestore(it).catch(() => {})),
              ]);
            }}
            onDeleteLoss={async (orderId, lossId) => {
              const res = applyDeleteProductionLoss(db, orderId, lossId);
              updateDatabase(
                () => res.db,
                `Production loss entry deleted: ${res.order.prodNo} (cost & status recalculated)`,
              );
              await Promise.all([
                syncProductionOrderToFirestore(res.order).catch(() => {}),
                ...res.updatedInventory.map((it) => syncInventoryItemToFirestore(it).catch(() => {})),
              ]);
            }}
            onDeleteReceive={async (orderId, receiveId) => {
              const res = applyDeleteProductionReceive(db, orderId, receiveId);
              updateDatabase(
                () => res.db,
                `Production receive entry deleted: ${res.order.prodNo} (stock, karigar balance & cost recalculated)`,
              );
              await Promise.all([
                syncProductionOrderToFirestore(res.order).catch(() => {}),
                ...res.updatedInventory.map((it) => syncInventoryItemToFirestore(it).catch(() => {})),
                ...res.deletedInventoryIds.map((id) => deleteInventoryItemFromFirestore(id).catch(() => {})),
              ]);
            }}
            onUpdateMakingRate={async (params) => {
              const res = applyUpdateProductionMakingRate(db, params);
              updateDatabase(
                () => res.db,
                `Production making rate updated: ${res.order.prodNo} (${params.rateMode} ${params.rateValue})`,
              );
              await syncProductionOrderToFirestore(res.order).catch(() => {});
            }}
            onPayKarigar={async (params) => {
              const res = applyKarigarPayment(db, params);
              updateDatabase(
                () => res.db,
                `Karigar mazdori payment: ${params.karigarName} Rs ${res.payment.amount} (${params.method})`,
              );
              await syncKarigarPaymentToFirestore(res.payment).catch(() => {});
            }}
          />
        )}

        {activeScreen === 'shipments' && (
          <ShipmentsScreen
            db={db}
            currentUser={currentUser}
            onAddShipment={(sh) =>
              updateDatabase(
                (prev) => ({ ...prev, shipments: [sh, ...prev.shipments] }),
                `Added shipment: ${sh.shipmentNumber || sh.mode} (${sh.detail})`,
              )
            }
            onUpdateShipment={(updated) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  shipments: prev.shipments.map((s) => (s.id === updated.id ? updated : s)),
                }),
                `Updated shipment: ${updated.shipmentNumber || updated.mode} (${updated.detail})`,
              )
            }
            onUpdateShipmentPaid={(id, paid) =>
              updateDatabase((prev) => ({
                ...prev,
                shipments: prev.shipments.map((s) => (s.id === id ? { ...s, paid } : s)),
              }))
            }
            onOpenCarryInvoice={(invoiceNo) => {
              setActiveScreen('invoice_panel');
              setPendingCarryInvoiceNo(invoiceNo);
            }}
            onDeleteShipment={(id) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  shipments: prev.shipments.filter((s) => s.id !== id),
                }),
                `Deleted shipment ID: ${id}`,
              )
            }
          />
        )}

        {activeScreen === 'reports' && (
          <ReportsScreen
            db={db}
            currentUser={currentUser}
            isNaGemsWorkspace={isNaGemsOwnerWorkspace}
            onAddLedgerEntry={(entry) =>
              updateDatabase(
                (prev) =>
                  entry.kind === 'expense'
                    ? { ...prev, expenses: [entry, ...prev.expenses] }
                    : { ...prev, carries: [entry, ...prev.carries] },
                `Added ${entry.kind}: ${entry.detail} (Rs ${entry.amount})`,
              )
            }
            onAddCostAuditRecord={handleAddCostAuditRecord}
          />
        )}

        {activeScreen === 'daily_closing' && <DailyClosingScreen db={db} />}

        {activeScreen === 'vendor' && (
          <PartyLedgerScreen
            mode="vendor"
            db={db}
            currentUser={currentUser}
            isNaGemsWorkspace={isNaGemsOwnerWorkspace}
            onUpdatePurchaseRmbRates={
              isNaGemsOwnerWorkspace
                ? async ({ purchaseIds, rmbRate, label }) => {
                    const cleanRate = Number(rmbRate);
                    if (!Number.isFinite(cleanRate) || cleanRate <= 0 || purchaseIds.length === 0) {
                      return;
                    }
                    const idSet = new Set(purchaseIds);
                    const updatedPurchases: ABMSDatabase['purchases'] = [];
                    updateDatabase(
                      (prev) => ({
                        ...prev,
                        purchases: prev.purchases.map((p) => {
                          if (!idSet.has(p.id)) return p;
                          const next = { ...p, rmbRate: cleanRate };
                          updatedPurchases.push(next);
                          return next;
                        }),
                      }),
                      `N.A Gems RMB->PKR rate set to ${cleanRate} on ${purchaseIds.length} purchase(s)${label ? ` (${label})` : ''} — qty, RMB amount & batch unchanged`,
                    );
                    if (updatedPurchases.length > 0) {
                      await syncItemsInChunks(updatedPurchases, syncPurchaseToFirestore, 20);
                    }
                  }
                : undefined
            }
            onAddParty={(party) =>
              updateDatabase(
                (prev) => ({ ...prev, parties: [party, ...prev.parties] }),
                `Added vendor: ${party.name}`,
              )
            }
            onUpdateParty={(party) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  parties: prev.parties.map((p) => (p.id === party.id ? party : p)),
                }),
                `Updated vendor: ${party.name}`,
              )
            }
            onDeleteParty={(id) =>
              updateDatabase(
                (prev) => ({ ...prev, parties: prev.parties.filter((p) => p.id !== id) }),
                `Deleted vendor ID: ${id}`,
              )
            }
          />
        )}

        {activeScreen === 'customer' && (
          <PartyLedgerScreen
            mode="customer"
            db={db}
            currentUser={currentUser}
            onAddParty={(party) =>
              updateDatabase(
                (prev) => ({ ...prev, parties: [party, ...prev.parties] }),
                `Added customer: ${party.name}`,
              )
            }
            onUpdateParty={(party) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  parties: prev.parties.map((p) => (p.id === party.id ? party : p)),
                }),
                `Updated customer: ${party.name}`,
              )
            }
            onDeleteParty={(id) =>
              updateDatabase(
                (prev) => ({ ...prev, parties: prev.parties.filter((p) => p.id !== id) }),
                `Deleted customer ID: ${id}`,
              )
            }
          />
        )}

        {activeScreen === 'chat' && (
          <ChatScreen
            db={db}
            currentUser={currentUser}
            onSendMessage={(msg) =>
              updateDatabase((prev) => ({
                ...prev,
                chatMessages: [...prev.chatMessages, msg],
              }))
            }
          />
        )}

        {activeScreen === 'news_rates' && (
          <NewsRatesScreen currentUser={currentUser} />
        )}

        {activeScreen === 'online' && db.onlineState.active && (
          <OnlineOrdersScreen
            db={db}
            currentUser={currentUser}
            onAddOrder={(order) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  onlineState: {
                    ...prev.onlineState,
                    orders: [order, ...prev.onlineState.orders],
                  },
                }),
                `Added online order: ${order.orderId} (${order.platform})`,
              )
            }
            onUpdateOrderStatus={(id: string, status: OnlineOrderStatus) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  onlineState: {
                    ...prev.onlineState,
                    orders: prev.onlineState.orders.map((o) =>
                      o.id === id ? { ...o, status } : o,
                    ),
                  },
                }),
                `Updated online order status to ${status}`,
              )
            }
            onCreateInvoiceFromOrder={handleCreateInvoiceFromOnlineOrder}
            onDeleteOrder={(id) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  onlineState: {
                    ...prev.onlineState,
                    orders: prev.onlineState.orders.filter((o) => o.id !== id),
                  },
                }),
                `Deleted online order ID: ${id}`,
              )
            }
          />
        )}

        {activeScreen === 'settings' && (
          <SettingsScreen
            db={db}
            currentUser={currentUser}
            activeThemeId={themeId}
            onSelectTheme={handleSelectTheme}
            themeModePref={themeModePref}
            onSelectThemeModePref={handleSelectThemeModePref}
            initialTab={settingsInitialTab}
            onSaveStaff={(staff) =>
              updateDatabase((prev) => {
                const exists = prev.users.some((u) => u.id === staff.id);
                return {
                  ...prev,
                  users: exists
                    ? prev.users.map((u) => (u.id === staff.id ? staff : u))
                    : [...prev.users, staff],
                };
              }, `Saved staff account: ${staff.name} (${staff.email})`)
            }
            onUpdateStaffPermissions={handleUpdateStaffPermissions}
            onDeleteStaff={(staffId) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  users: prev.users.filter((u) => u.locked || u.id !== staffId),
                }),
                `Deleted staff account ID: ${staffId}`,
              )
            }
            onUpdateCompanySettings={(settings) => {
              if (!currentUser || currentUser.role !== 'Owner') return;
              updateDatabase(
                (prev) => ({ ...prev, settings }),
                `Updated company profile (${settings.companyName}, RMB ${settings.rmbRate}, Low Stock ${settings.lowStockLimit})`,
              );
            }}
            onUpdateMasterData={(masterData) =>
              updateDatabase(
                (prev) => ({ ...prev, masterData }),
                'Updated Master Data lists',
              )
            }
            onMoveSubCategoryItems={(fromCat, fromSub, toSub) => {
              const { nextInventory, movedItems } = moveSubCategoryItems(
                db.inventory,
                fromCat,
                fromSub,
                toSub,
              );
              if (movedItems.length > 0) {
                updateDatabase(
                  (prev) => ({ ...prev, inventory: nextInventory }),
                  `Moved ${movedItems.length} item(s) from "${fromCat} · ${fromSub}" to "${toSub || 'No Sub-Category'}"`,
                );
                syncItemsInChunks(movedItems, syncInventoryItemToFirestore, 20).catch(() => {});
              }
              return movedItems.length;
            }}
            onToggleOnlineActive={(active) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  onlineState: { ...prev.onlineState, active },
                }),
                `Online Orders Active Karo toggled ${active ? 'ON' : 'OFF'}`,
              )
            }
            onSavePlatformConfig={(platId: OnlinePlatformId, config: PlatformCredentialConfig) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  onlineState: {
                    ...prev.onlineState,
                    platforms: { ...prev.onlineState.platforms, [platId]: config },
                  },
                }),
                `Saved ${platId} store/API credentials (masked)`,
              )
            }
            onRemovePlatformConfig={(platId) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  onlineState: {
                    ...prev.onlineState,
                    platforms: {
                      ...prev.onlineState.platforms,
                      [platId]: {
                        platform: platId,
                        connected: false,
                        storeName: '',
                        fields: {},
                        maskedPreview: {},
                      },
                    },
                  },
                }),
                `Removed ${platId} credentials`,
              )
            }
            onLogAudit={(action) => updateDatabase((prev) => prev, action)}
            onRestoreBackup={(restored) =>
              updateDatabase(() => restored, 'Restored database from JSON backup')
            }
            onOpenAutoResolve={() => setShowAutoResolve(true)}
            onSaveCashOpening={handleSaveCashOpening}
            onSavePaymentAccount={handleSavePaymentAccount}
            onDeletePaymentAccount={handleDeletePaymentAccount}
            onResetCompanyData={handleResetCompanyData}
            onEmergencyResetAll={handleEmergencyResetAll}
          />
        )}
      </AppShell>

      <InvoiceModal
        invoice={openInvoice}
        companySettings={db.settings}
        currentUser={currentUser}
        parties={db.parties}
        saleReturns={getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds)}
        onDispatchInvoice={handleDispatchInvoice}
        onUpdateDeliveryDate={handleUpdateDeliveryDate}
        onOpenReturnInvoice={(sr) => setOpenReturnInvoice(sr)}
        onStartSaleReturn={handleOpenSaleReturnSection}
        onClose={() => setOpenInvoiceId(null)}
      />
      <SaleReturnModal
        saleReturn={openReturnInvoice}
        companySettings={db.settings}
        parties={db.parties}
        onClose={() => setOpenReturnInvoice(null)}
      />
      <QRStickerModal item={stickerItem} onClose={() => setStickerItem(null)} />
      <AutoResolveModal
        isOpen={showAutoResolve}
        onClose={() => setShowAutoResolve(false)}
        language={language}
        db={db}
        onResetTheme={handleThemeChange}
        onResetLanguage={handleLanguageChange}
        onInvalidSession={handleLogout}
      />
      <UserManualModal
        isOpen={showManual}
        onClose={() => setShowManual(false)}
        language={language}
        companyName={db.settings.companyName}
      />
      <OfflineIndicator />
      {showPostLoginSplash && (
        <PostLoginSplash
          companySettings={db.settings}
          onComplete={handleSplashComplete}
        />
      )}

      {/* Dashboard Back Toast */}
      {dashboardBackToast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[90] rounded-xl border border-[#D4AF37] bg-[#13233F] px-5 py-2.5 text-sm font-bold text-white shadow-xl whitespace-nowrap"
        >
          {uiContextValue.t.onDashboardMsg}
        </div>
      )}

      {/* Unsaved Form Changes Confirmation Modal */}
      {showUnsavedModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-amber-500/50 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-amber-300">{uiContextValue.t.unsavedTitle}</h3>
            <p className="text-xs sm:text-sm text-slate-200">{uiContextValue.t.unsavedBody}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUnsavedModal(false)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200 min-h-[40px]"
              >
                {uiContextValue.t.stayOnForm}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedModal(false);
                  executePopBack();
                }}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[40px]"
              >
                {uiContextValue.t.discardAndGoBack}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9-Minute Idle Auto-Logout Warning Modal */}
      {showIdleWarning && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-[98] flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D4AF37] bg-[#13233F] p-6 space-y-4 text-center shadow-2xl">
            <h3 className="text-lg font-bold text-[#D4AF37]">{uiContextValue.t.idleWarningTitle}</h3>
            <p className="text-sm font-semibold text-white">{uiContextValue.t.idleWarningBody}</p>
            <p className="font-mono-num text-2xl font-bold text-amber-300">
              {idleSecondsLeft}s
            </p>
            <p className="text-xs text-slate-300">{uiContextValue.t.secondsRemaining}</p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleStayLoggedIn}
                className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px]"
              >
                {uiContextValue.t.stayLoggedIn}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-5 py-2.5 text-sm font-semibold text-slate-200 min-h-[44px]"
              >
                {uiContextValue.t.logoutNow}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Yearly Plan Offer Ad Modal — shown on login & after every transaction for Free Trial users ONLY */}
      <YearlyOfferAdModal
        isOpen={showYearlyAdModal && subscriptionEval.showYearlyAd && activeScreen !== 'subscription'}
        daysLeft={subscriptionEval.daysLeft}
        pricing={subscriptionPricing}
        onSubscribeClick={() => {
          setShowYearlyAdModal(false);
          handleNavigate('subscription');
        }}
        onDismiss={() => setShowYearlyAdModal(false)}
      />
    </UIPreferencesProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ABMSAppContent />
    </ErrorBoundary>
  );
}
