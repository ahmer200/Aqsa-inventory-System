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
            Sign in with your Google account to open your private company workspace. Your Owner email has full locked access to configure your company profile, logo, and staff roles.
          </p>
        ),
        contentUr: (
          <p>
            اپنے گوگل اکاؤنٹ سے لاگ ان کر کے اپنی ذاتی کمپنی کا ورک اسپیس کھولیں۔ مالک کے ای میل کو کمپنی پروفائل، لوگو اور عملے کے کردار ترتیب دینے کے مکمل اختیارات حاصل ہیں۔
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
          'carry invoice box ball packets by sea by air shipment customer match lock actual goods consignment service uan tracking weight rate amount print pdf whatsapp کیری انوائس بکس بال پیکٹس بحری ہوائی شپمنٹ کسٹمر اصل سامان کنسائنمنٹ سروس ٹریکنگ وزن ریٹ رقم پرنٹ واٹس ایپ',
        contentEn: (
          <div className="space-y-2">
            <p>
              Open <strong>Carry Invoice</strong> from the side menu or Dashboard (available to both Owner and Staff). It uses a 5-step screen on the left and a live Print preview on the right:
            </p>
            <ol className="list-decimal ps-5 space-y-1">
              <li><strong>Shipment &amp; Mode:</strong> Auto Shipment No (<span className="font-mono-num">SHP-YYYY-NNNNN</span>) and choose <strong>BY SEA</strong> or <strong>BY AIR</strong>.</li>
              <li><strong>Customers in Shipment:</strong> Use <strong>Search Customer</strong> to pick a saved customer (auto-loads name &amp; phone) or click <strong>Add New Customer</strong>.</li>
              <li><strong>Selected Customer:</strong> Link Invoice No (green <strong>Matched</strong> lock badge) and set Delivered Date.</li>
              <li><strong>Actual Goods Received:</strong> Locked Invoice No, <strong>No. of Box / Ball (Packets)</strong>, Total Weight (kg), Rate, and Cargo Freight Charges. Uncheck items not received so only actual goods are billed.</li>
              <li><strong>Consignment Service:</strong> Select TCS, Leopards, M&amp;P, Train, Shalimar Express, Daewoo FastEx, or add a new service. UAN fills automatically on screen (not printed as &ldquo;Auto-filled&rdquo;). Add Tracking ID and Expected Delivery Date, then tap <strong>Generate Carry Invoice</strong>.</li>
            </ol>
            <ul className="list-disc ps-5 space-y-1">
              <li>Carry Invoices do <strong>not</strong> change inventory stock.</li>
              <li>Print/PDF shows your company logo (header &amp; watermark), large company name, <strong>BY SEA / BY AIR</strong> badge, barcode, and signature line.</li>
              <li>Owner can add, edit, and delete Carry Invoices. Staff can add and view only.</li>
            </ul>
          </div>
        ),
        contentUr: (
          <div className="space-y-2">
            <p>
              سائیڈ مینو یا ڈیش بورڈ سے <strong>کیری انوائس</strong> کھولیں (مالک اور عملہ دونوں کے لیے)۔ بائیں طرف 5 مراحل کا فارم اور دائیں طرف لائیو پرنٹ پری ویو نظر آتا ہے:
            </p>
            <ol className="list-decimal ps-5 space-y-1">
              <li><strong>شپمنٹ اور ذریعہ:</strong> شپمنٹ نمبر خودکار بنتا ہے، نیچے سے <strong>BY SEA</strong> یا <strong>BY AIR</strong> منتخب کریں۔</li>
              <li><strong>گاہک کا انتخاب:</strong> <strong>گاہک تلاش کریں</strong> سے محفوظ گاہک چنیں یا <strong>نیا گاہک شامل کریں</strong> دبائیں۔</li>
              <li><strong>منتخب گاہک:</strong> انوائس نمبر لنک کریں (سبز لاک نشان) اور ڈیلیوری تاریخ درج کریں۔</li>
              <li><strong>اصل وصول شدہ سامان:</strong> <strong>بکس / بال (پیکٹس) کی تعداد</strong>، کل وزن، ریٹ اور کارگو کرایہ درج کریں۔ جو سامان نہ ملا ہو اسے اَن چیک کریں۔</li>
              <li><strong>کنسائنمنٹ سروس:</strong> سروس منتخب کریں (UAN خودکار بھر جائے گا)، ٹریکنگ آئی ڈی اور متوقع تاریخ لکھ کر انوائس بنائیں۔</li>
            </ol>
            <ul className="list-disc ps-5 space-y-1">
              <li>کیری انوائس سے اسٹاک میں کوئی تبدیلی نہیں ہوتی۔</li>
              <li>پرنٹ میں آپ کی کمپنی کا لوگو (اوپر اور واٹر مارک)، بڑا کمپنی نام اور <strong>BY SEA / BY AIR</strong> بیج آتا ہے۔</li>
              <li>مالک شامل، ترمیم اور حذف کر سکتا ہے۔ عملہ صرف شامل اور دیکھ سکتا ہے۔</li>
            </ul>
          </div>
        ),
      },
      {
        id: 'opening_accounts',
        titleEn: '5. Cash, Bank, Easypaisa & JazzCash Opening Balance',
        titleUr: '5. کیش، بینک، ایزی پیسہ اور جاز کیش اوپننگ کیسے ڈالیں',
        keywords:
          'opening balance cash in hand bank accounts easypaisa jazzcash account title mobile number total balance اوپننگ بیلنس ہاتھ میں کیش بینک اکاؤنٹس ایزی پیسہ جاز کیش اکاؤنٹ ٹائٹل موبائل نمبر کل بیلنس',
        contentEn: (
          <div className="space-y-2">
            <p>
              Enter and manage Opening Balances from either <strong>Settings &gt; Opening Balance &amp; Accounts</strong> or <strong>Aaj ka Hisab</strong> (Today&apos;s Account):
            </p>
            <ol className="list-decimal ps-5 space-y-1">
              <li><strong>Cash Opening (Cash in Hand):</strong> Enter starting cash amount and Opening Date, then save.</li>
              <li><strong>Bank Accounts:</strong> Add one or more banks with Bank Name, Account Title, Account Number (optional), Opening Balance, and Opening Date.</li>
              <li><strong>Easypaisa Accounts:</strong> Add Account Title, Mobile Number, Opening Balance, and Opening Date.</li>
              <li><strong>JazzCash Accounts:</strong> Add Account Title, Mobile Number, Opening Balance, and Opening Date.</li>
            </ol>
            <ul className="list-disc ps-5 space-y-1">
              <li>Each account calculates live balance separately: <strong>Opening + Received − Vendor Payment − Expense</strong>.</li>
              <li>When entering Bank, Easypaisa, or JazzCash in Quick Entry, you must select which specific account was used.</li>
              <li>Only the <strong>Owner</strong> can add or edit Opening Balances and accounts. <strong>Staff</strong> can view them (read-only).</li>
              <li>If an opening balance is wrong, Owner can edit it anytime and all balances recalculate automatically.</li>
            </ul>
          </div>
        ),
        contentUr: (
          <div className="space-y-2">
            <p>
              اوپننگ بیلنس درج کرنے کے لیے <strong>ترتیبات &gt; اوپننگ بیلنس</strong> یا <strong>آج کا حساب</strong> کھولیں:
            </p>
            <ol className="list-decimal ps-5 space-y-1">
              <li><strong>کیش اوپننگ (ہاتھ میں کیش):</strong> شروع کی نقد رقم اور تاریخ درج کر کے محفوظ کریں۔</li>
              <li><strong>بینک اکاؤنٹس:</strong> ایک یا زیادہ بینک شامل کریں (بینک نام، اکاؤنٹ ٹائٹل، اکاؤنٹ نمبر اختیاری، اوپننگ بیلنس اور تاریخ)۔</li>
              <li><strong>ایزی پیسہ اکاؤنٹس:</strong> اکاؤنٹ ٹائٹل، موبائل نمبر، اوپننگ بیلنس اور تاریخ درج کریں۔</li>
              <li><strong>جاز کیش اکاؤنٹس:</strong> اکاؤنٹ ٹائٹل، موبائل نمبر، اوپننگ بیلنس اور تاریخ درج کریں۔</li>
            </ol>
            <ul className="list-disc ps-5 space-y-1">
              <li>ہر اکاؤنٹ کا بیلنس الگ خودکار بنتا ہے: <strong>اوپننگ + وصولی − وینڈر ادائیگی − اخراجات</strong>۔</li>
              <li>فوری اندراج میں بینک، ایزی پیسہ یا جاز کیش منتخب کرنے پر متعلقہ اکاؤنٹ منتخب کرنا ضروری ہے۔</li>
              <li>صرف <strong>مالک</strong> اوپننگ اور اکاؤنٹس شامل یا ترمیم کر سکتا ہے، <strong>عملہ</strong> صرف دیکھ سکتا ہے۔</li>
            </ul>
          </div>
        ),
      },
      {
        id: 'data_reset_emergency',
        titleEn: '6. Data Reset & Emergency Backup & Reset',
        titleUr: '6. ڈیٹا ری سیٹ اور ایمرجنسی بیک اپ اور ری سیٹ',
        keywords:
          'data reset emergency backup email zip restore gmail password warning ڈیٹا ری سیٹ ایمرجنسی بیک اپ ای میل زپ بحال وارننگ',
        contentEn: (
          <div className="space-y-2">
            <p>
              Both buttons are inside <strong>Settings</strong> at the bottom under Backup &amp; Reset:
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>
                <strong>Data Reset (Red — Owner Only):</strong> Use only when you want to clear business records (sales, purchases, stock, accounts, entries, invoices) and start fresh while keeping login accounts. Requires Warning → type <strong>RESET</strong> → Owner password.
              </li>
              <li>
                <strong>Emergency Backup &amp; Reset (Big Red — Owner &amp; Staff):</strong> Use when you need to safely clear this company&apos;s workspace with a full emailed backup first. It creates a <strong>.zip</strong> containing the full <strong>Excel (.xlsx)</strong> workbook + complete restorable <strong>JSON</strong> snapshot (settings, logo, accounts, Carry Invoices, users, theme, language), emails it via Gmail to your logged-in address, and <strong>ONLY AFTER Gmail confirms delivery</strong> resets this company&apos;s data. Requires Warning → type <strong>EMERGENCY</strong> → password confirmation.
              </li>
            </ul>
            <p className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-red-200 font-medium">
              <strong>Warning:</strong> If backup creation fails or email fails (e.g., no internet or cancelled Gmail permission), <strong>NO data is deleted</strong>. You can also download the ZIP manually from the dialog. Other companies&apos; data is never touched.
            </p>
          </div>
        ),
        contentUr: (
          <div className="space-y-2">
            <p>
              دونوں بٹن <strong>ترتیبات</strong> میں نیچے بیک اپ اور ری سیٹ سیکشن میں موجود ہیں:
            </p>
            <ul className="list-disc ps-5 space-y-1">
              <li>
                <strong>ڈیٹا ری سیٹ (سرخ — صرف مالک):</strong> جب صرف کاروباری ریکارڈ (فروخت، خرید، اسٹاک، اکاؤنٹس، انوائسز) صاف کر کے نیا آغاز کرنا ہو۔ لاگ ان اکاؤنٹس محفوظ رہتے ہیں۔ مراحل: وارننگ → <strong>RESET</strong> لکھیں → مالک کا پاس ورڈ۔
              </li>
              <li>
                <strong>ایمرجنسی بیک اپ اور ری سیٹ (بڑا سرخ — مالک اور عملہ):</strong> پہلے مکمل <strong>.zip</strong> بیک اپ (مکمل ایکسل <strong>.xlsx</strong> + بحال ہونے والی <strong>JSON</strong> فائل جس میں سیٹنگز، لوگو، اکاؤنٹس، کیری انوائسز، صارفین، تھیم اور زبان شامل ہیں) آپ کے لاگ ان ای میل پر بھیجتا ہے، اور <strong>ای میل کنفرم ہونے کے بعد ہی</strong> صرف اسی کمپنی کا ڈیٹا صاف کرتا ہے۔ مراحل: وارننگ → <strong>EMERGENCY</strong> لکھیں → پاس ورڈ۔
              </li>
            </ul>
            <p className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-red-200 font-medium">
              <strong>انتباہ:</strong> اگر بیک اپ یا ای میل فیل ہو جائے (انٹرنیٹ نہ ہو یا اجازت منسوخ ہو) تو <strong>کوئی ڈیٹا حذف نہیں ہوگا</strong>۔ دوسری کمپنیوں کا ڈیٹا کبھی متاثر نہیں ہوتا۔
            </p>
          </div>
        ),
      },
      {
        id: 'excel_download',
        titleEn: '7. Excel Download (Authorized ID Only)',
        titleUr: '7. ایکسل ڈاؤن لوڈ (صرف مجاز آئی ڈی)',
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
        titleEn: '8. Auto Update',
        titleUr: '8. خودکار اپ ڈیٹ',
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
        titleEn: '9. Theme & Language',
        titleUr: '9. زبان اور تھیم',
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
        titleEn: '10. Auto Resolve',
        titleUr: '10. مسئلہ خود ٹھیک کریں',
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
