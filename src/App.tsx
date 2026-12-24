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
import { InventoryScreen } from './components/InventoryScreen';
import { InvoiceModal } from './components/InvoiceModal';
import { LedgerAssistantScreen } from './components/LedgerAssistantScreen';
import { LoginScreen } from './components/LoginScreen';
import { NewsRatesScreen } from './components/NewsRatesScreen';
import { OnlineOrdersScreen } from './components/OnlineOrdersScreen';
import { PartyLedgerScreen } from './components/PartyLedgerScreen';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PostLoginSplash } from './components/PostLoginSplash';
import { PurchaseScreen } from './components/PurchaseScreen';
import { QRStickerModal } from './components/QRStickerModal';
import { ReportsScreen } from './components/ReportsScreen';
import { RozanaEntryScreen } from './components/RozanaEntryScreen';
import { SaleReturnModal } from './components/SaleReturnModal';
import { SaleReturnScreen } from './components/SaleReturnScreen';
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
  deletePaymentAccountFromFirestore,
  deleteRozanaEntryFromFirestore,
  loadLocalDatabase,
  pushWorkspaceSnapshotToFirestore,
  saveLocalDatabase,
  syncCashOpeningToFirestore,
  syncConsignmentServiceToFirestore,
  syncCostAuditToFirestore,
  syncDatabaseFromFirestore,
  syncItemAttributeToFirestore,
  syncPaymentAccountToFirestore,
  syncRozanaEntryToFirestore,
} from './services/storageService';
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
  UserAccount,
  VendorPaymentEntry,
} from './types/abms';
import {
  APP_VERSION,
  getUnauthorizedExcelMessage,
  isAuthorizedExcelUser,
} from './utils/appVersion';
import { hashPassword, verifyPassword } from './utils/authCrypto';
import {
  applyCreateSaleReturn,
  applyDispatchInvoice,
  applyStaffPermissionUpdate,
  applyUpdateInvoiceDeliveryDate,
  canUserDispatch,
  canUserViewSaleReturn,
  generateNextInvoiceNo,
} from './utils/calculations';
import { formatDateDDMMYYYY, formatPKTDateTime } from './utils/dateUtils';
import { getTranslations, UIPreferencesProvider } from './utils/i18n';
import { getExpenseCategories, OWNER_EMAIL } from './utils/seedData';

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
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(PREF_THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);
  const [openReturnInvoice, setOpenReturnInvoice] = useState<SaleReturnInvoice | null>(null);
  const [saleReturnPrefillInv, setSaleReturnPrefillInv] = useState<string>('');
  const [stickerItem, setStickerItem] = useState<InventoryItem | null>(null);
  const [showAutoResolve, setShowAutoResolve] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [qrBanner, setQrBanner] = useState<string>('');
  const [excelErrorBanner, setExcelErrorBanner] = useState<string>('');
  const [updateAvailableVersion, setUpdateAvailableVersion] = useState<string | null>(null);
  const [showUpdateConfirmModal, setShowUpdateConfirmModal] = useState(false);
  const [updateInProgress, setUpdateInProgress] = useState(false);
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

  // Persist database changes locally and sync to Firestore when authenticated
  const updateDatabase = (updater: (prev: ABMSDatabase) => ABMSDatabase, auditAction?: string) => {
    setDb((prev) => {
      const next = updater(prev);
      const withAudit: ABMSDatabase = auditAction
        ? {
            ...next,
            auditLogs: [
              {
                id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                time: formatPKTDateTime(),
                user: currentUser?.name || prev.settings.ownerName,
                action: auditAction,
              },
              ...next.auditLogs,
            ].slice(0, 300),
          }
        : next;
      saveLocalDatabase(withAudit);
      pushWorkspaceSnapshotToFirestore(withAudit).catch(() => {});
      return withAudit;
    });
  };

  // Boot Firebase connection check + auth listener
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    testFirebaseConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || !fbUser.email) return;
      const cloudDb = await syncDatabaseFromFirestore();
      if (cloudDb) {
        setDb(cloudDb);
        saveLocalDatabase(cloudDb);
      }
      const matched = db.users.find(
        (u) => u.active && u.email.toLowerCase() === fbUser.email!.toLowerCase(),
      );
      if (matched) {
        localStorage.setItem(SESSION_KEY, matched.email);
        setActiveUserEmail(matched.email);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-update check across all deployed copies (never forces re-login or deletes data)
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
        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        const remoteVersion = typeof data?.version === 'string' ? data.version.trim() : '';
        if (!cancelled && remoteVersion && remoteVersion !== APP_VERSION) {
          setUpdateAvailableVersion(remoteVersion);
        }
      } catch {
        // Offline or transient network issue — ignore silently
      }
    };

    checkForAppUpdate();
    const intervalId = window.setInterval(checkForAppUpdate, 5 * 60 * 1000);
    const onFocus = () => {
      checkForAppUpdate();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForAppUpdate();
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const executeSafeAppUpdate = useCallback(async () => {
    setUpdateInProgress(true);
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
    window.location.reload();
  }, []);

  const handleRequestAppUpdate = useCallback(() => {
    let isDirty = false;
    for (const val of dirtyFormsRef.current.values()) {
      if (val) {
        isDirty = true;
        break;
      }
    }
    if (isDirty) {
      setShowUpdateConfirmModal(true);
      return;
    }
    executeSafeAppUpdate();
  }, [executeSafeAppUpdate]);

  // Handle QR deep link ?inv=NA-1215&cust=...&amt=... AFTER login
  useEffect(() => {
    if (!currentUser || handledUrlQr) return;
    const params = new URLSearchParams(window.location.search);
    const invParam = params.get('inv');
    if (invParam) {
      const found = db.sales.find(
        (s) => s.invoiceNo.toLowerCase() === invParam.trim().toLowerCase(),
      );
      if (found) {
        setQrBanner(
          `Invoice Found! Invoice No: ${found.invoiceNo}, Customer: ${found.customerName}, Amount: Rs ${found.grandTotal.toLocaleString('en-PK')}`,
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
  }, [currentUser, handledUrlQr, db.sales]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
  }, [theme, language]);

  const handleFontSizeChange = (size: FontSizeOption) => {
    setFontSize(size);
    localStorage.setItem(PREF_FONT_KEY, size);
  };

  const handleLanguageChange = useCallback((lang: LanguageOption) => {
    setLanguage(lang);
    localStorage.setItem(PREF_LANG_KEY, lang);
  }, []);

  const handleThemeChange = useCallback((next: ThemeMode) => {
    setTheme(next);
    localStorage.setItem(PREF_THEME_KEY, next);
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem(PREF_THEME_KEY, next);
      return next;
    });
  }, []);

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
    const cleanEmail = email.trim().toLowerCase();
    const user = db.users.find(
      (u) => u.active && u.email.toLowerCase() === cleanEmail,
    );

    if (!user) {
      return { ok: false, error: 'Account not found. Ask the Owner to add your Staff user.' };
    }

    // First-run Owner password claim if Owner has not set a password yet
    if (user.role === 'Owner' && !user.passwordHash) {
      if (password.length < 6) {
        return {
          ok: false,
          error: 'First-time Owner password must be at least 6 characters.',
        };
      }
      const { hash, salt } = await hashPassword(password);
      updateDatabase(
        (prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === user.id ? { ...u, passwordHash: hash, passwordSalt: salt } : u,
          ),
        }),
        `Owner ${user.name} activated password & logged in`,
      );
      localStorage.setItem(SESSION_KEY, user.email);
      setIdleLogoutNotice(false);
      setShowIdleWarning(false);
      lastActivityRef.current = Date.now();
      setActiveUserEmail(user.email);
      setActiveScreen('dashboard');
      setNavStack([{ screen: 'dashboard' }]);
      navStackRef.current = [{ screen: 'dashboard' }];
      setShowPostLoginSplash(true);
      return { ok: true };
    }

    // Try local salted hash verification first
    if (user.passwordHash && user.passwordSalt) {
      const valid = await verifyPassword(password, user.passwordHash, user.passwordSalt);
      if (valid) {
        updateDatabase((prev) => prev, `User logged in: ${user.name} (${user.role})`);
        localStorage.setItem(SESSION_KEY, user.email);
        setIdleLogoutNotice(false);
        setShowIdleWarning(false);
        lastActivityRef.current = Date.now();
        setActiveUserEmail(user.email);
        setActiveScreen('dashboard');
        setNavStack([{ screen: 'dashboard' }]);
        navStackRef.current = [{ screen: 'dashboard' }];
        setShowPostLoginSplash(true);
        return { ok: true };
      }
    }

    // Try Firebase Email/Password auth if enabled
    if (isFirebaseConfigured && auth) {
      try {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        updateDatabase((prev) => prev, `User logged in via Firebase: ${user.name}`);
        localStorage.setItem(SESSION_KEY, user.email);
        setIdleLogoutNotice(false);
        setShowIdleWarning(false);
        lastActivityRef.current = Date.now();
        setActiveUserEmail(user.email);
        setActiveScreen('dashboard');
        setNavStack([{ screen: 'dashboard' }]);
        navStackRef.current = [{ screen: 'dashboard' }];
        setShowPostLoginSplash(true);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Incorrect email or password.' };
      }
    }

    return { ok: false, error: 'Incorrect email or password.' };
  };

  const handleGoogleLogin = async (): Promise<{ ok: boolean; error?: string }> => {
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
      const matched = db.users.find(
        (u) => u.active && u.email.toLowerCase() === email,
      );
      if (!matched) {
        await signOut(auth);
        return {
          ok: false,
          error: `Email ${email} is not registered in Aqsa Inventory System. Owner must add Staff first.`,
        };
      }
      const cloudDb = await syncDatabaseFromFirestore();
      if (cloudDb) {
        setDb(cloudDb);
        saveLocalDatabase(cloudDb);
      }
      updateDatabase((prev) => prev, `Google Sign-In: ${matched.name} (${matched.role})`);
      localStorage.setItem(SESSION_KEY, matched.email);
      setIdleLogoutNotice(false);
      setShowIdleWarning(false);
      lastActivityRef.current = Date.now();
      setActiveUserEmail(matched.email);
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

  const performLogout = useCallback(async (reason: 'manual' | 'idle' = 'manual') => {
    localStorage.removeItem(SESSION_KEY);
    setActiveUserEmail(null);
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
    if (
      screen !== 'news_rates' &&
      screen !== 'rozana_entry' &&
      screen !== 'carry_invoice' &&
      screen !== 'ledger_assistant' &&
      screen !== 'birthstone_zaicha' &&
      screen !== 'sale_return' &&
      screen !== 'settings' &&
      currentUser.role !== 'Owner' &&
      !currentUser.allowedScreens.includes(screen)
    ) {
      return;
    }
    if (screen === 'sale_return' && !canUserViewSaleReturn(currentUser)) return;
    setActiveScreen(screen);
    if (screen === 'rozana_entry') {
      setRozanaViewMode('list');
      pushHistoryEntry({ screen, rozanaTab, rozanaView: 'list' });
    } else {
      pushHistoryEntry({ screen });
    }
  };

  const handleOpenInvoiceByNumber = (invoiceNo: string) => {
    const found = db.sales.find(
      (s) => s.invoiceNo.toLowerCase() === invoiceNo.trim().toLowerCase(),
    );
    if (found) {
      setQrBanner(
        `Invoice Found! Invoice No: ${found.invoiceNo}, Customer: ${found.customerName}, Amount: Rs ${found.grandTotal.toLocaleString('en-PK')}`,
      );
      setOpenInvoiceId(found.id);
    }
  };

  const handleCompleteSale = (sale: SaleInvoice) => {
    const actor = currentUser;
    const effectiveDispatched = Boolean(sale.dispatched && canUserDispatch(actor));
    const nowDateTime = formatPKTDateTime();
    const committedSale: SaleInvoice = {
      ...sale,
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
    }, `Sale created: ${committedSale.invoiceNo} (${committedSale.customerName}, Rs ${committedSale.grandTotal}, ${effectiveDispatched ? 'Dispatched' : 'Not Dispatched — Stock Reserved'})`);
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

  // ---------------- Carry Invoice Handlers ----------------
  const handleAddCarryInvoice = (invoice: CarryInvoice) => {
    updateDatabase(
      (prev) => ({
        ...prev,
        carryInvoices: [invoice, ...(prev.carryInvoices || [])],
      }),
      `Carry Invoice created: ${invoice.invoiceNo} (${invoice.customerName}, ${invoice.via}, Rs ${invoice.amount})`,
    );
    syncRozanaEntryToFirestore({ ...invoice, kind: 'carry_invoice' }).catch(() => {});
  };

  const handleUpdateCarryInvoice = (invoice: CarryInvoice) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    updateDatabase(
      (prev) => ({
        ...prev,
        carryInvoices: (prev.carryInvoices || []).map((ci) =>
          ci.id === invoice.id ? invoice : ci,
        ),
      }),
      `Carry Invoice updated: ${invoice.invoiceNo} (${invoice.customerName}, Rs ${invoice.amount})`,
    );
    syncRozanaEntryToFirestore({ ...invoice, kind: 'carry_invoice' }).catch(() => {});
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

  const handleDeleteCarryInvoice = (id: string) => {
    if (!currentUser || currentUser.role !== 'Owner') return;
    const target = (db.carryInvoices || []).find((ci) => ci.id === id);
    updateDatabase(
      (prev) => ({
        ...prev,
        carryInvoices: (prev.carryInvoices || []).filter((ci) => ci.id !== id),
      }),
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
    const res = await downloadFullSoftwareExcel(db, language, currentUser?.email);
    if (!res.ok) {
      setExcelErrorBanner(res.error || getUnauthorizedExcelMessage(language));
      return;
    }
    setExcelErrorBanner('');
    updateDatabase((prev) => prev, 'Downloaded Full Software Excel (ABMS_Full_Software.xlsx)');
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
        />
        <OfflineIndicator />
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
        onFontSizeChange={handleFontSizeChange}
        onLanguageChange={handleLanguageChange}
        onToggleTheme={handleToggleTheme}
        onNavigate={handleNavigate}
        onGoBack={handleGoBack}
        onOpenAutoResolve={() => setShowAutoResolve(true)}
        onOpenManual={() => setShowManual(true)}
        onLogout={handleLogout}
      >
        {updateAvailableVersion && (
          <div
            role="status"
            aria-live="polite"
            className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37] bg-[#13233F] px-4 py-3 text-xs sm:text-sm text-[#F5E6B3] shadow-lg"
          >
            <div className="flex items-center gap-2 font-semibold">
              <span>
                {language === 'ur' ? 'نیا اپڈیٹ آ گیا ہے' : 'New update aa gaya hai'}
              </span>
              <span className="font-mono-num text-[11px] opacity-80">
                (v{updateAvailableVersion})
              </span>
            </div>
            <button
              type="button"
              disabled={updateInProgress}
              onClick={handleRequestAppUpdate}
              className="rounded-lg bg-[#D4AF37] px-4 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c29f30] disabled:opacity-60 min-h-[36px]"
            >
              {language === 'ur' ? 'اپڈیٹ کریں' : 'Update Karen'}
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

        {activeScreen === 'dashboard' && (
          <DashboardScreen
            db={db}
            currentUser={currentUser}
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
            onOpenReturnInvoice={(sr) => setOpenReturnInvoice(sr)}
            onOpenSaleInvoice={(inv) => setOpenInvoiceId(inv.id)}
          />
        )}

        {activeScreen === 'purchase' && (
          <PurchaseScreen
            db={db}
            currentUser={currentUser}
            onAddPurchase={(purchase, inventoryItem, costAuditRecord) => {
              updateDatabase((prev) => {
                const hasVendor = prev.parties.some(
                  (p) =>
                    p.type === 'vendor' &&
                    p.name.trim().toLowerCase() === purchase.supplier.trim().toLowerCase(),
                );
                return {
                  ...prev,
                  purchases: [purchase, ...prev.purchases],
                  inventory: [inventoryItem, ...prev.inventory],
                  costAuditHistory: costAuditRecord
                    ? [costAuditRecord, ...(prev.costAuditHistory || [])]
                    : prev.costAuditHistory || [],
                  parties:
                    hasVendor || !purchase.supplier.trim()
                      ? prev.parties
                      : [
                          ...prev.parties,
                          {
                            id: `vend_${Date.now()}`,
                            type: 'vendor',
                            name: purchase.supplier.trim(),
                            phone: '',
                            city: '',
                            openingBalance: 0,
                          },
                        ],
                };
              }, `Purchase saved: ${purchase.sku} (${purchase.name}, Qty ${purchase.qty})`);
              if (costAuditRecord) {
                syncCostAuditToFirestore(costAuditRecord).catch(() => {});
              }
            }}
            onOpenSticker={(item) => setStickerItem(item)}
            onAddMasterAttribute={handleAddMasterAttribute}
            onAddCategory={handleAddCategory}
            onAddSubCategory={handleAddSubCategory}
          />
        )}

        {activeScreen === 'inventory' && (
          <InventoryScreen
            db={db}
            currentUser={currentUser}
            onUpdateRmbRate={(rate) =>
              updateDatabase(
                (prev) => ({ ...prev, settings: { ...prev.settings, rmbRate: rate } }),
                `Updated RMB to PKR rate: ${rate}`,
              )
            }
            onUpdateItem={(updated) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  inventory: prev.inventory.map((i) => (i.id === updated.id ? updated : i)),
                }),
                `Updated inventory item: ${updated.sku} (${updated.name})`,
              )
            }
            onDeleteItem={(itemId) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  inventory: prev.inventory.filter((i) => i.id !== itemId),
                }),
                `Deleted inventory item ID: ${itemId}`,
              )
            }
            onOpenSticker={(item) => setStickerItem(item)}
            onAddMasterAttribute={handleAddMasterAttribute}
            onAddCostAuditRecord={handleAddCostAuditRecord}
          />
        )}

        {activeScreen === 'ledger_assistant' && <LedgerAssistantScreen db={db} />}

        {activeScreen === 'birthstone_zaicha' && <BirthstoneZaichaScreen />}

        {activeScreen === 'shipments' && (
          <ShipmentsScreen
            db={db}
            currentUser={currentUser}
            onAddShipment={(sh) =>
              updateDatabase(
                (prev) => ({ ...prev, shipments: [sh, ...prev.shipments] }),
                `Added shipment: ${sh.mode} (${sh.detail})`,
              )
            }
            onUpdateShipment={(updated) =>
              updateDatabase(
                (prev) => ({
                  ...prev,
                  shipments: prev.shipments.map((s) => (s.id === updated.id ? updated : s)),
                }),
                `Updated shipment: ${updated.mode} (${updated.detail})`,
              )
            }
            onUpdateShipmentPaid={(id, paid) =>
              updateDatabase((prev) => ({
                ...prev,
                shipments: prev.shipments.map((s) => (s.id === id ? { ...s, paid } : s)),
              }))
            }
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
        saleReturns={db.saleReturns || []}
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

      {/* Confirm Update With Unsaved Form Changes */}
      {showUpdateConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-[96] flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D4AF37] bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-[#D4AF37]">
              {language === 'ur' ? 'نیا اپڈیٹ آ گیا ہے' : 'New update aa gaya hai'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-200">
              {language === 'ur'
                ? 'آپ کے فارم میں غیر محفوظ تبدیلیاں ہیں۔ اپڈیٹ کرنے سے یہ صفحہ ریفریش ہو جائے گا۔ آپ کا محفوظ ڈیٹا اور لاگ ان برقرار رہے گا۔'
                : 'You have unsaved changes in your form. Updating will refresh the page. Your saved data and login session will remain safe.'}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUpdateConfirmModal(false)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200 min-h-[40px]"
              >
                {language === 'ur' ? 'پہلے محفوظ کریں' : 'Stay & Save'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUpdateConfirmModal(false);
                  executeSafeAppUpdate();
                }}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[40px]"
              >
                {language === 'ur' ? 'اپڈیٹ کریں' : 'Update Karen'}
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
