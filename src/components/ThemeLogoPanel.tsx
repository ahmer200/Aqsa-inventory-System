import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FileText,
  Gem,
  ImagePlus,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Save,
  Sun,
  Trash2,
} from 'lucide-react';
import type { CompanySettings, LanguageOption, ThemeModePreference } from '../types/abms';
import { processLogoImageFile } from '../utils/logoUtils';
import { DEFAULT_COMPANY_LOGO, isOwnerEmail } from '../utils/seedData';
import {
  DARK_THEMES,
  LIGHT_THEMES,
  getThemeDefinition,
  type AppThemeDefinition,
  type ThemeId,
} from '../utils/themes';

interface ThemeLogoPanelProps {
  companySettings: CompanySettings;
  activeThemeId: ThemeId;
  themeModePref: ThemeModePreference;
  currentUserEmail: string;
  language: LanguageOption;
  canEditBranding: boolean;
  onSelectTheme: (themeId: ThemeId) => void;
  onSelectThemeModePref: (pref: ThemeModePreference) => void;
  onSaveLogoSettings: (updates: { logoUrl: string; showLogoOnInvoice: boolean }) => void;
}

const ThemePreviewCard: React.FC<{
  def: AppThemeDefinition;
  selected: boolean;
  language: LanguageOption;
  onSelect: () => void;
}> = ({ def, selected, language, onSelect }) => {
  const p = def.palette;
  return (
    <button
      type="button"
      data-testid={`theme-card-${def.id}`}
      aria-pressed={selected}
      onClick={onSelect}
      className={`group relative flex flex-col rounded-xl border-2 p-2.5 text-left transition-all min-h-[126px] w-full cursor-pointer ${
        selected
          ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/40 shadow-lg'
          : 'border-[#243B61] hover:border-[#D4AF37]/60'
      }`}
    >
      {/* Mini Live Preview Window (renders this card's own palette directly) */}
      <div
        className="w-full rounded-lg overflow-hidden border mb-2.5"
        style={{ backgroundColor: p.bg, borderColor: p.border }}
      >
        {/* Mini Header Bar */}
        <div
          className="h-4 px-1.5 flex items-center justify-between border-b"
          style={{ backgroundColor: p.surface, borderColor: p.border }}
        >
          <div className="flex items-center gap-1">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: p.accent }}
            />
            <span
              className="h-1.5 w-7 rounded-sm"
              style={{ backgroundColor: p.text, opacity: 0.78 }}
            />
          </div>
          <span
            className="h-1.5 w-3 rounded-sm"
            style={{ backgroundColor: p.muted, opacity: 0.7 }}
          />
        </div>

        {/* Mini Body with Card & Accent Button */}
        <div className="p-1.5 grid grid-cols-3 gap-1">
          <div
            className="col-span-2 rounded border p-1.5 space-y-1"
            style={{ backgroundColor: p.surface, borderColor: p.border }}
          >
            <div
              className="h-1.5 w-4/5 rounded-sm"
              style={{ backgroundColor: p.text, opacity: 0.85 }}
            />
            <div
              className="h-1.5 w-3/5 rounded-sm"
              style={{ backgroundColor: p.muted, opacity: 0.75 }}
            />
          </div>
          <div
            className="rounded flex items-center justify-center p-1"
            style={{ backgroundColor: p.accent }}
          >
            <span
              className="h-1.5 w-4 rounded-sm"
              style={{ backgroundColor: p.accentText }}
            />
          </div>
        </div>
      </div>

      {/* Label Row */}
      <div className="flex items-center justify-between gap-1.5 mt-auto w-full">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-white leading-tight truncate">
            {def.name}
          </p>
          <p className="text-[11px] text-slate-400 leading-tight truncate">
            {language === 'ur' ? def.nameUr : `${def.nameUr} · ${def.subtitle}`}
          </p>
        </div>
        {selected && (
          <span
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: p.accent, color: p.accentText }}
            aria-hidden="true"
          >
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </span>
        )}
      </div>
    </button>
  );
};

export const ThemeLogoPanel: React.FC<ThemeLogoPanelProps> = ({
  companySettings,
  activeThemeId,
  themeModePref,
  currentUserEmail,
  language,
  canEditBranding,
  onSelectTheme,
  onSelectThemeModePref,
  onSaveLogoSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [draftLogoUrl, setDraftLogoUrl] = useState<string>(companySettings.logoUrl || '');
  const [draftShowOnInvoice, setDraftShowOnInvoice] = useState<boolean>(
    companySettings.showLogoOnInvoice !== false,
  );
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setDraftLogoUrl(companySettings.logoUrl || '');
    setDraftShowOnInvoice(companySettings.showLogoOnInvoice !== false);
  }, [companySettings.logoUrl, companySettings.showLogoOnInvoice]);

  const activeTheme = getThemeDefinition(activeThemeId);
  const isOwnerMain = isOwnerEmail(currentUserEmail);
  const companyName = companySettings.companyName || 'My Company';
  const savedLogoUrl = companySettings.logoUrl || '';
  const savedShowOnInvoice = companySettings.showLogoOnInvoice !== false;
  const hasUnsavedLogoChanges =
    draftLogoUrl !== savedLogoUrl || draftShowOnInvoice !== savedShowOnInvoice;

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await processLogoImageFile(file);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setDraftLogoUrl(res.dataUrl);
      setStatusMsg(
        language === 'ur'
          ? 'نیا لوگو لوڈ ہو گیا۔ نیچے پیش نظارہ دیکھیں اور "Save Logo Settings" دبائیں۔'
          : 'Naya logo load ho gaya! Neeche preview dekh kar "Save Logo Settings" dabayein.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLogo = () => {
    if (!canEditBranding) return;
    onSaveLogoSettings({
      logoUrl: draftLogoUrl,
      showLogoOnInvoice: draftShowOnInvoice,
    });
    setErrorMsg('');
    setStatusMsg(
      language === 'ur'
        ? 'لوگو اور بل کی سیٹنگ مستقل محفوظ ہو گئی۔'
        : 'Logo aur bill ki setting permanently save ho gayi!',
    );
  };

  const handleRemoveLogo = () => {
    setDraftLogoUrl('');
    setErrorMsg('');
    setStatusMsg(
      language === 'ur'
        ? 'لوگو ہٹا دیا گیا ہے۔ لاگو کرنے کے لیے "Save Logo Settings" دبائیں۔'
        : 'Logo hata diya gaya hai. Save karne ke liye "Save Logo Settings" dabayein.',
    );
  };

  const previewPalette = activeTheme.palette;

  return (
    <div className="space-y-6">
      {/* Scope Info Banner */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0A1628] border border-[#D4AF37]/50 text-[#D4AF37]">
            <Palette className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white">
              {language === 'ur' ? 'تھیم اور کمپنی لوگو' : 'Theme & Company Logo'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {language === 'ur'
                ? 'ہر کمپنی اپنا الگ تھیم اور الگ لوگو منتخب کر سکتی ہے۔ تبدیلی صرف آپ کی کمپنی میں محفوظ ہوتی ہے۔'
                : 'Har company apna alag theme aur apna logo chun sakti hai. Ye tabdeeli sirf is company ke liye save hoti hai.'}
            </p>
          </div>
        </div>
        <div className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-1.5 text-xs text-slate-200">
          {language === 'ur' ? 'موجودہ تھیم: ' : 'Active Theme: '}
          <span className="font-bold text-[#D4AF37]">
            {activeTheme.name} ({activeTheme.nameUr})
          </span>
        </div>
      </div>

      {/* Section 0: Display Mode (Light / Dark / System) — saved per user */}
      <section className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[#D4AF37] shrink-0" />
              Display Mode (Light / Dark / System)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Aap ke apne account ke liye save hoti hai. System chunne par mobile / computer ke mode ke mutabiq rang khud badal jayega.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { id: 'light', label: 'Light', desc: 'Roshan', icon: Sun },
              { id: 'dark', label: 'Dark', desc: 'Gehra', icon: Moon },
              { id: 'system', label: 'System', desc: 'Auto', icon: Monitor },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const selected = themeModePref === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`theme-mode-pref-${opt.id}`}
                aria-pressed={selected}
                onClick={() => onSelectThemeModePref(opt.id)}
                className={`flex flex-col sm:flex-row items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-xs font-bold transition-all min-h-[48px] cursor-pointer ${
                  selected
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-white ring-2 ring-[#D4AF37]/30'
                    : 'border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]/60'
                }`}
              >
                <Icon className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>{opt.label}</span>
                <span className="text-[11px] font-normal text-slate-400">({opt.desc})</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 1: Light Themes (5) */}
      <section className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Sun className="w-4 h-4 text-[#D4AF37] shrink-0" />
            {language === 'ur' ? 'ہلکی تھیمیں (Light — 5)' : 'Light Themes (5)'}
          </h3>
          <span className="text-[11px] text-slate-400">
            {language === 'ur' ? 'دباؤ، فوراً لاگو ہو جائے گی' : 'Tap to apply & save'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {LIGHT_THEMES.map((def) => (
            <ThemePreviewCard
              key={def.id}
              def={def}
              selected={activeTheme.id === def.id}
              language={language}
              onSelect={() => onSelectTheme(def.id)}
            />
          ))}
        </div>
      </section>

      {/* Section 2: Dark Themes (5) */}
      <section className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Moon className="w-4 h-4 text-[#D4AF37] shrink-0" />
            {language === 'ur' ? 'گہری تھیمیں (Dark — 5)' : 'Dark Themes (5)'}
          </h3>
          <span className="text-[11px] text-slate-400">
            {language === 'ur' ? 'صاف اور پڑھنے میں آسان' : 'High contrast & clear'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {DARK_THEMES.map((def) => (
            <ThemePreviewCard
              key={def.id}
              def={def}
              selected={activeTheme.id === def.id}
              language={language}
              onSelect={() => onSelectTheme(def.id)}
            />
          ))}
        </div>
      </section>

      {/* Section 3: Custom Company Logo */}
      <section className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-[#D4AF37] shrink-0" />
              {language === 'ur' ? 'اپنا کمپنی لوگو لگائیں' : 'Apna Company Logo Lagao'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'ur'
                ? 'گول، چکور یا لمبے تمام لوگو بغیر کھنچے صاف نظر آئیں گے (PNG, JPG, WebP, SVG — زیادہ سے زیادہ 4 MB).'
                : 'Gol, chaukor ya lambay sab logos bina khinchay saaf nazar aayenge (PNG, JPG, WebP, SVG — max 4 MB).'}
            </p>
          </div>
          {!canEditBranding && (
            <span className="text-[11px] font-semibold text-amber-300">
              {language === 'ur' ? 'لوگو صرف مالک بدل سکتا ہے' : 'Logo sirf Owner badal sakta hai'}
            </span>
          )}
        </div>

        {/* Upload Controls */}
        <div className="rounded-xl border border-[#243B61] bg-[#0A1628]/70 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex h-24 w-28 shrink-0 items-center justify-center rounded-xl bg-white p-2 border border-[#D4AF37]/60 overflow-hidden mx-auto sm:mx-0">
            {draftLogoUrl ? (
              <img
                src={draftLogoUrl}
                alt={companyName}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-slate-400">
                <Gem className="w-6 h-6" />
                <span className="text-[10px] font-medium">
                  {language === 'ur' ? 'لوگو نہیں' : 'No Logo'}
                </span>
              </div>
            )}
          </div>

          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/*"
                onChange={handleSelectFile}
                className="hidden"
                disabled={!canEditBranding || busy}
              />
              <button
                type="button"
                disabled={!canEditBranding || busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] hover:opacity-90 min-h-[44px] disabled:opacity-50 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 shrink-0" />
                {busy
                  ? language === 'ur'
                    ? 'لوڈ ہو رہا ہے...'
                    : 'Loading...'
                  : language === 'ur'
                  ? 'لوگو لگائیں'
                  : 'Logo Lagao'}
              </button>

              {canEditBranding && draftLogoUrl && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/50 bg-red-950/50 px-4 py-2.5 text-xs font-bold text-red-100 hover:bg-red-950/80 min-h-[44px] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  {language === 'ur' ? 'لوگو ہٹائیں' : 'Logo Hatao'}
                </button>
              )}

              {canEditBranding && isOwnerMain && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftLogoUrl(DEFAULT_COMPANY_LOGO);
                    setErrorMsg('');
                    setStatusMsg('Default company logo wapas aa gaya. Save dabana na bhulein.');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#243B61] bg-[#13233F] px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[44px] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  Default Logo
                </button>
              )}
            </div>

            {/* Bill / Invoice Logo ON/OFF Toggle */}
            <label className="flex items-center justify-between gap-3 rounded-lg border border-[#243B61] bg-[#13233F] px-3.5 py-2.5 cursor-pointer min-h-[44px]">
              <span className="flex items-center gap-2 text-xs font-semibold text-white">
                <FileText className="w-4 h-4 text-[#D4AF37] shrink-0" />
                {language === 'ur'
                  ? 'بل / انوائس پر لوگو دکھائیں'
                  : 'Bill / Invoice par Logo Dikhao'}
              </span>
              <input
                type="checkbox"
                checked={draftShowOnInvoice}
                disabled={!canEditBranding}
                onChange={(e) => setDraftShowOnInvoice(e.target.checked)}
                data-testid="toggle-logo-on-invoice"
                className="h-5 w-5 accent-[#D4AF37] cursor-pointer shrink-0"
              />
            </label>
          </div>
        </div>

        {/* Live Previews: Header, Login, Invoice */}
        <div className="space-y-2.5">
          <p className="text-xs font-bold text-slate-300">
            {language === 'ur' ? 'لائیو پیش نظارہ (Live Preview)' : 'Live Preview (Save se pehle dekh lo)'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 1. Header Preview */}
            <div className="rounded-xl border border-[#243B61] bg-[#0A1628]/60 p-3 space-y-2">
              <p className="text-[11px] font-semibold text-slate-400">
                1. {language === 'ur' ? 'اوپر والی پٹی (Header)' : 'Header Bar'}
              </p>
              <div
                className="rounded-lg border px-2.5 py-2 flex items-center gap-2"
                style={{
                  backgroundColor: previewPalette.surface,
                  borderColor: previewPalette.border,
                  color: previewPalette.text,
                }}
              >
                {draftLogoUrl ? (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white p-0.5 border border-slate-200 overflow-hidden">
                    <img
                      src={draftLogoUrl}
                      alt={companyName}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: previewPalette.bg,
                      color: previewPalette.accent,
                    }}
                  >
                    <Gem className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate" style={{ color: previewPalette.text }}>
                    {companyName}
                  </p>
                  <p className="text-[10px] truncate" style={{ color: previewPalette.muted }}>
                    Dashboard
                  </p>
                </div>
              </div>
            </div>

            {/* 2. Login Screen Preview */}
            <div className="rounded-xl border border-[#243B61] bg-[#0A1628]/60 p-3 space-y-2">
              <p className="text-[11px] font-semibold text-slate-400">
                2. {language === 'ur' ? 'لاگ ان اسکرین' : 'Login Screen'}
              </p>
              <div
                className="rounded-lg border px-3 py-2.5 flex flex-col items-center text-center gap-1.5"
                style={{
                  backgroundColor: previewPalette.surface,
                  borderColor: previewPalette.border,
                }}
              >
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-full border-2 overflow-hidden p-0.5"
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: previewPalette.accent,
                  }}
                >
                  {draftLogoUrl ? (
                    <img
                      src={draftLogoUrl}
                      alt={companyName}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <Gem className="w-5 h-5" style={{ color: previewPalette.accent }} />
                  )}
                </div>
                <p className="text-xs font-bold truncate max-w-full" style={{ color: previewPalette.text }}>
                  {companyName}
                </p>
              </div>
            </div>

            {/* 3. Bill / Invoice Header Preview */}
            <div className="rounded-xl border border-[#243B61] bg-[#0A1628]/60 p-3 space-y-2">
              <p className="text-[11px] font-semibold text-slate-400">
                3. {language === 'ur' ? 'بل / انوائس' : 'Bill / Invoice'}{' '}
                <span className={draftShowOnInvoice ? 'text-emerald-400' : 'text-amber-300'}>
                  ({draftShowOnInvoice ? 'ON' : 'OFF'})
                </span>
              </p>
              <div className="keep-dark-surface rounded-lg border border-slate-300 bg-white px-2.5 py-2 flex items-center gap-2 text-slate-900">
                {draftShowOnInvoice && draftLogoUrl ? (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-white p-0.5 overflow-hidden border border-slate-200">
                    <img
                      src={draftLogoUrl}
                      alt={companyName}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-slate-900 truncate">{companyName}</p>
                  <p className="text-[10px] text-slate-500">
                    {draftShowOnInvoice
                      ? draftLogoUrl
                        ? language === 'ur'
                          ? 'بل پر لوگو نظر آئے گا'
                          : 'Bill par logo nazar aayega'
                        : language === 'ur'
                        ? 'ابھی کوئی لوگو نہیں لگا'
                        : 'Abhi koi logo nahi laga'
                      : language === 'ur'
                      ? 'بل پر لوگو بند ہے'
                      : 'Bill par logo band hai'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-lg border border-red-500/40 bg-red-950/60 px-3 py-2 text-xs text-red-100">
            {errorMsg}
          </p>
        )}
        {statusMsg && (
          <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-100">
            {statusMsg}
          </p>
        )}

        {canEditBranding && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-testid="save-logo-settings-btn"
              onClick={handleSaveLogo}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-bold text-[#0A1628] hover:opacity-90 min-h-[44px] disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0" />
              {language === 'ur' ? 'لوگو سیٹنگ محفوظ کریں' : 'Save Logo Settings'}
            </button>
            {hasUnsavedLogoChanges && (
              <span className="text-xs font-semibold text-amber-300">
                {language === 'ur'
                  ? 'تبدیلی ابھی محفوظ نہیں ہوئی'
                  : 'Tabdeeli save karna baqi hai'}
              </span>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
