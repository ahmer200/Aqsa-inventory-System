import React, { useMemo, useState } from 'react';
import { BookOpen, Search, ShieldCheck, Wrench, X } from 'lucide-react';
import type { LanguageOption } from '../types/abms';
import { APP_VERSION, AUTHORIZED_EXCEL_EMAIL } from '../utils/appVersion';
import { getTranslations } from '../utils/i18n';
import { OWNER_EMAIL } from '../utils/seedData';

interface ManualSection {
  id: string;
  titleEn: string;
  titleUr: string;
  keywords: string;
  contentEn: React.ReactNode;
  contentUr: React.ReactNode;
}

interface UserManualModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: LanguageOption;
  companyName: string;
}

export const UserManualModal: React.FC<UserManualModalProps> = ({
  isOpen,
  onClose,
  language,
  companyName,
}) => {
  const [query, setQuery] = useState('');
  const isUr = language === 'ur';
  const t = getTranslations(language);

  const sections: ManualSection[] = useMemo(
    () => [
      {
        id: 'owner_login',
        titleEn: '1. Owner Login',
        titleUr: '1. مالک لاگ ان',
        keywords: 'owner login email password google مالک لاگ ان پاس ورڈ گوگل',
        contentEn: (
          <p>
            Owner email <span className="font-mono-num text-[#D4AF37]">{OWNER_EMAIL}</span> has full locked access. Sign in with Google Sign-In or set your Owner password on first login.
          </p>
        ),
        contentUr: (
          <p>
            مالک کا ای میل <span className="font-mono-num text-[#D4AF37]">{OWNER_EMAIL}</span> مکمل اختیارات رکھتا ہے۔ گوگل یا پاس ورڈ سے لاگ ان کریں۔
          </p>
        ),
      },
      {
        id: 'staff_access',
        titleEn: '2. Staff Access',
        titleUr: '2. عملے کی رسائی',
        keywords: 'staff role settings permissions عملہ رسائی ترتیبات',
        contentEn: (
          <p>
            Owner creates staff accounts in Settings &gt; Role Assign and ticks allowed screens, reports (1–13), and permissions.
          </p>
        ),
        contentUr: (
          <p>
            مالک ترتیبات میں جا کر عملے کے اکاؤنٹ اور اجازتیں مقرر کر سکتا ہے۔
          </p>
        ),
      },
      {
        id: 'quick_entry',
        titleEn: '3. Quick Entry & Received Payment',
        titleUr: '3. فوری اندراج اور وصول شدہ ادائیگی',
        keywords:
          'quick entry received payment vendor payment expense today account فوری اندراج وصول شدہ ادائیگی وینڈر ادائیگی اخراجات آج کا حساب',
        contentEn: (
          <div className="space-y-2">
            <p>
              Open <strong>Quick Entry</strong> from the side menu or the Dashboard buttons to record daily transactions:
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>
                <strong>Received Payment:</strong> Select a customer, review their current balance before receiving, and save partial or full payments (Cash, Bank, Easypaisa, JazzCash). Extra amounts are recorded as customer advance with a warning.
              </li>
              <li>
                <strong>Vendor Payment:</strong> Select a vendor, view total payable balance, and record payments. Not counted as an expense or in profit/loss again.
              </li>
              <li>
                <strong>Expense:</strong> Non-refundable daily expenses (Tea, Food, Salaries, Maintenance, Utility Bills, etc.). Owner can add custom categories.
              </li>
              <li>
                <strong>Today&apos;s Account:</strong> View all daily entries in one place with date filters.
              </li>
            </ul>
          </div>
        ),
        contentUr: (
          <div className="space-y-2">
            <p>
              روزانہ کے اندراجات کے لیے سائیڈ مینو یا ڈیش بورڈ سے <strong>فوری اندراج</strong> کھولیں:
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>
                <strong>وصول شدہ ادائیگی:</strong> کسٹمر منتخب کریں، پہلے سے واجب الادا بیلنس دیکھیں، اور جزوی یا مکمل ادائیگی درج کریں۔ زائد رقم ایڈوانس کے طور پر محفوظ ہوتی ہے۔
              </li>
              <li>
                <strong>وینڈر ادائیگی:</strong> وینڈر منتخب کریں، واجب الادا رقم دیکھیں اور ادائیگی درج کریں۔ اسے دوبارہ اخراجات یا نفع نقصان میں شمار نہیں کیا جاتا۔
              </li>
              <li>
                <strong>اخراجات:</strong> ناقابل واپسی روزانہ کے اخراجات (چائے، کھانا، تنخواہیں، بل وغیرہ)۔ مالک نئی کیٹیگری شامل کر سکتا ہے۔
              </li>
              <li>
                <strong>آج کا حساب:</strong> ایک ہی جگہ پر دن کے تمام اندراجات دیکھیں۔
              </li>
            </ul>
          </div>
        ),
      },
      {
        id: 'carry_invoice',
        titleEn: '4. Carry Invoice',
        titleUr: '4. کیری انوائس',
        keywords:
          'carry invoice box bale by sea by air weight rate amount print pdf whatsapp کیری انوائس بکس بیل بحری ہوائی وزن ریٹ رقم پرنٹ واٹس ایپ',
        contentEn: (
          <div className="space-y-2">
            <p>
              Open <strong>Carry Invoice</strong> from the side menu or Dashboard (available to both Owner and Staff).
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>Invoice No generates automatically (<span className="font-mono-num">CI-1001</span>, etc.).</li>
              <li>Enter Date, Customer Name, No. of Box/Bale, Via (By Sea / By Air), Total Weight (kg), Rate (per kg), and optional Note. Amount calculates automatically.</li>
              <li>Carry Invoices do <strong>not</strong> change inventory stock.</li>
              <li>Open any invoice to Print/PDF or share on WhatsApp.</li>
              <li>Owner can add, edit, and delete Carry Invoices. Staff can add and view only.</li>
            </ul>
          </div>
        ),
        contentUr: (
          <div className="space-y-2">
            <p>
              سائیڈ مینو یا ڈیش بورڈ سے <strong>کیری انوائس</strong> کھولیں (مالک اور عملہ دونوں کے لیے دستیاب)۔
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>انوائس نمبر خودکار بنتا ہے (<span className="font-mono-num">CI-1001</span> وغیرہ)۔</li>
              <li>تاریخ، کسٹمر کا نام، بکس/بیل کی تعداد، ذریعہ (بحری راستے سے / ہوائی راستے سے)، کل وزن، ریٹ اور نوٹ درج کریں۔ رقم خودکار نکل آتی ہے۔</li>
              <li>کیری انوائس سے اسٹاک میں کوئی تبدیلی نہیں ہوتی۔</li>
              <li>کسی بھی انوائس کو پرنٹ/پی ڈی ایف کریں یا واٹس ایپ پر شیئر کریں۔</li>
              <li>مالک شامل، ترمیم اور حذف کر سکتا ہے۔ عملہ صرف شامل اور دیکھ سکتا ہے۔</li>
            </ul>
          </div>
        ),
      },
      {
        id: 'excel_download',
        titleEn: '5. Excel Download (Authorized ID Only)',
        titleUr: '5. ایکسل ڈاؤن لوڈ (صرف مجاز آئی ڈی)',
        keywords:
          'excel download workbook report authorized email sheet ایکسل ڈاؤن لوڈ رپورٹ مجاز ای میل شیٹ',
        contentEn: (
          <p>
            Full Excel workbook downloads are strictly locked to the authorized ID{' '}
            <span className="font-mono-num text-[#D4AF37]">{AUTHORIZED_EXCEL_EMAIL}</span>. All other users will not see download buttons and cannot download Excel files.
          </p>
        ),
        contentUr: (
          <p>
            مکمل ایکسل ڈاؤن لوڈ صرف مجاز آئی ڈی{' '}
            <span className="font-mono-num text-[#D4AF37]">{AUTHORIZED_EXCEL_EMAIL}</span> کے لیے کھلا ہے۔ دیگر صارفین کو یہ بٹن نظر نہیں آتا۔
          </p>
        ),
      },
      {
        id: 'auto_update',
        titleEn: '6. Auto Update',
        titleUr: '6. خودکار اپ ڈیٹ',
        keywords:
          'auto update version new update cache refresh safe login خودکار اپ ڈیٹ ورژن نیا اپڈیٹ کیش محفوظ لاگ ان',
        contentEn: (
          <div className="space-y-2">
            <p>
              Current version: <strong className="font-mono-num text-[#D4AF37]">Version {APP_VERSION}</strong> (visible in Settings &gt; App Info).
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>When a new version is published, all copies automatically detect it with no reinstall needed.</li>
              <li>A banner appears saying <strong>New update aa gaya hai</strong> with an <strong>Update Karen</strong> button.</li>
              <li>If you have unsaved form changes, the app warns you before refreshing. Your business data and login session stay completely safe.</li>
            </ul>
          </div>
        ),
        contentUr: (
          <div className="space-y-2">
            <p>
              موجودہ ورژن: <strong className="font-mono-num text-[#D4AF37]">Version {APP_VERSION}</strong> (ترتیبات &gt; ایپ معلومات میں دستیاب)۔
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>نیا ورژن آنے پر تمام کاپیاں خودکار چیک کرتی ہیں، ایپ دوبارہ انسٹال کرنے کی ضرورت نہیں۔</li>
              <li>اسکرین پر پیغام آتا ہے: <strong>نیا اپڈیٹ آ گیا ہے</strong> اور بٹن <strong>اپڈیٹ کریں</strong>۔</li>
              <li>اگر فارم میں غیر محفوظ تبدیلیاں ہوں تو پہلے تنبیہ آتی ہے۔ آپ کا کاروباری ڈیٹا اور لاگ ان محفوظ رہتا ہے۔</li>
            </ul>
          </div>
        ),
      },
      {
        id: 'theme_lang',
        titleEn: '7. Theme & Language',
        titleUr: '7. زبان اور تھیم',
        keywords: 'theme dark light language english urdu rtl زبان تھیم ڈارک لائٹ اردو انگریزی',
        contentEn: (
          <p>
            Switch Light/Dark mode and EN/اردو anytime from the top header, login screen, menu, or Settings.
          </p>
        ),
        contentUr: (
          <p>
            اوپر والے بٹن سے انگریزی یا اردو اور لائٹ یا ڈارک موڈ کسی بھی وقت تبدیل کریں۔
          </p>
        ),
      },
      {
        id: 'auto_resolve',
        titleEn: '8. Auto Resolve',
        titleUr: '8. مسئلہ خود ٹھیک کریں',
        keywords:
          'auto resolve fix problem stuck white screen loading old version cache login error tick list safe data مسئلہ خود ٹھیک کریں سفید اسکرین اٹک لوڈ پرانا ورژن کیش لاگ ان ایرر ٹک ڈیٹا محفوظ',
        contentEn: (
          <div className="space-y-2">
            <p className="font-semibold text-[#D4AF37]">
              When to use Auto Resolve:
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>When the app gets stuck or freezes.</li>
              <li>When you see a white screen or loading never finishes.</li>
              <li>When the app shows an old version after an update.</li>
              <li>When login behaves strangely or session seems expired.</li>
            </ul>
            <p className="font-semibold text-[#D4AF37] pt-1">
              Where to find it:
            </p>
            <p>
              Open the side menu and tap <strong>Auto Resolve</strong> (available for both Owner and Staff). Owner can also open it from <strong>Settings</strong>.
            </p>
            <p className="font-semibold text-[#D4AF37] pt-1">
              What happens when you tap it:
            </p>
            <ol className="list-decimal ps-5 space-y-1">
              <li>Checks your internet connection.</li>
              <li>Checks the server connection (auto retries 3 times if needed).</li>
              <li>Fixes stuck loading / white screen states.</li>
              <li>Clears old browser cache and checks for a new app version.</li>
              <li>Checks your login session and safely clears expired sessions.</li>
              <li>Retries saving / syncing pending entries.</li>
              <li>Checks Theme &amp; Language settings and fixes corrupted values to default Light + English.</li>
              <li>Cleans temporary storage files.</li>
            </ol>
            <p className="font-semibold text-[#D4AF37] pt-1">
              What the tick list means:
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li><strong>✓ Green tick:</strong> Step is healthy or fixed automatically.</li>
              <li><strong>✗ Red cross:</strong> Step needs attention (read the simple message and screenshot the small error code if needed).</li>
            </ul>
            <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-emerald-200 font-medium flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Important:</strong> Auto Resolve NEVER deletes your business data. Customers, vendors, items, stock, entries, and balances always stay completely safe. Only cache and temporary files are cleared.
              </span>
            </p>
          </div>
        ),
        contentUr: (
          <div className="space-y-2">
            <p className="font-semibold text-[#D4AF37]">
              مسئلہ خود ٹھیک کریں کب استعمال کریں:
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>جب ایپ اٹک جائے یا کام کرنا بند کر دے۔</li>
              <li>جب سفید اسکرین نظر آئے یا لوڈنگ ختم نہ ہو۔</li>
              <li>جب اپ ڈیٹ کے بعد بھی پرانا ورژن نظر آئے۔</li>
              <li>جب لاگ ان میں مسئلہ آئے یا سیشن ختم لگے۔</li>
            </ul>
            <p className="font-semibold text-[#D4AF37] pt-1">
              یہ کہاں ملے گا:
            </p>
            <p>
              سائیڈ مینو کھولیں اور <strong>مسئلہ خود ٹھیک کریں</strong> دبائیں (مالک اور عملہ دونوں کے لیے دستیاب ہے)۔ مالک اسے <strong>ترتیبات</strong> سے بھی کھول سکتا ہے۔
            </p>
            <p className="font-semibold text-[#D4AF37] pt-1">
              دبانے پر کیا ہوگا:
            </p>
            <ol className="list-decimal ps-5 space-y-1">
              <li>انٹرنیٹ کنکشن کی جانچ ہوگی۔</li>
              <li>سرور کنکشن کی جانچ ہوگی (ضرورت پر 3 بار خودکار کوشش)۔</li>
              <li>اٹکی ہوئی یا سفید اسکرین کی خرابی درست کی جائے گی۔</li>
              <li>پرانا کیش صاف ہوگا اور نیا ورژن چیک ہوگا۔</li>
              <li>لاگ ان سیشن کی جانچ ہوگی اور غلط سیشن صاف ہوگا۔</li>
              <li>زیر التواء اندراجات دوبارہ محفوظ اور سنک کرنے کی کوشش ہوگی۔</li>
              <li>تھیم اور زبان کی ترتیبات چیک ہوں گی، خرابی ہو تو لائٹ اور انگریزی پر درست ہوں گی۔</li>
              <li>عارضی اسٹوریج کی صفائی ہوگی۔</li>
            </ol>
            <p className="font-semibold text-[#D4AF37] pt-1">
              ٹک لسٹ کا مطلب:
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li><strong>✓ سبز ٹک:</strong> یہ حصہ بالکل ٹھیک ہے یا خودکار درست ہو گیا ہے۔</li>
              <li><strong>✗ سرخ کراس:</strong> اس حصے میں مسئلہ ہے (سادہ پیغام پڑھیں اور ضرورت پڑنے پر نیچے چھوٹے ایرر کوڈ کا اسکرین شاٹ بھیجیں)۔</li>
            </ul>
            <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-emerald-200 font-medium flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>اہم بات:</strong> اس سے آپ کا کاروباری ڈیٹا ہرگز حذف نہیں ہوتا۔ کسٹمرز، وینڈرز، آئٹمز، اسٹاک، اندراجات اور بیلنس مکمل محفوظ رہتے ہیں۔ صرف کیش اور عارضی فائلیں صاف ہوتی ہیں۔
              </span>
            </p>
          </div>
        ),
      },
    ],
    [],
  );

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter((s) =>
      `${s.titleEn} ${s.titleUr} ${s.keywords}`.toLowerCase().includes(q),
    );
  }, [query, sections]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.manualTitle}
      className="no-print fixed inset-0 z-[105] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border border-[#243B61] bg-[#13233F] p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#243B61]">
          <h2 className="text-lg font-bold text-[#D4AF37] flex items-center gap-2 min-w-0">
            <BookOpen className="w-5 h-5 shrink-0" />
            <span className="truncate">
              {t.manualTitle} — {companyName}
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Manual Search */}
        <div className="mt-3 relative">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isUr
                ? 'رہنما میں تلاش کریں (مثلاً مسئلہ، Auto Resolve)...'
                : 'Search manual (e.g. Auto Resolve, مسئلہ)...'
            }
            className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] ps-9 pe-3 py-2 text-xs sm:text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none min-h-[42px]"
          />
        </div>

        <div className="mt-4 flex-1 overflow-y-auto space-y-4 pe-1 text-xs text-slate-200 leading-relaxed">
          {filteredSections.length === 0 ? (
            <p className="py-6 text-center text-slate-400">
              {isUr ? 'کوئی متعلقہ حصہ نہیں ملا۔' : 'No matching manual section found.'}
            </p>
          ) : (
            filteredSections.map((sec) => (
              <section
                key={sec.id}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  sec.id === 'auto_resolve'
                    ? 'border-[#D4AF37]/60 bg-[#0A1628]'
                    : 'border-[#243B61] bg-[#0A1628]/70'
                }`}
              >
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  {sec.id === 'auto_resolve' && (
                    <Wrench className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  )}
                  <span>{isUr ? sec.titleUr : sec.titleEn}</span>
                </h3>
                <div>{isUr ? sec.contentUr : sec.contentEn}</div>
              </section>
            ))
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-lg bg-[#D4AF37] py-2.5 text-sm font-bold text-[#0A1628] min-h-[44px]"
        >
          {t.closeManual}
        </button>
      </div>
    </div>
  );
};
