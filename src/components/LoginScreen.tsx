import React, { useState } from 'react';
import { BookOpen, HelpCircle, LogIn } from 'lucide-react';
import type { CompanySettings, FontSizeOption, LanguageOption, ThemeMode } from '../types/abms';
import { getTranslations } from '../utils/i18n';
import { OWNER_EMAIL } from '../utils/seedData';
import { PWAInstallButton } from './PWAInstallButton';
import { LanguageToggle, ThemeToggle } from './ThemeLangControls';

interface LoginScreenProps {
  companySettings: CompanySettings;
  fontSize: FontSizeOption;
  language: LanguageOption;
  theme: ThemeMode;
  onFontSizeChange: (size: FontSizeOption) => void;
  onLanguageChange: (lang: LanguageOption) => void;
  onToggleTheme: () => void;
  onEmailLogin: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onGoogleLogin: () => Promise<{ ok: boolean; error?: string }>;
  onResetOwnerPasswordRequest: (email: string) => Promise<{ ok: boolean; message: string }>;
  ownerHasPassword: boolean;
  firebaseReady: boolean;
  idleLogoutNotice?: boolean;
  onDismissIdleNotice?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  companySettings,
  fontSize,
  language,
  theme,
  onFontSizeChange,
  onLanguageChange,
  onToggleTheme,
  onEmailLogin,
  onGoogleLogin,
  onResetOwnerPasswordRequest,
  ownerHasPassword,
  firebaseReady,
  idleLogoutNotice = false,
  onDismissIdleNotice,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotResult, setForgotResult] = useState('');
  const [showManual, setShowManual] = useState(false);

  const t = getTranslations(language);
  const isOwnerTypingFirstTime =
    !ownerHasPassword && email.trim().toLowerCase() === OWNER_EMAIL.toLowerCase();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError(t.enterEmailPasswordErr);
      return;
    }
    setBusy(true);
    try {
      const res = await onEmailLogin(email.trim(), password);
      if (!res.ok) {
        setError(res.error || t.invalidCredentialsErr);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await onGoogleLogin();
      if (!res.ok) {
        setError(res.error || t.invalidCredentialsErr);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onResetOwnerPasswordRequest(forgotEmail.trim());
    setForgotResult(res.message);
  };

  return (
    <div className="min-h-screen bg-[#0A1628] text-slate-100 flex flex-col items-center justify-center p-4">
      {/* Top visible controls on Login screen: [ EN | اردو ] and Dark/Light toggle */}
      <div className="w-full max-w-md mb-3 flex items-center justify-end gap-2">
        <LanguageToggle language={language} onChange={onLanguageChange} />
        <ThemeToggle theme={theme} language={language} onToggle={onToggleTheme} />
      </div>

      <div className="w-full max-w-md rounded-2xl border border-[#243B61] bg-[#13233F] p-6 sm:p-8 shadow-xl">
        <div className="flex justify-end mb-1">
          <PWAInstallButton />
        </div>

        <div className="flex flex-col items-center text-center">
          <div className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center rounded-2xl bg-[#0a1628] border border-[#D4AF37]/70 shadow-md overflow-hidden">
            <img
              src="/assets/aistudio/ic_aqsa_launcher_98dccb69.png"
              alt="Aqsa Inventory System"
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="mt-3.5 text-xl sm:text-2xl font-bold tracking-tight text-white">
            {language === 'ur' ? 'اقصٰی انوینٹری سسٹم' : 'Aqsa Inventory System'}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[#D4AF37] font-semibold">
            {t.loginSubtitle}
          </p>
          <p dir="ltr" className="mt-1.5 text-[11px] text-slate-400 leading-tight">
            Developed by Ahmer Iqbal (S.I)
          </p>
        </div>

        {idleLogoutNotice && (
          <div
            role="status"
            className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-950/50 px-3 py-2 text-xs text-amber-200"
          >
            <span>{t.loggedOutIdleMsg}</span>
            {onDismissIdleNotice && (
              <button
                type="button"
                onClick={onDismissIdleNotice}
                className="text-amber-300 font-bold shrink-0"
                aria-label={t.close}
              >
                ×
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-slate-300 mb-1.5">
              {t.emailAddress}
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
              required
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-slate-300 mb-1.5">
              {t.password}
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
              required
            />
          </div>

          {isOwnerTypingFirstTime && (
            <p className="rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-2 text-xs text-[#F5E6B3]">
              {t.firstOwnerHint}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="login-fontsize" className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.fontSize}
              </label>
              <select
                id="login-fontsize"
                value={fontSize}
                onChange={(e) => onFontSizeChange(e.target.value as FontSizeOption)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
              >
                <option value="small">{t.fontSmall}</option>
                <option value="medium">{t.fontMedium}</option>
                <option value="large">{t.fontLarge}</option>
              </select>
            </div>

            <div>
              <label htmlFor="login-language" className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.language}
              </label>
              <select
                id="login-language"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as LanguageOption)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
              >
                <option value="en">EN — English</option>
                <option value="ur">اردو</option>
              </select>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-950/60 px-3 py-2 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-3 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60 transition-colors min-h-[46px]"
          >
            <LogIn className="w-4 h-4" />
            {busy ? t.signingIn : t.loginBtn}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-3 text-sm font-semibold text-white hover:border-[#D4AF37] disabled:opacity-60 transition-colors min-h-[46px]"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
              />
            </svg>
            {t.googleSignIn}
            {!firebaseReady && <span className="text-[11px] text-slate-400">{t.localMode}</span>}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-[#243B61] pt-4 text-xs">
          <button
            type="button"
            onClick={() => {
              setForgotResult('');
              setShowForgot(true);
            }}
            className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#D4AF37] min-h-[40px]"
          >
            <HelpCircle className="w-4 h-4" />
            {t.forgotPassword}
          </button>
          <button
            type="button"
            onClick={() => setShowManual(true)}
            className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#D4AF37] min-h-[40px]"
          >
            <BookOpen className="w-4 h-4" />
            {t.userManual}
          </button>
        </div>
      </div>

      {showForgot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#243B61] bg-[#13233F] p-6">
            <h2 className="text-base font-bold text-white">{t.forgotPassword}</h2>
            <p className="mt-1 text-xs text-slate-300">{t.forgotPasswordDesc}</p>
            <form onSubmit={handleForgotSubmit} className="mt-4 space-y-3">
              <input
                type="email"
                dir="ltr"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder={t.emailAddress}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white"
                required
              />
              {forgotResult && (
                <p className="rounded-lg bg-[#0A1628] p-2.5 text-xs text-[#D4AF37]">{forgotResult}</p>
              )}
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="rounded-lg border border-[#243B61] px-4 py-2 text-xs text-slate-300 min-h-[40px]"
                >
                  {t.close}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[40px]"
                >
                  {t.checkSendReset}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showManual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-xl border border-[#243B61] bg-[#13233F] p-6">
            <h2 className="text-lg font-bold text-[#D4AF37]">
              {t.manualTitle} — {companySettings.companyName}
            </h2>
            {language === 'ur' ? (
              <div className="mt-4 space-y-3 text-xs text-slate-200 leading-relaxed">
                <p>
                  <strong>1. مالک لاگ ان:</strong> مالک کا ای میل{' '}
                  <span className="font-mono-num text-[#D4AF37]">{OWNER_EMAIL}</span> مکمل اختیارات رکھتا ہے۔ گوگل یا پاس ورڈ سے لاگ ان کریں۔
                </p>
                <p>
                  <strong>2. عملے کی رسائی:</strong> مالک ترتیبات میں جا کر عملے کے اکاؤنٹ اور اجازتیں مقرر کر سکتا ہے۔
                </p>
                <p>
                  <strong>3. روزانہ اندراج:</strong> ڈیش بورڈ سے نقد فروخت، کسٹمر سے وصولی، وینڈر کو ادائیگی، اور اخراجات کا فوری اندراج کریں۔
                </p>
                <p>
                  <strong>4. زبان اور تھیم:</strong> اوپر والے بٹن سے انگریزی یا اردو اور لائٹ یا ڈارک موڈ کسی بھی وقت تبدیل کریں۔
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-xs text-slate-200 leading-relaxed">
                <p>
                  <strong>1. Owner Login:</strong> Owner email{' '}
                  <span className="font-mono-num text-[#D4AF37]">{OWNER_EMAIL}</span> has full locked access. Sign in with Google Sign-In or set your Owner password on first login.
                </p>
                <p>
                  <strong>2. Staff Access:</strong> Owner creates staff accounts in Settings &gt; Role Assign and ticks allowed screens, reports (1–13), and permissions.
                </p>
                <p>
                  <strong>3. Rozana Entry:</strong> Use the 4 big Dashboard buttons for Cash Sale, Customer Receiving, Vendor Payment, and Expense.
                </p>
                <p>
                  <strong>4. Theme &amp; Language:</strong> Switch Light/Dark mode and EN/اردو anytime from the top header, login screen, menu, or Settings.
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="mt-5 w-full rounded-lg bg-[#D4AF37] py-2.5 text-sm font-bold text-[#0A1628]"
            >
              {t.closeManual}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
