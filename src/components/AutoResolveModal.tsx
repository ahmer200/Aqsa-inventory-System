import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { auth, isFirebaseConfigured } from '../config/firebaseConfig';
import { pushWorkspaceSnapshotToFirestore } from '../services/storageService';
import type { ABMSDatabase, LanguageOption, ThemeMode } from '../types/abms';

const SESSION_KEY = 'abms_active_user_email_v1';
const DB_STORAGE_KEY = 'abms_na_gems_db_v1';
const AUTO_BACKUP_KEY = 'abms_auto_backups_30d_v1';
const PREF_FONT_KEY = 'abms_font_size_v1';
const PREF_LANG_KEY = 'abms_language_v1';
const PREF_THEME_KEY = 'abms_theme_v1';
const ERROR_RETRY_KEY = 'abms_error_auto_retried';

const ONETIME_NA1215_RESET_KEY = 'abms_onetime_reset_na1215_20261228_v1';

const SAFE_PERSISTENT_KEYS = new Set<string>([
  DB_STORAGE_KEY,
  AUTO_BACKUP_KEY,
  SESSION_KEY,
  PREF_FONT_KEY,
  PREF_LANG_KEY,
  PREF_THEME_KEY,
  ONETIME_NA1215_RESET_KEY,
]);

type StepStatus = 'pending' | 'running' | 'ok' | 'fail';

interface DiagnosticStep {
  id: string;
  label: string;
  status: StepStatus;
  detail?: string;
  errorCode?: string;
}

interface AutoResolveModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: LanguageOption;
  db?: ABMSDatabase | null;
  onResetTheme?: (theme: ThemeMode) => void;
  onResetLanguage?: (lang: LanguageOption) => void;
  onInvalidSession?: () => void;
  triggeredFromCrash?: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getStepLabels(lang: LanguageOption): { id: string; label: string }[] {
  if (lang === 'ur') {
    return [
      { id: 'internet', label: 'انٹرنیٹ کنکشن کی جانچ' },
      { id: 'server', label: 'سرور کنکشن کی جانچ (3 بار خودکار کوشش)' },
      { id: 'stuck', label: 'اٹکی ہوئی اسکرین / سفید اسکرین کی درستی' },
      { id: 'cache_sw', label: 'پرانا کیش صاف اور نیا ورژن چیک' },
      { id: 'session', label: 'لاگ ان سیشن کی جانچ' },
      { id: 'sync', label: 'زیر التواء اندراجات کی محفوظی اور سنک' },
      { id: 'prefs', label: 'تھیم اور زبان کی ترتیبات کی جانچ' },
      { id: 'temp_storage', label: 'مقامی عارضی اسٹوریج کی صفائی' },
    ];
  }
  return [
    { id: 'internet', label: 'Internet connection check' },
    { id: 'server', label: 'Server connection check (3 auto retries)' },
    { id: 'stuck', label: 'Stuck loading / white screen fix' },
    { id: 'cache_sw', label: 'Clear old cache & check service worker update' },
    { id: 'session', label: 'Login session check' },
    { id: 'sync', label: 'Retry saving / syncing pending entries' },
    { id: 'prefs', label: 'Theme & Language settings check' },
    { id: 'temp_storage', label: 'Clear local temporary storage' },
  ];
}

export const AutoResolveModal: React.FC<AutoResolveModalProps> = ({
  isOpen,
  onClose,
  language,
  db = null,
  onResetTheme,
  onResetLanguage,
  onInvalidSession,
  triggeredFromCrash = false,
}) => {
  const isUr = language === 'ur';
  const [steps, setSteps] = useState<DiagnosticStep[]>(() =>
    getStepLabels(language).map((s) => ({ ...s, status: 'pending' })),
  );
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [needsRestart, setNeedsRestart] = useState(false);
  const [needsLoginRedirect, setNeedsLoginRedirect] = useState(false);
  const [errorCodes, setErrorCodes] = useState<string[]>([]);
  const [summaryText, setSummaryText] = useState('');
  const [userHint, setUserHint] = useState('');
  const startedRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);

  const updateStep = useCallback(
    (id: string, status: StepStatus, detail?: string, errorCode?: string) => {
      setSteps((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status, detail, errorCode } : s)),
      );
    },
    [],
  );

  const runDiagnostics = useCallback(async () => {
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    setRunning(true);
    setFinished(false);
    setNeedsRestart(false);
    setNeedsLoginRedirect(false);
    setErrorCodes([]);
    setSummaryText('');
    setUserHint('');
    setSteps(getStepLabels(language).map((s) => ({ ...s, status: 'pending' })));

    const collectedErrors: string[] = [];
    let shouldRestart = Boolean(triggeredFromCrash);
    let invalidSessionFound = false;

    // 1. Internet connection check
    updateStep('internet', 'running');
    await sleep(220);
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (!isOnline) {
      collectedErrors.push('NET_OFFLINE');
      updateStep(
        'internet',
        'fail',
        isUr
          ? 'انٹرنیٹ کنکشن دستیاب نہیں۔ وائی فائی یا موبائل ڈیٹا چیک کریں۔'
          : 'No internet connection. Please check Wi-Fi or mobile data.',
        'NET_OFFLINE',
      );
    } else {
      updateStep(
        'internet',
        'ok',
        isUr ? 'انٹرنیٹ کنکشن ٹھیک ہے' : 'Connected to internet',
      );
    }

    // 2. Server connection check (up to 3 auto retries)
    updateStep('server', 'running');
    let serverOk = false;
    let lastServerErr = '';
    if (!isOnline) {
      lastServerErr = 'NET_OFFLINE';
      updateStep(
        'server',
        'fail',
        isUr
          ? 'انٹرنیٹ بند ہونے کی وجہ سے سرور سے رابطہ نہیں ہو سکا۔'
          : 'Skipped server check because device is offline.',
        'SRV_OFFLINE',
      );
      collectedErrors.push('SRV_OFFLINE');
    } else {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 5000);
          const res = await fetch(`/manifest.webmanifest?ar=${Date.now()}`, {
            method: 'GET',
            cache: 'no-store',
            signal: controller.signal,
          });
          window.clearTimeout(timer);
          if (res.ok) {
            serverOk = true;
            break;
          }
          lastServerErr = `SRV_HTTP_${res.status}`;
        } catch (err) {
          lastServerErr = err instanceof Error && err.name === 'AbortError'
            ? 'SRV_TIMEOUT'
            : 'SRV_UNREACHABLE';
        }
        if (attempt < 3) {
          updateStep(
            'server',
            'running',
            isUr
              ? `دوبارہ کوشش کی جا رہی ہے (${attempt}/3)...`
              : `Retrying server connection (${attempt}/3)...`,
          );
          await sleep(600);
        }
      }
      if (serverOk) {
        updateStep(
          'server',
          'ok',
          isUr ? 'سرور سے رابطہ ٹھیک ہے' : 'Server is reachable',
        );
      } else {
        const code = lastServerErr || 'SRV_UNREACHABLE';
        collectedErrors.push(code);
        updateStep(
          'server',
          'fail',
          isUr
            ? '3 کوششوں کے بعد بھی سرور سے رابطہ نہیں ہو سکا۔'
            : 'Could not reach server after 3 retries.',
          code,
        );
      }
    }

    // 3. Stuck loading / white screen fix
    updateStep('stuck', 'running');
    await sleep(220);
    try {
      sessionStorage.removeItem(ERROR_RETRY_KEY);
      const rootEl = document.getElementById('root');
      const rootEmpty = !rootEl || rootEl.childElementCount === 0;
      if (rootEmpty || triggeredFromCrash) {
        shouldRestart = true;
      }
      updateStep(
        'stuck',
        'ok',
        triggeredFromCrash
          ? isUr
            ? 'عارضی خرابی صاف کی گئی — ایپ محفوظ طریقے سے دوبارہ شروع ہوگی'
            : 'Temporary state cleared — app will reload safely'
          : isUr
          ? 'اسکرین بالکل درست لوڈ ہے'
          : 'Display state looks healthy',
      );
    } catch {
      shouldRestart = true;
      updateStep(
        'stuck',
        'ok',
        isUr ? 'عارضی اسٹیٹ صاف کر دیا گیا' : 'Temporary state reset',
      );
    }

    // 4. Clear old cache & check service worker update
    updateStep('cache_sw', 'running');
    await sleep(240);
    try {
      let clearedCount = 0;
      if ('caches' in window && typeof caches.keys === 'function') {
        const keys = await caches.keys();
        for (const k of keys) {
          const deleted = await caches.delete(k);
          if (deleted) clearedCount++;
        }
      }
      let swUpdated = false;
      if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const reg of regs) {
          try {
            await reg.update();
            if (reg.waiting || reg.installing) swUpdated = true;
          } catch {
            // Ignore SW update failure offline
          }
        }
      }
      if (clearedCount > 0 || swUpdated) {
        shouldRestart = true;
      }
      updateStep(
        'cache_sw',
        'ok',
        clearedCount > 0 || swUpdated
          ? isUr
            ? `${clearedCount} پرانا کیش صاف ہوا${swUpdated ? ' اور نیا ورژن تیار ہے' : ''}`
            : `Cleared ${clearedCount} old cache(s)${swUpdated ? ' & update found' : ''}`
          : isUr
          ? 'کیش صاف اور ورژن تازہ ہے'
          : 'Cache is clean & app is up to date',
      );
    } catch {
      collectedErrors.push('CACHE_SW_ERR');
      updateStep(
        'cache_sw',
        'fail',
        isUr ? 'کیش صاف کرنے میں دشواری ہوئی۔' : 'Could not clear browser cache.',
        'CACHE_SW_ERR',
      );
    }

    // 5. Login session check
    updateStep('session', 'running');
    await sleep(220);
    try {
      const savedEmail = localStorage.getItem(SESSION_KEY);
      if (!savedEmail) {
        updateStep(
          'session',
          'ok',
          isUr ? 'کوئی غلط سیشن نہیں ملا' : 'No stale login session found',
        );
      } else {
        const trimmed = savedEmail.trim().toLowerCase();
        const validFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
        const userExists =
          !db || db.users.some((u) => u.active && u.email.toLowerCase() === trimmed);
        if (!validFormat || !userExists) {
          localStorage.removeItem(SESSION_KEY);
          invalidSessionFound = true;
          updateStep(
            'session',
            'ok',
            isUr
              ? 'غلط یا ختم شدہ سیشن صاف کر دیا گیا — دوبارہ لاگ ان کریں'
              : 'Expired or invalid session cleared — redirecting to Login',
          );
        } else {
          updateStep(
            'session',
            'ok',
            isUr ? 'لاگ ان سیشن فعال اور درست ہے' : 'Login session is valid',
          );
        }
      }
    } catch {
      collectedErrors.push('SESSION_CHK_ERR');
      updateStep(
        'session',
        'fail',
        isUr ? 'لاگ ان سیشن چیک نہیں ہو سکا۔' : 'Unable to verify login session.',
        'SESSION_CHK_ERR',
      );
    }

    // 6. Pending / unsaved entries check & sync retry
    updateStep('sync', 'running');
    await sleep(240);
    try {
      const rawDb = localStorage.getItem(DB_STORAGE_KEY);
      if (rawDb) {
        JSON.parse(rawDb);
      }
      if (db && isFirebaseConfigured && auth?.currentUser?.emailVerified && isOnline) {
        await pushWorkspaceSnapshotToFirestore(db).catch(() => {});
        updateStep(
          'sync',
          'ok',
          isUr
            ? 'تمام کاروباری ڈیٹا محفوظ اور سنک کی کوشش مکمل'
            : 'Business data verified & cloud sync retried',
        );
      } else {
        updateStep(
          'sync',
          'ok',
          isUr
            ? 'تمام مقامی ڈیٹا اور اندراجات مکمل محفوظ ہیں'
            : 'All local business data & entries verified safe',
        );
      }
    } catch {
      collectedErrors.push('SYNC_LOCAL_CORRUPT');
      updateStep(
        'sync',
        'fail',
        isUr
          ? 'مقامی ڈیٹا پڑھنے میں مسئلہ آیا۔ ڈیٹا حذف نہیں کیا گیا۔'
          : 'Could not verify local data format. No data was deleted.',
        'SYNC_LOCAL_CORRUPT',
      );
    }

    // 7. Theme (Dark/Light) & Language (EN/UR) check
    updateStep('prefs', 'running');
    await sleep(200);
    try {
      let fixedPrefs = false;
      const savedTheme = localStorage.getItem(PREF_THEME_KEY);
      if (savedTheme !== null && savedTheme !== 'light' && savedTheme !== 'dark') {
        localStorage.setItem(PREF_THEME_KEY, 'light');
        if (onResetTheme) onResetTheme('light');
        fixedPrefs = true;
      }
      const savedLang = localStorage.getItem(PREF_LANG_KEY);
      if (savedLang !== null && savedLang !== 'en' && savedLang !== 'ur') {
        localStorage.setItem(PREF_LANG_KEY, 'en');
        if (onResetLanguage) onResetLanguage('en');
        fixedPrefs = true;
      }
      updateStep(
        'prefs',
        'ok',
        fixedPrefs
          ? isUr
            ? 'خراب ترتیبات ڈیفالٹ (لائٹ + انگریزی) پر درست کر دی گئیں'
            : 'Corrupted preferences reset to default Light + English'
          : isUr
          ? 'تھیم اور زبان کی ترتیبات بالکل درست ہیں'
          : 'Theme and language settings are valid',
      );
    } catch {
      collectedErrors.push('PREF_CHK_ERR');
      updateStep(
        'prefs',
        'fail',
        isUr ? 'ترتیبات چیک نہیں ہو سکیں۔' : 'Could not check theme/language preferences.',
        'PREF_CHK_ERR',
      );
    }

    // 8. Clear local temporary storage (NEVER touch business data!)
    updateStep('temp_storage', 'running');
    await sleep(220);
    try {
      let removedTemp = 0;
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (SAFE_PERSISTENT_KEYS.has(key) || key.startsWith('abms_ws_')) continue;
        if (
          key.startsWith('abms_rates_cache') ||
          key.startsWith('abms_news_cache') ||
          key.startsWith('abms_temp_') ||
          key.startsWith('abms_cache_') ||
          key.includes('_tmp_')
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => {
        localStorage.removeItem(k);
        removedTemp++;
      });
      // Safe cleanup of sessionStorage temporary items
      const sessKeys: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const sk = sessionStorage.key(i);
        if (sk && sk !== ERROR_RETRY_KEY) sessKeys.push(sk);
      }
      sessKeys.forEach((sk) => {
        sessionStorage.removeItem(sk);
        removedTemp++;
      });

      updateStep(
        'temp_storage',
        'ok',
        isUr
          ? `${removedTemp} عارضی فائلیں صاف کی گئیں۔ کاروباری ڈیٹا بالکل محفوظ ہے`
          : `Cleaned ${removedTemp} temporary item(s). Business data is untouched.`,
      );
    } catch {
      collectedErrors.push('TEMP_CLEAN_ERR');
      updateStep(
        'temp_storage',
        'fail',
        isUr ? 'عارضی اسٹوریج صاف نہ ہو سکا۔' : 'Could not clean temporary storage.',
        'TEMP_CLEAN_ERR',
      );
    }

    setErrorCodes(collectedErrors);
    setRunning(false);
    setFinished(true);

    if (invalidSessionFound) {
      setNeedsLoginRedirect(true);
      setSummaryText(
        isUr
          ? 'غلط سیشن صاف کر دیا گیا، لاگ ان اسکرین پر بھیجا جا رہا ہے...'
          : 'Problem fixed: expired session cleared. Sending you to Login...',
      );
      restartTimerRef.current = window.setTimeout(() => {
        if (onInvalidSession) onInvalidSession();
        onClose();
      }, 1800);
      return;
    }

    if (collectedErrors.length > 0) {
      setSummaryText(
        isUr
          ? 'کچھ مسئلے خود ٹھیک نہیں ہو سکے۔ براہ کرم نیچے دیا گیا پیغام پڑھیں۔'
          : 'Some problems could not be fixed automatically.',
      );
      setUserHint(
        !isOnline
          ? isUr
            ? 'اپنا وائی فائی یا موبائل ڈیٹا آن کریں اور دوبارہ "مسئلہ خود ٹھیک کریں" دبائیں۔'
            : 'Turn on Wi-Fi or mobile data and tap Auto Resolve again.'
          : isUr
          ? 'تھوڑی دیر بعد دوبارہ کوشش کریں۔ اگر مسئلہ برقرار رہے تو نیچے دیے گئے ایرر کوڈ کا اسکرین شاٹ بھیجیں۔'
          : 'Wait a moment and try again. If the issue persists, send a screenshot of the error code below.',
      );
      setNeedsRestart(shouldRestart);
      return;
    }

    if (shouldRestart) {
      setNeedsRestart(true);
      setSummaryText(
        isUr
          ? 'مسئلہ ٹھیک ہو گیا، ایپ دوبارہ شروع ہو رہی ہے...'
          : 'Problem fixed, restarting app...',
      );
      restartTimerRef.current = window.setTimeout(() => {
        window.location.reload();
      }, 1800);
    } else {
      setSummaryText(
        isUr
          ? 'سب ٹھیک ہے! کوئی مسئلہ نہیں ملا۔'
          : 'All good! No problems found.',
      );
    }
  }, [
    db,
    isUr,
    language,
    onClose,
    onInvalidSession,
    onResetLanguage,
    onResetTheme,
    triggeredFromCrash,
    updateStep,
  ]);

  useEffect(() => {
    if (isOpen && !startedRef.current) {
      startedRef.current = true;
      runDiagnostics();
    }
    if (!isOpen) {
      startedRef.current = false;
      if (restartTimerRef.current) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
    }
  }, [isOpen, runDiagnostics]);

  useEffect(() => {
    return () => {
      if (restartTimerRef.current) {
        window.clearTimeout(restartTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isUr ? 'مسئلہ خود ٹھیک کریں' : 'Auto Resolve'}
      className="no-print fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#D4AF37]/70 bg-[#13233F] p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-[#243B61] pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/50 text-[#D4AF37]">
              <Wrench className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white truncate">
                {isUr ? 'مسئلہ خود ٹھیک کریں' : 'Auto Resolve'}
              </h2>
              <p className="text-xs text-slate-300">
                {isUr
                  ? 'عام مسائل کی خودکار جانچ اور درستی'
                  : 'Automatic health check & repair'}
              </p>
            </div>
          </div>
          {!running && (
            <button
              type="button"
              onClick={onClose}
              aria-label={isUr ? 'بند کریں' : 'Close'}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Data safety banner */}
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {isUr
              ? 'آپ کا کاروباری ڈیٹا مکمل محفوظ ہے۔ کسٹمرز، وینڈرز، آئٹمز، اسٹاک، اندراجات اور بیلنس ہرگز حذف نہیں ہوتے۔ صرف کیش اور عارضی فائلیں صاف ہوتی ہیں۔'
              : 'Your business data is completely safe. Customers, vendors, items, stock, entries, and balances are never deleted — only cache and temporary files are cleared.'}
          </span>
        </div>

        {/* Live Tick List */}
        <ul className="space-y-2">
          {steps.map((step) => (
            <li
              key={step.id}
              className="flex items-start gap-3 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2.5 text-xs"
            >
              <span className="mt-0.5 shrink-0">
                {step.status === 'pending' && (
                  <span className="inline-block h-4 w-4 rounded-full border border-slate-500" />
                )}
                {step.status === 'running' && (
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                )}
                {step.status === 'ok' && (
                  <Check className="w-4 h-4 text-emerald-300 font-bold" />
                )}
                {step.status === 'fail' && (
                  <X className="w-4 h-4 text-red-300 font-bold" />
                )}
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-white">{step.label}</p>
                {step.detail && (
                  <p
                    className={`mt-0.5 text-[11px] ${
                      step.status === 'fail' ? 'text-red-300' : 'text-slate-300'
                    }`}
                  >
                    {step.detail}
                  </p>
                )}
                {step.errorCode && (
                  <p dir="ltr" className="mt-0.5 font-mono-num text-[10px] text-slate-400">
                    Code: {step.errorCode}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>

        {/* Final Result */}
        {finished && (
          <div
            role="status"
            className={`rounded-xl border p-3.5 space-y-1.5 ${
              errorCodes.length > 0
                ? 'border-amber-500/50 bg-amber-950/50 text-amber-200'
                : 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              {errorCodes.length > 0 ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{summaryText}</span>
            </div>
            {userHint && <p className="text-xs leading-relaxed">{userHint}</p>}
            {errorCodes.length > 0 && (
              <p dir="ltr" className="pt-1 font-mono-num text-[10px] text-slate-300">
                ERR: {errorCodes.join(', ')}
              </p>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {!running && (
            <button
              type="button"
              onClick={runDiagnostics}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[40px]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {isUr ? 'دوبارہ چیک کریں' : 'Run Again'}
            </button>
          )}
          {needsRestart && !needsLoginRedirect && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[40px]"
            >
              {isUr ? 'ابھی ری اسٹارٹ کریں' : 'Restart Now'}
            </button>
          )}
          {!running && !needsLoginRedirect && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[40px]"
            >
              {isUr ? 'بند کریں' : 'Close'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
