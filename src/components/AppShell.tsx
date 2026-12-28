import React, { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Boxes,
  CalendarCheck,
  Check,
  Copy,
  FileText,
  Gem,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquare,
  Newspaper,
  Receipt,
  RotateCcw,
  Settings,
  Share2,
  Ship,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  UserCheck,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type {
  CompanySettings,
  FontSizeOption,
  LanguageOption,
  ScreenId,
  ThemeMode,
  UserAccount,
} from '../types/abms';
import { canUserViewSaleReturn } from '../utils/calculations';
import { getTranslations, translateScreenLabel, usePopupBackGuard } from '../utils/i18n';
import { PWAInstallButton } from './PWAInstallButton';
import { LanguageToggle, ThemeToggle } from './ThemeLangControls';

interface AppShellProps {
  companySettings: CompanySettings;
  currentUser: UserAccount;
  activeScreen: ScreenId;
  onlineActive: boolean;
  fontSize: FontSizeOption;
  language: LanguageOption;
  theme: ThemeMode;
  onFontSizeChange: (size: FontSizeOption) => void;
  onLanguageChange: (lang: LanguageOption) => void;
  onToggleTheme: () => void;
  onNavigate: (screen: ScreenId) => void;
  onGoBack?: () => void;
  onOpenAutoResolve?: () => void;
  onOpenManual?: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: ScreenId;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'dashboard', icon: LayoutDashboard },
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

export const AppShell: React.FC<AppShellProps> = ({
  companySettings,
  currentUser,
  activeScreen,
  onlineActive,
  fontSize,
  language,
  theme,
  onFontSizeChange,
  onLanguageChange,
  onToggleTheme,
  onNavigate,
  onGoBack,
  onOpenAutoResolve,
  onOpenManual,
  onLogout,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  usePopupBackGuard('mobile_menu_drawer', mobileMenuOpen, () => setMobileMenuOpen(false));
  usePopupBackGuard('share_app_modal', shareModalOpen, () => setShareModalOpen(false));
  const isOwner = currentUser.role === 'Owner';
  const t = getTranslations(language);

  const shareAppLabel = language === 'ur' ? 'ایپ شیئر کریں' : 'Share App';
  const shareTitle = 'Aqsa Inventory System';
  const shareText =
    language === 'ur'
      ? 'Aqsa Inventory System - Business Management System. ایپ یہاں سے کھولیں:'
      : 'Aqsa Inventory System - Business Management System. App yahan se kholen:';
  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const shareCopiedMsg = language === 'ur' ? 'لنک کاپی ہو گیا' : 'Link copy ho gaya';
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;

  const copyShareUrl = async (): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleShareApp = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Non-abort error (e.g., blocked by iframe/browser policy): fall through to copy + WhatsApp fallback
      }
    }
    const copied = await copyShareUrl();
    setShareCopied(copied);
    setShareModalOpen(true);
  };

  const allowedItems = NAV_ITEMS.filter((item) => {
    if (item.id === 'online' && !onlineActive) return false;
    if (item.id === 'settings') return true;
    if (item.id === 'news_rates') return true;
    if (item.id === 'rozana_entry') return true;
    if (item.id === 'carry_invoice') return true;
    if (item.id === 'invoice_panel') return true;
    if (item.id === 'ledger_assistant') return true;
    if (item.id === 'birthstone_zaicha') return true;
    if (item.id === 'sale_return') return canUserViewSaleReturn(currentUser);
    if (isOwner) return true;
    return currentUser.allowedScreens.includes(item.id);
  });

  const mobileBottomIds: ScreenId[] = onlineActive
    ? ['dashboard', 'rozana_entry', 'sale', 'inventory', 'online']
    : ['dashboard', 'rozana_entry', 'sale', 'inventory', 'chat'];

  const mobileBottomItems = allowedItems.filter((item) =>
    mobileBottomIds.includes(item.id),
  );

  const fontClass =
    fontSize === 'small'
      ? 'abms-font-small'
      : fontSize === 'large'
      ? 'abms-font-large'
      : 'abms-font-medium';

  const roleLabel = currentUser.role === 'Owner' ? t.owner : t.staff;

  return (
    <div className={`min-h-screen bg-[#0A1628] text-slate-100 flex ${fontClass}`}>
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-[#243B61] bg-[#0A1628]">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#243B61]">
          {companySettings.logoUrl ? (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white p-0.5 border border-[#D4AF37]/60 overflow-hidden">
              <img
                src={companySettings.logoUrl}
                alt={companySettings.companyName}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/50 bg-[#13233F] text-[#D4AF37]">
              <Gem className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{companySettings.companyName}</p>
            <p className="text-[11px] text-[#D4AF37] truncate">
              {language === 'ur' ? 'اقصٰی انوینٹری سسٹم' : 'Aqsa Inventory System'}
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
          {allowedItems.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            const label = translateScreenLabel(item.id, language);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors min-h-[42px] whitespace-nowrap ${
                  active
                    ? 'bg-[#D4AF37] text-[#0A1628] font-bold'
                    : 'text-slate-300 hover:bg-[#13233F] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleShareApp}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors min-h-[42px] whitespace-nowrap text-slate-300 hover:bg-[#13233F] hover:text-white"
          >
            <Share2 className="w-4 h-4 shrink-0 text-[#D4AF37]" />
            <span className="truncate">{shareAppLabel}</span>
          </button>
          {onOpenAutoResolve && (
            <button
              type="button"
              onClick={onOpenAutoResolve}
              className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors min-h-[42px] whitespace-nowrap text-slate-300 hover:bg-[#13233F] hover:text-white"
            >
              <Wrench className="w-4 h-4 shrink-0 text-[#D4AF37]" />
              <span className="truncate">
                {language === 'ur' ? 'مسئلہ خود ٹھیک کریں' : 'Auto Resolve'}
              </span>
            </button>
          )}
          {onOpenManual && (
            <button
              type="button"
              onClick={onOpenManual}
              className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors min-h-[42px] whitespace-nowrap text-slate-300 hover:bg-[#13233F] hover:text-white"
            >
              <BookOpen className="w-4 h-4 shrink-0 text-[#D4AF37]" />
              <span className="truncate">{t.userManual}</span>
            </button>
          )}
        </nav>

        <div className="border-t border-[#243B61] p-4 space-y-3 bg-[#13233F]/50">
          {/* Menu Appearance & Language Controls */}
          <div className="flex items-center justify-between gap-2">
            <LanguageToggle language={language} onChange={onLanguageChange} />
            <ThemeToggle theme={theme} language={language} onToggle={onToggleTheme} />
          </div>

          <div className="text-xs">
            <p className="font-bold text-white truncate">{currentUser.name}</p>
            <p className="text-[#D4AF37] font-semibold">{roleLabel}</p>
            <p className="text-slate-400 truncate" dir="ltr">
              {currentUser.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[40px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.logout}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:pl-64 min-w-0 pb-20 md:pb-0">
        {/* Top Header — visible on every screen after login */}
        <header className="no-print sticky top-0 z-30 h-14 border-b border-[#243B61] bg-[#0A1628]/95 backdrop-blur px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label={t.openMenu}
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-1 text-slate-200 hover:text-[#D4AF37] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
            {companySettings.logoUrl && (
              <div className="md:hidden flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white p-0.5 border border-[#D4AF37]/50 overflow-hidden">
                <img
                  src={companySettings.logoUrl}
                  alt={companySettings.companyName}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            )}
            {onGoBack && activeScreen !== 'dashboard' && (
              <button
                type="button"
                aria-label={t.back}
                title={t.back}
                onClick={onGoBack}
                className="inline-flex items-center justify-center rounded-lg border border-[#243B61] bg-[#13233F] px-2 py-1 text-slate-200 hover:border-[#D4AF37] min-h-[34px] min-w-[34px] shrink-0"
              >
                <ArrowLeft className={`w-4 h-4 ${language === 'ur' ? 'rotate-180' : ''}`} />
              </button>
            )}
            <div className="min-w-0 flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-white truncate">
                {translateScreenLabel(activeScreen, language)}
              </h1>
              <span className="hidden xl:inline text-xs text-slate-400 truncate">
                · {companySettings.companyName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton className="hidden lg:inline-flex" />
            <LanguageToggle language={language} onChange={onLanguageChange} />
            <ThemeToggle theme={theme} language={language} onToggle={onToggleTheme} />
            <label htmlFor="header-fontsize" className="sr-only">
              {t.fontSize}
            </label>
            <select
              id="header-fontsize"
              value={fontSize}
              onChange={(e) => onFontSizeChange(e.target.value as FontSizeOption)}
              className="hidden sm:block rounded-lg border border-[#243B61] bg-[#13233F] px-2 py-1 text-xs text-slate-200 min-h-[34px]"
            >
              <option value="small">{t.fontSmall}</option>
              <option value="medium">{t.fontMedium}</option>
              <option value="large">{t.fontLarge}</option>
            </select>
            <button
              type="button"
              onClick={onLogout}
              title={t.logout}
              className="inline-flex items-center gap-1 rounded-lg border border-[#243B61] bg-[#13233F] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[34px] whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.logout}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[#243B61] bg-[#0A1628]/95 backdrop-blur flex items-center justify-around px-1"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = activeScreen === item.id;
          const label = translateScreenLabel(item.id, language);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] ${
                active ? 'text-[#D4AF37]' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-0.5 truncate max-w-[68px]">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Drawer for all allowed screens */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print md:hidden fixed inset-0 z-50 bg-black/75 flex"
        >
          <div className="w-72 bg-[#0A1628] border-r border-[#243B61] h-full flex flex-col p-4">
            <div className="flex items-center justify-between border-b border-[#243B61] pb-3 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {companySettings.logoUrl && (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white p-0.5 border border-[#D4AF37]/50 overflow-hidden">
                    <img
                      src={companySettings.logoUrl}
                      alt={companySettings.companyName}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{companySettings.companyName}</p>
                  <p className="text-xs text-[#D4AF37] truncate">
                    {currentUser.name} ({roleLabel})
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={t.closeMenu}
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-3 border-b border-[#243B61] flex items-center justify-between gap-2">
              <LanguageToggle language={language} onChange={onLanguageChange} />
              <ThemeToggle theme={theme} language={language} onToggle={onToggleTheme} showLabel />
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-1">
              {allowedItems.map((item) => {
                const Icon = item.icon;
                const active = activeScreen === item.id;
                const label = translateScreenLabel(item.id, language);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium min-h-[44px] ${
                      active
                        ? 'bg-[#D4AF37] text-[#0A1628] font-bold'
                        : 'text-slate-200 hover:bg-[#13233F]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleShareApp();
                }}
                className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium min-h-[44px] text-slate-200 hover:bg-[#13233F]"
              >
                <Share2 className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                <span className="truncate">{shareAppLabel}</span>
              </button>
              {onOpenAutoResolve && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAutoResolve();
                  }}
                  className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium min-h-[44px] text-slate-200 hover:bg-[#13233F]"
                >
                  <Wrench className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                  <span className="truncate">
                    {language === 'ur' ? 'مسئلہ خود ٹھیک کریں' : 'Auto Resolve'}
                  </span>
                </button>
              )}
              {onOpenManual && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenManual();
                  }}
                  className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium min-h-[44px] text-slate-200 hover:bg-[#13233F]"
                >
                  <BookOpen className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                  <span className="truncate">{t.userManual}</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onLogout();
              }}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#243B61] bg-[#13233F] py-2.5 text-xs font-semibold text-white min-h-[44px]"
            >
              <LogOut className="w-4 h-4" />
              {t.logoutSwitchUser}
            </button>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Share App Fallback Modal (Clipboard + WhatsApp) */}
      {shareModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={shareAppLabel}
          className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setShareModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#243B61] bg-[#13233F] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
                {shareAppLabel}
              </h2>
              <button
                type="button"
                aria-label={t.close}
                onClick={() => setShareModalOpen(false)}
                className="p-1.5 text-slate-300 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {shareCopied && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-200">
                <Check className="w-4 h-4 shrink-0" />
                <span>{shareCopiedMsg}</span>
              </div>
            )}

            <div className="flex items-center gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2">
              <span dir="ltr" className="flex-1 min-w-0 truncate text-xs font-mono-num text-slate-200">
                {shareUrl}
              </span>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyShareUrl();
                  setShareCopied(ok);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#243B61] bg-[#13233F] px-2.5 py-1 text-xs font-semibold text-[#D4AF37] hover:border-[#D4AF37] shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                {shareCopied ? (language === 'ur' ? 'کاپی ہو گیا' : 'Copied') : (language === 'ur' ? 'کاپی' : 'Copy')}
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <a
                href={whatsappShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-bold text-[#0A1628] hover:opacity-90 transition-opacity min-h-[44px]"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                {language === 'ur' ? 'واٹس ایپ پر شیئر کریں' : 'Share on WhatsApp'}
              </a>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[40px]"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
