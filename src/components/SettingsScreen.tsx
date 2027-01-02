import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Download, Palette, Pencil, Plus, RefreshCw, RotateCcw, Shield, Trash2, Upload, Wrench, X } from 'lucide-react';
import { syncAlibabaOrders, testAlibabaConnection } from '../services/alibabaService';
import { syncDarazOrders, testDarazConnection } from '../services/darazService';
import { syncEbayOrders, testEbayConnection } from '../services/ebayService';
import { syncShopifyOrders, testShopifyConnection } from '../services/shopifyService';
import {
  createEmergencyBackupSnapshot,
  getAutoBackupList,
  getEmergencyBackupList,
} from '../services/storageService';
import { APP_VERSION } from '../utils/appVersion';
import type {
  ABMSDatabase,
  CashOpeningBalance,
  CompanySettings,
  MasterDataLists,
  OnlineOrder,
  OnlinePlatformId,
  PaymentAccount,
  PlatformCredentialConfig,
  ReportId,
  ScreenId,
  SubCategoryItem,
  ThemeModePreference,
  UserAccount,
} from '../types/abms';
import { hashPassword, maskSecret, verifyPassword } from '../utils/authCrypto';
import {
  COST_AUDIT_MULTIPLIER,
  canDeleteCategory,
  canDeleteMasterValue,
  canDeleteSubCategory,
  countItemsInSubCategory,
  formatAuditPKR,
  formatCostPerGram,
  restoreDeletedSubCategory,
  softDeleteSubCategory,
} from '../utils/calculations';
import { formatPKTDateTime } from '../utils/dateUtils';
import {
  ALL_REPORTS,
  ALL_SCREENS,
  DEFAULT_COMPANY_LOGO,
  isOwnerEmail,
  REPORT_TITLES,
} from '../utils/seedData';
import { processLogoImageFile } from '../utils/logoUtils';
import type { ThemeId } from '../utils/themes';
import { useUI } from '../utils/i18n';
import { AccountsOpeningPanel } from './AccountsOpeningPanel';
import { EmergencyBackupResetCard } from './EmergencyBackupResetCard';
import { PWAInstallButton } from './PWAInstallButton';
import { LanguageToggle, ThemeToggle } from './ThemeLangControls';
import { ThemeLogoPanel } from './ThemeLogoPanel';

interface SettingsScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onSaveStaff: (staff: UserAccount) => void;
  onUpdateStaffPermissions: (
    staffId: string,
    updates: Partial<Pick<UserAccount['permissions'], 'canDispatch' | 'canCreateSaleReturn'>>,
  ) => void;
  onDeleteStaff: (staffId: string) => void;
  onUpdateCompanySettings: (settings: CompanySettings) => void;
  onUpdateMasterData: (masterData: MasterDataLists) => void;
  onMoveSubCategoryItems?: (
    fromCategory: string,
    fromSubCategory: string,
    toSubCategory: string,
  ) => number;
  onToggleOnlineActive: (active: boolean) => void;
  onSavePlatformConfig: (platform: OnlinePlatformId, config: PlatformCredentialConfig) => void;
  onRemovePlatformConfig: (platform: OnlinePlatformId) => void;
  onLogAudit: (action: string) => void;
  onRestoreBackup: (restored: ABMSDatabase) => void;
  onOpenAutoResolve?: () => void;
  onSaveCashOpening: (opening: CashOpeningBalance) => void;
  onSavePaymentAccount: (account: PaymentAccount) => void;
  onDeletePaymentAccount: (accountId: string) => void;
  onResetCompanyData: () => Promise<void> | void;
  onEmergencyResetAll?: () => Promise<void>;
  activeThemeId: ThemeId;
  themeModePref: ThemeModePreference;
  onSelectTheme: (themeId: ThemeId) => void;
  onSelectThemeModePref: (pref: ThemeModePreference) => void;
  initialTab?: 'roles' | 'accounts' | 'company' | 'appearance' | 'master' | 'online' | 'backup' | 'audit';
}

const PLATFORM_DEFS: {
  id: OnlinePlatformId;
  title: string;
  storeLabel: string;
  fields: { key: string; label: string; secret?: boolean }[];
  manualSteps: string[];
}[] = [
  {
    id: 'daraz',
    title: 'Daraz',
    storeLabel: 'Store Name',
    fields: [
      { key: 'appKey', label: 'App Key', secret: true },
      { key: 'appSecret', label: 'App Secret', secret: true },
      { key: 'accessToken', label: 'Access Token', secret: true },
    ],
    manualSteps: [
      '1) open.daraz.com kholo.',
      '2) Create Account, Daraz Seller email se.',
      '3) Profile complete karo.',
      '4) App Console > Create App, naam Aqsa Inventory.',
      '5) Daraz approve karega, kuch din lag sakte hain.',
      '6) Approve ke baad App Key aur App Secret copy karo.',
      '7) Seller account se permission de kar Access Token lo.',
      '8) Teeno yahan lagao, Attach, phir Test Connection.',
      'Note: App Secret kisi ko mat bhejo.',
    ],
  },
  {
    id: 'ebay',
    title: 'eBay',
    storeLabel: 'Store Name (eBay Username)',
    fields: [
      { key: 'appId', label: 'App ID (Client ID)', secret: true },
      { key: 'devId', label: 'Dev ID', secret: true },
      { key: 'certId', label: 'Cert ID (Client Secret)', secret: true },
      { key: 'ruName', label: 'RuName', secret: false },
    ],
    manualSteps: [
      '1) developer.ebay.com kholo.',
      '2) Sign in/Join apne seller eBay account se.',
      '3) Developer account approve hoga, takreeban 1 din.',
      '4) developer.ebay.com/my/keys kholo.',
      '5) Production kholo, Sandbox mat use karna, asal order Production se aata hai.',
      '6) Create a keyset, title Aqsa Inventory.',
      '7) App ID, Dev ID, Cert ID yahan lagao.',
      '8) eBay par User Tokens > Add eBay Redirect URL me Aqsa Inventory website address lagao, RuName milega, wo bhi lagao.',
      '9) Attach karo, eBay Agree mangega, Agree karte hi seller account jud jayega.',
      'Note: Cert ID kisi ko mat bhejo.',
    ],
  },
  {
    id: 'shopify',
    title: 'Shopify',
    storeLabel: 'Store Address (tumhari-shop.myshopify.com)',
    fields: [
      { key: 'clientId', label: 'Client ID', secret: true },
      { key: 'clientSecret', label: 'Client Secret', secret: true },
    ],
    manualSteps: [
      '1) Shopify login, store address note karo.',
      '2) Shopify Dev Dashboard kholo.',
      '3) Apps > Create app, naam Aqsa Inventory.',
      '4) Scopes: read_orders, read_products, read_inventory.',
      '5) Release dabao.',
      '6) Install app apni shop par.',
      '7) Client ID aur Client Secret milega.',
      '8) Teeno yahan lagao, Attach, Test Connection.',
      'Note: Client Secret kisi ko mat bhejo.',
    ],
  },
  {
    id: 'yuplify',
    title: 'Yuplify',
    storeLabel: 'Store Name',
    fields: [],
    manualSteps: [
      '1) Yuplify API is currently marked "coming soon" on their website.',
      '2) Automatic order syncing will be enabled when Yuplify releases their API.',
      '3) Until then, you can add Yuplify orders manually on the Online Orders screen.',
    ],
  },
  {
    id: 'alibaba',
    title: 'Alibaba',
    storeLabel: 'Store Name',
    fields: [
      { key: 'appKey', label: 'App Key', secret: true },
      { key: 'appSecret', label: 'App Secret', secret: true },
      { key: 'accessToken', label: 'Access Token', secret: true },
    ],
    manualSteps: [
      '1) Alibaba Seller Central login.',
      '2) Alibaba Open Platform par developer account.',
      '3) Create App, naam Aqsa Inventory, Order API permission mango.',
      '4) Approval me kuch din lag sakte hain.',
      '5) App Key aur App Secret milega.',
      '6) Seller permission se Access Token lo.',
      '7) Teeno yahan lagao, Attach, Test Connection.',
      'Note: App Secret kisi ko mat bhejo.',
    ],
  },
];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  db,
  currentUser,
  onSaveStaff,
  onUpdateStaffPermissions,
  onDeleteStaff,
  onUpdateCompanySettings,
  onUpdateMasterData,
  onMoveSubCategoryItems,
  onToggleOnlineActive,
  onSavePlatformConfig,
  onRemovePlatformConfig,
  onLogAudit,
  onRestoreBackup,
  onOpenAutoResolve,
  onSaveCashOpening,
  onSavePaymentAccount,
  onDeletePaymentAccount,
  onResetCompanyData,
  onEmergencyResetAll,
  activeThemeId,
  themeModePref,
  onSelectTheme,
  onSelectThemeModePref,
  initialTab,
}) => {
  const { language, theme, t: ui, setLanguage, toggleTheme } = useUI();
  const [tab, setTab] = useState<'roles' | 'accounts' | 'company' | 'appearance' | 'master' | 'online' | 'backup' | 'audit'>(
    initialTab || 'roles',
  );
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetStep, setResetStep] = useState<1 | 2 | 3>(1);
  const [resetKeyword, setResetKeyword] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [emergencyMsg, setEmergencyMsg] = useState('');
  const [emergencyRefreshKey, setEmergencyRefreshKey] = useState(0);

  const handleTriggerEmergencyBackup = (reason = 'Manual Emergency Backup') => {
    createEmergencyBackupSnapshot(db, reason);
    const bytes = new TextEncoder().encode(JSON.stringify(db, null, 2));
    const blob = new Blob([bytes], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    a.download = `AQSA_Emergency_Backup_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onLogAudit(`Downloaded Emergency Backup (${reason})`);
    setEmergencyRefreshKey((k) => k + 1);
    setEmergencyMsg(
      language === 'ur'
        ? 'ایمرجنسی بیک اپ محفوظ اور ڈاؤن لوڈ ہو گیا۔'
        : 'Emergency Backup saved and downloaded safely.',
    );
  };

  const openResetModal = () => {
    setResetStep(1);
    setResetKeyword('');
    setResetPassword('');
    setResetError('');
    setResetBusy(false);
    setShowResetModal(true);
  };

  const handleProceedResetStep2 = () => {
    setResetError('');
    if (resetKeyword.trim() !== 'RESET') {
      setResetError(
        language === 'ur'
          ? 'جاری رکھنے کے لیے بالکل RESET لکھیں۔'
          : 'Please type RESET exactly to continue.',
      );
      return;
    }
    setResetStep(3);
  };

  const handleConfirmFinalReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    if (currentUser.role !== 'Owner') return;

    if (currentUser.passwordHash && currentUser.passwordSalt) {
      const ok = await verifyPassword(
        resetPassword,
        currentUser.passwordHash,
        currentUser.passwordSalt,
      );
      if (!ok) {
        setResetError(
          language === 'ur'
            ? 'لاگ ان پاس ورڈ غلط ہے۔ دوبارہ کوشش کریں۔'
            : 'Incorrect login password. Please try again.',
        );
        return;
      }
    } else if (resetPassword.trim().toLowerCase() !== currentUser.email.toLowerCase()) {
      setResetError(
        language === 'ur'
          ? 'تصدیق کے لیے اپنا Owner ای میل درج کریں۔'
          : 'Please enter your Owner email to confirm.',
      );
      return;
    }

    setResetBusy(true);
    try {
      handleTriggerEmergencyBackup('Pre-Reset Auto Emergency Backup');
      await onResetCompanyData();
      setShowResetModal(false);
      setResetPassword('');
      setResetKeyword('');
      setEmergencyMsg(
        language === 'ur'
          ? 'کمپنی کا ڈیٹا ری سیٹ ہو گیا ہے۔ آپ کا لاگ ان اکاؤنٹ اور ایمرجنسی بیک اپ محفوظ ہیں۔'
          : 'Company data has been reset. Your login account and Emergency Backup remain safe.',
      );
    } finally {
      setResetBusy(false);
    }
  };

  // Staff state
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPass, setStaffPass] = useState('');
  const [staffScreens, setStaffScreens] = useState<ScreenId[]>(['dashboard', 'sale']);
  const [staffReports, setStaffReports] = useState<ReportId[]>([1, 3]);
  const [canEdit, setCanEdit] = useState(true);
  const [canDelete, setCanDelete] = useState(false);
  const [canChat, setCanChat] = useState(true);
  const [canDispatch, setCanDispatch] = useState(false);
  const [canCreateSaleReturn, setCanCreateSaleReturn] = useState(false);
  const [staffError, setStaffError] = useState('');

  // Company Profile state
  const [compName, setCompName] = useState(db.settings.companyName || '');
  const [compOwnerName, setCompOwnerName] = useState(db.settings.ownerName || '');
  const [compAddress, setCompAddress] = useState(db.settings.address || '');
  const [compPhone, setCompPhone] = useState(db.settings.phone || '');
  const [compOwnerMobile, setCompOwnerMobile] = useState(db.settings.ownerMobile || '');
  const [compPtcl, setCompPtcl] = useState(db.settings.ptclNumber || '');
  const [compAssignedNo, setCompAssignedNo] = useState(db.settings.assignedPersonNumber || '');
  const [compEmail, setCompEmail] = useState(db.settings.email || '');
  const [compCity, setCompCity] = useState(db.settings.city || '');
  const [compNtnGst, setCompNtnGst] = useState(db.settings.ntnGst || '');
  const [compLogoUrl, setCompLogoUrl] = useState(db.settings.logoUrl || '');
  const [compShowLogoOnInvoice, setCompShowLogoOnInvoice] = useState(
    db.settings.showLogoOnInvoice !== false,
  );
  const [compMsg, setCompMsg] = useState('');
  const [compError, setCompError] = useState('');
  useEffect(() => {
    setCompLogoUrl(db.settings.logoUrl || '');
    setCompShowLogoOnInvoice(db.settings.showLogoOnInvoice !== false);
  }, [db.settings.logoUrl, db.settings.showLogoOnInvoice]);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [lowStock, setLowStock] = useState(String(db.settings.lowStockLimit));
  const [rmbRate, setRmbRate] = useState(String(db.settings.rmbRate));
  const [defaultCourier, setDefaultCourier] = useState(String(db.settings.defaultCourierCharges));

  // Master Data state
  type StringMasterKey = Exclude<
    keyof MasterDataLists,
    'subCategories' | 'deletedSubCategories' | 'lastSkuNumber' | 'expenseCategories'
  >;
  const [mdKey, setMdKey] = useState<
    Exclude<keyof MasterDataLists, 'lastSkuNumber' | 'deletedSubCategories' | 'expenseCategories'>
  >('categories');
  const [mdValue, setMdValue] = useState('');
  const [mdWarning, setMdWarning] = useState('');
  const [mdSuccess, setMdSuccess] = useState('');
  const [subCatParent, setSubCatParent] = useState(db.masterData.categories[0] || '');
  const [subCatName, setSubCatName] = useState('');
  const [editingSubCatId, setEditingSubCatId] = useState<string | null>(null);
  const [pendingDeleteSubCat, setPendingDeleteSubCat] = useState<SubCategoryItem | null>(null);
  const [moveTargetSubCat, setMoveTargetSubCat] = useState('');
  const [pendingDeleteMaster, setPendingDeleteMaster] = useState<{
    key: StringMasterKey;
    value: string;
  } | null>(null);

  // Online Platforms UI state
  const [platformDrafts, setPlatformDrafts] = useState<
    Record<OnlinePlatformId, { storeName: string; fields: Record<string, string> }>
  >(() => ({
    daraz: { storeName: db.onlineState.platforms.daraz.storeName, fields: {} },
    ebay: { storeName: db.onlineState.platforms.ebay.storeName, fields: {} },
    shopify: { storeName: db.onlineState.platforms.shopify.storeName, fields: {} },
    yuplify: { storeName: db.onlineState.platforms.yuplify.storeName, fields: {} },
    alibaba: { storeName: db.onlineState.platforms.alibaba.storeName, fields: {} },
  }));
  const [platformStatusMsg, setPlatformStatusMsg] = useState<Record<string, string>>({});
  const [manualModalId, setManualModalId] = useState<OnlinePlatformId | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState('');

  if (currentUser.role !== 'Owner') {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#D4AF37]">
              {language === 'ur' ? 'ترتیبات اور اکاؤنٹس (صرف دیکھیں)' : 'Settings & Accounts (View Only)'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {language === 'ur'
                ? 'اوپننگ بیلنس اور اکاؤنٹس صرف دیکھنے کے لیے ہیں، ترمیم صرف مالک کر سکتا ہے۔'
                : 'Opening Balances and Accounts are view-only for Staff. Only Owner can edit settings.'}
            </p>
          </div>
          {onOpenAutoResolve && (
            <button
              type="button"
              onClick={onOpenAutoResolve}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
            >
              <Wrench className="w-3.5 h-3.5" />
              {language === 'ur' ? 'مسئلہ خود ٹھیک کریں' : 'Auto Resolve'}
            </button>
          )}
        </div>

        <ThemeLogoPanel
          companySettings={db.settings}
          activeThemeId={activeThemeId}
          themeModePref={themeModePref}
          currentUserEmail={currentUser.email}
          language={language}
          canEditBranding={false}
          onSelectTheme={onSelectTheme}
          onSelectThemeModePref={onSelectThemeModePref}
          onSaveLogoSettings={() => {}}
        />

        <AccountsOpeningPanel
          db={db}
          currentUser={currentUser}
          initialTab="opening"
          onSaveCashOpening={onSaveCashOpening}
          onSavePaymentAccount={onSavePaymentAccount}
          onDeletePaymentAccount={onDeletePaymentAccount}
        />

        <EmergencyBackupResetCard
          db={db}
          currentUser={currentUser}
          theme={theme}
          language={language}
          onEmergencyResetAll={async () => {
            if (onEmergencyResetAll) await onEmergencyResetAll();
          }}
          onLogAudit={onLogAudit}
        />
      </div>
    );
  }

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError('');
    if (!staffName.trim() || !staffEmail.trim() || staffPass.length < 4) {
      setStaffError('Name, Email, and Password (min 4 characters) are required.');
      return;
    }
    const cleanEmail = staffEmail.trim().toLowerCase();
    if (cleanEmail === db.settings.ownerEmail.toLowerCase()) {
      setStaffError('Cannot overwrite or demote the locked Owner account.');
      return;
    }
    const { hash, salt } = await hashPassword(staffPass);
    const existing = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    const newStaff: UserAccount = {
      id: existing?.id || `staff_${Date.now()}`,
      name: staffName.trim(),
      email: cleanEmail,
      role: 'Staff',
      passwordHash: hash,
      passwordSalt: salt,
      allowedScreens: staffScreens.filter((s) => s !== 'settings'),
      allowedReports: staffReports,
      permissions: { canEdit, canDelete, canChat, canDispatch, canCreateSaleReturn },
      active: true,
    };
    onSaveStaff(newStaff);
    setStaffName('');
    setStaffEmail('');
    setStaffPass('');
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompError('');
    setCompMsg('');
    const res = await processLogoImageFile(file);
    if (!res.ok) {
      setCompError(res.error);
      return;
    }
    setCompLogoUrl(res.dataUrl);
    setCompMsg('New logo loaded. Click "Save Company Profile" to keep changes.');
  };

  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    setCompError('');
    if (!compName.trim()) {
      setCompError('Company Name is required.');
      return;
    }
    onUpdateCompanySettings({
      ...db.settings,
      companyName: compName.trim(),
      ownerName: compOwnerName.trim(),
      address: compAddress.trim(),
      phone: compPhone.trim(),
      ownerMobile: compOwnerMobile.trim(),
      ptclNumber: compPtcl.trim(),
      assignedPersonNumber: compAssignedNo.trim(),
      email: compEmail.trim(),
      city: compCity.trim(),
      ntnGst: compNtnGst.trim(),
      logoUrl: compLogoUrl,
      showLogoOnInvoice: compShowLogoOnInvoice,
      lowStockLimit: Math.max(0, Number(lowStock) || 0),
      rmbRate: Math.max(0.1, Number(rmbRate) || 39.5),
      defaultCourierCharges: Math.max(0, Number(defaultCourier) || 0),
    });
    setCompMsg('Company Profile saved permanently.');
  };

  const handleAddMasterValue = (e: React.FormEvent) => {
    e.preventDefault();
    if (mdKey === 'subCategories') return;
    const key = mdKey as StringMasterKey;
    const val = mdValue.trim();
    if (!val) return;
    setMdWarning('');
    const currentList = db.masterData[key] || [];
    if (currentList.some((x) => x.toLowerCase() === val.toLowerCase())) {
      setMdWarning(`"${val}" already exists.`);
      return;
    }
    onUpdateMasterData({
      ...db.masterData,
      [key]: [...currentList, val],
    });
    if (key === 'categories' && !subCatParent) {
      setSubCatParent(val);
    }
    setMdValue('');
  };

  const handleRemoveMasterValue = (val: string) => {
    if (mdKey === 'subCategories') return;
    const key = mdKey as StringMasterKey;
    setMdWarning('');
    setMdSuccess('');
    const check = canDeleteMasterValue(key, val, db.masterData, db.inventory, db.purchases);
    if (!check.ok) {
      setMdWarning(check.reason || `Cannot delete "${val}".`);
      return;
    }
    setPendingDeleteMaster({ key, value: val });
  };

  const confirmDeleteMasterValue = () => {
    if (!pendingDeleteMaster) return;
    const { key, value } = pendingDeleteMaster;
    onUpdateMasterData({
      ...db.masterData,
      [key]: (db.masterData[key] || []).filter((x) => x !== value),
    });
    setPendingDeleteMaster(null);
    setMdSuccess(`"${value}" delete ho gaya.`);
  };

  const handleSaveSubCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setMdWarning('');
    setMdSuccess('');
    const parent = subCatParent.trim() || db.masterData.categories[0] || '';
    const cleanName = subCatName.trim();
    if (!parent) {
      setMdWarning('Add or select a parent Category first.');
      return;
    }
    if (!cleanName) return;

    const currentSubs = db.masterData.subCategories || [];
    const duplicate = currentSubs.some(
      (sc) =>
        sc.id !== editingSubCatId &&
        sc.category.trim().toLowerCase() === parent.toLowerCase() &&
        sc.name.trim().toLowerCase() === cleanName.toLowerCase(),
    );
    if (duplicate) {
      setMdWarning(`Sub-Category "${cleanName}" already exists under "${parent}".`);
      return;
    }

    if (editingSubCatId) {
      const updated = currentSubs.map((sc) =>
        sc.id === editingSubCatId ? { ...sc, name: cleanName, category: parent } : sc,
      );
      onUpdateMasterData({ ...db.masterData, subCategories: updated });
      setEditingSubCatId(null);
      setSubCatName('');
      setMdSuccess(`Sub-category "${cleanName}" update ho gayi.`);
      return;
    }

    const newSub: SubCategoryItem = {
      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      category: parent,
    };
    onUpdateMasterData({
      ...db.masterData,
      subCategories: [...currentSubs, newSub],
    });
    setSubCatName('');
    setMdSuccess(`Sub-category "${cleanName}" add ho gayi.`);
  };

  const handleRequestDeleteSubCategory = (subCat: SubCategoryItem) => {
    setMdWarning('');
    setMdSuccess('');
    const otherSubs = (db.masterData.subCategories || []).filter(
      (sc) =>
        sc.id !== subCat.id &&
        sc.category.trim().toLowerCase() === subCat.category.trim().toLowerCase(),
    );
    setMoveTargetSubCat(otherSubs[0]?.name || '__NONE__');
    setPendingDeleteSubCat(subCat);
  };

  const handleConfirmDeleteSubCategory = () => {
    if (!pendingDeleteSubCat) return;
    const check = canDeleteSubCategory(pendingDeleteSubCat, db.inventory, db.purchases);
    if (!check.ok) {
      setMdWarning(check.reason || 'Is sub-category me items hain, is liye delete nahi ho sakti.');
      return;
    }
    const nextMaster = softDeleteSubCategory(
      db.masterData,
      pendingDeleteSubCat.id,
      formatPKTDateTime(),
      currentUser.name,
    );
    onUpdateMasterData(nextMaster);
    if (editingSubCatId === pendingDeleteSubCat.id) {
      setEditingSubCatId(null);
      setSubCatName('');
    }
    setMdSuccess(
      `Sub-category "${pendingDeleteSubCat.name}" (${pendingDeleteSubCat.category}) delete ho kar "Delete Ki Hui" me chali gayi.`,
    );
    setPendingDeleteSubCat(null);
  };

  const handleMoveItemsFromPendingSubCat = () => {
    if (!pendingDeleteSubCat || !onMoveSubCategoryItems) return;
    const targetName = moveTargetSubCat === '__NONE__' ? '' : moveTargetSubCat;
    const moved = onMoveSubCategoryItems(
      pendingDeleteSubCat.category,
      pendingDeleteSubCat.name,
      targetName,
    );
    setMdWarning('');
    setMdSuccess(
      `${moved} item(s) "${pendingDeleteSubCat.name}" se "${
        targetName || 'No Sub-Category'
      }" me move ho gaye. Ab aap isay delete kar sakte hain.`,
    );
  };

  const handleRestoreSubCategory = (subId: string) => {
    setMdWarning('');
    setMdSuccess('');
    const res = restoreDeletedSubCategory(db.masterData, subId);
    if (!res.ok) {
      setMdWarning(res.error || 'Sub-category restore nahi ho saki.');
      return;
    }
    onUpdateMasterData(res.nextMasterData);
    setMdSuccess('Sub-category wapis apni parent category ke neeche aa gayi.');
  };

  const handleAttachPlatform = (platId: OnlinePlatformId) => {
    const draft = platformDrafts[platId];
    const existing = db.onlineState.platforms[platId];
    const mergedFields: Record<string, string> = { ...existing.fields };
    const masked: Record<string, string> = { ...existing.maskedPreview };

    for (const [k, v] of Object.entries(draft.fields)) {
      if (v.trim()) {
        mergedFields[k] = v.trim();
        masked[k] = maskSecret(v.trim());
      }
    }

    const def = PLATFORM_DEFS.find((d) => d.id === platId)!;
    const allFieldsPresent =
      Boolean(draft.storeName.trim()) &&
      def.fields.every((f) => Boolean(mergedFields[f.key]?.trim()));

    onSavePlatformConfig(platId, {
      platform: platId,
      connected: allFieldsPresent,
      storeName: draft.storeName.trim(),
      fields: mergedFields,
      maskedPreview: masked,
    });
    setPlatformDrafts((prev) => ({
      ...prev,
      [platId]: { storeName: draft.storeName.trim(), fields: {} },
    }));
    setPlatformStatusMsg((p) => ({
      ...p,
      [platId]: allFieldsPresent
        ? 'Credentials saved and masked securely.'
        : 'Saved partial fields. Complete all fields to connect.',
    }));
  };

  const handleTestPlatform = async (platId: OnlinePlatformId) => {
    const cfg = db.onlineState.platforms[platId];
    const draft = platformDrafts[platId];
    const mergedCfg: PlatformCredentialConfig = {
      ...cfg,
      storeName: draft.storeName.trim() || cfg.storeName,
      fields: { ...cfg.fields, ...Object.fromEntries(Object.entries(draft.fields).filter(([, v]) => v.trim())) },
    };

    let res = { ok: false, message: 'Pehle API Key lagao, manual parho' };
    if (platId === 'daraz') res = await testDarazConnection(mergedCfg);
    if (platId === 'ebay') res = await testEbayConnection(mergedCfg);
    if (platId === 'shopify') res = await testShopifyConnection(mergedCfg);
    if (platId === 'alibaba') res = await testAlibabaConnection(mergedCfg);
    if (platId === 'yuplify') {
      res = {
        ok: Boolean(mergedCfg.storeName),
        message: mergedCfg.storeName
          ? 'Yuplify store saved. Add orders manually in Online Orders (API coming soon).'
          : 'Please enter a Store Name first.',
      };
    }

    onLogAudit(`Online Test Connection (${platId}): ${res.message}`);
    setPlatformStatusMsg((p) => ({ ...p, [platId]: res.message }));
  };

  const handleSyncPlatform = async (platId: OnlinePlatformId) => {
    const cfg = db.onlineState.platforms[platId];
    let res: { ok: boolean; orders: OnlineOrder[]; message: string } = {
      ok: false,
      orders: [],
      message: 'Pehle API Key lagao, manual parho',
    };
    if (platId === 'daraz') res = await syncDarazOrders(cfg);
    if (platId === 'ebay') res = await syncEbayOrders(cfg);
    if (platId === 'shopify') res = await syncShopifyOrders(cfg);
    if (platId === 'alibaba') res = await syncAlibabaOrders(cfg);

    onLogAudit(`Online Sync Orders (${platId}): ${res.message}`);
    setPlatformStatusMsg((p) => ({ ...p, [platId]: res.message }));
  };

  const handleDownloadBackup = () => {
    const safeDb: ABMSDatabase = {
      ...db,
      // Mask raw API secrets in JSON backup export if desired, or preserve workspace snapshot
      auditLogs: [
        {
          id: `audit_${Date.now()}`,
          time: new Date().toISOString(),
          user: currentUser.name,
          action: 'Manual JSON backup downloaded',
        },
        ...db.auditLogs,
      ],
    };
    const blob = new Blob([JSON.stringify(safeDb, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeCompany = (db.settings.companyName || 'Company').replace(/[^a-zA-Z0-9]+/g, '_');
    a.download = `${safeCompany}_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onLogAudit('Manual JSON backup downloaded');
    setBackupMsg('JSON backup downloaded.');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ABMSDatabase;
      if (!parsed.inventory || !parsed.sales || !parsed.settings) {
        setBackupMsg('Invalid backup JSON file.');
        return;
      }
      onRestoreBackup(parsed);
      setBackupMsg('Backup restored successfully.');
    } catch {
      setBackupMsg('Failed to read backup JSON file.');
    }
    e.target.value = '';
  };

  const autoBackups = getAutoBackupList();
  const activeManualDef = manualModalId
    ? PLATFORM_DEFS.find((d) => d.id === manualModalId) || null
    : null;

  return (
    <div className="space-y-5">
      {/* Appearance & Language */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#D4AF37]">{ui.appearance} &amp; {ui.language}</h2>
          <p className="text-xs text-slate-400">
            {ui.theme}: {theme === 'dark' ? ui.darkMode : ui.lightMode} · {ui.language}:{' '}
            {language === 'ur' ? 'اردو' : 'English'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LanguageToggle language={language} onChange={setLanguage} />
          <ThemeToggle theme={theme} language={language} onToggle={toggleTheme} showLabel />
          {onOpenAutoResolve && (
            <button
              type="button"
              onClick={onOpenAutoResolve}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3 py-1.5 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/10 min-h-[34px] whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              {language === 'ur' ? 'مسئلہ خود ٹھیک کریں' : 'Auto Resolve'}
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#243B61] bg-[#13233F] p-2">
        {(
          language === 'ur'
            ? ([
                { id: 'appearance', label: 'تھیم اور لوگو' },
                { id: 'roles', label: 'عہدے اور رسائی' },
                { id: 'accounts', label: 'اوپننگ بیلنس / اکاؤنٹس' },
                { id: 'company', label: ui.companyProfile },
                { id: 'master', label: 'ماسٹر ڈیٹا' },
                { id: 'online', label: 'آن لائن پلیٹ فارمز' },
                { id: 'backup', label: 'بیک اپ اور ری سیٹ' },
                { id: 'audit', label: 'آڈٹ لاگ اور معلومات' },
              ] as const)
            : ([
                { id: 'appearance', label: 'Theme & Logo' },
                { id: 'roles', label: 'Role Assign' },
                { id: 'accounts', label: 'Opening Balance & Accounts' },
                { id: 'company', label: 'Company Profile' },
                { id: 'master', label: 'Master Data' },
                { id: 'online', label: 'Online Platforms' },
                { id: 'backup', label: 'Backup & Data Reset' },
                { id: 'audit', label: 'Audit Log & App Info' },
              ] as const)
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`settings-tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold min-h-[40px] ${
              tab === t.id ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300 hover:text-white'
            }`}
          >
            {t.id === 'appearance' && <Palette className="w-3.5 h-3.5 shrink-0" />}
            {t.label}
          </button>
        ))}
      </div>

      {/* 0. Theme & Logo (Available for every company independently) */}
      {tab === 'appearance' && (
        <ThemeLogoPanel
          companySettings={db.settings}
          activeThemeId={activeThemeId}
          themeModePref={themeModePref}
          currentUserEmail={currentUser.email}
          language={language}
          canEditBranding={currentUser.role === 'Owner'}
          onSelectTheme={onSelectTheme}
          onSelectThemeModePref={onSelectThemeModePref}
          onSaveLogoSettings={({ logoUrl, showLogoOnInvoice }) => {
            onUpdateCompanySettings({
              ...db.settings,
              logoUrl,
              showLogoOnInvoice,
            });
            setCompLogoUrl(logoUrl);
            setCompShowLogoOnInvoice(showLogoOnInvoice);
          }}
        />
      )}

      {/* 1b. Opening Balance & Accounts (Bank, Easypaisa, JazzCash) */}
      {tab === 'accounts' && (
        <AccountsOpeningPanel
          db={db}
          currentUser={currentUser}
          initialTab="opening"
          onSaveCashOpening={onSaveCashOpening}
          onSavePaymentAccount={onSavePaymentAccount}
          onDeletePaymentAccount={onDeletePaymentAccount}
        />
      )}

      {/* 1. Role Assign */}
      {tab === 'roles' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateStaff}
            className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4"
          >
            <h2 className="text-lg font-bold text-white">Create / Update Staff User</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Staff Name *"
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                required
              />
              <input
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="Staff Email *"
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                required
              />
              <input
                type="password"
                value={staffPass}
                onChange={(e) => setStaffPass(e.target.value)}
                placeholder="Password *"
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                required
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-[#D4AF37] mb-2">Allowed Screens</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs">
                {ALL_SCREENS.filter((s) => s !== 'settings').map((s) => (
                  <label key={s} className="flex items-center gap-2 rounded border border-[#243B61] bg-[#0A1628] px-2.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={staffScreens.includes(s)}
                      onChange={(e) =>
                        setStaffScreens((p) =>
                          e.target.checked ? [...p, s] : p.filter((x) => x !== s),
                        )
                      }
                      className="accent-[#D4AF37]"
                    />
                    <span className="capitalize">{s.replace('_', ' ')}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#D4AF37] mb-2">Allowed Reports (from 13)</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
                {ALL_REPORTS.map((r) => (
                  <label key={r} className="flex items-center gap-2 rounded border border-[#243B61] bg-[#0A1628] px-2.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={staffReports.includes(r)}
                      onChange={(e) =>
                        setStaffReports((p) =>
                          e.target.checked ? [...p, r] : p.filter((x) => x !== r),
                        )
                      }
                      className="accent-[#D4AF37]"
                    />
                    <span>{r}. {REPORT_TITLES[r]}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-semibold text-[#D4AF37]">Permissions (Owner Controlled)</p>
              <div className="flex flex-wrap gap-3">
                <label className="flex items-center gap-2 rounded border border-[#243B61] bg-[#0A1628] px-3 py-2 cursor-pointer">
                  <input type="checkbox" checked={canEdit} onChange={(e) => setCanEdit(e.target.checked)} className="accent-[#D4AF37]" />
                  Can Edit
                </label>
                <label className="flex items-center gap-2 rounded border border-[#243B61] bg-[#0A1628] px-3 py-2 cursor-pointer">
                  <input type="checkbox" checked={canDelete} onChange={(e) => setCanDelete(e.target.checked)} className="accent-[#D4AF37]" />
                  Can Delete
                </label>
                <label className="flex items-center gap-2 rounded border border-[#243B61] bg-[#0A1628] px-3 py-2 cursor-pointer">
                  <input type="checkbox" checked={canChat} onChange={(e) => setCanChat(e.target.checked)} className="accent-[#D4AF37]" />
                  Can Chat
                </label>
                <label className="flex items-center gap-2 rounded border border-[#D4AF37]/50 bg-[#0A1628] px-3 py-2 cursor-pointer text-[#F5E6B3]">
                  <input
                    type="checkbox"
                    checked={canDispatch}
                    onChange={(e) => setCanDispatch(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  Can Dispatch Invoices
                </label>
                <label className="flex items-center gap-2 rounded border border-[#D4AF37]/50 bg-[#0A1628] px-3 py-2 cursor-pointer text-[#F5E6B3]">
                  <input
                    type="checkbox"
                    checked={canCreateSaleReturn}
                    onChange={(e) => setCanCreateSaleReturn(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  Can Create Sale Return
                </label>
              </div>
            </div>

            {staffError && <p className="text-xs text-red-300">{staffError}</p>}

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] min-h-[42px]"
            >
              <Plus className="w-4 h-4" />
              Save Staff Account
            </button>
          </form>

          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5">
            <h3 className="text-base font-bold text-white mb-3">Team Accounts</h3>
            <div className="space-y-2">
              {db.users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#243B61] bg-[#0A1628] p-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-bold text-white flex items-center gap-2">
                      {u.name} · <span className="text-[#D4AF37]">{u.role}</span>
                      {u.locked && <Shield className="w-3.5 h-3.5 text-[#D4AF37]" />}
                    </p>
                    <p className="text-slate-400">{u.email}</p>
                    {u.role === 'Owner' ? (
                      <p className="text-emerald-300">
                        Dispatch: Always ON · Sale Return: Always ON (Locked Owner)
                      </p>
                    ) : (
                      <>
                        <p className="text-slate-400">
                          Screens: {u.allowedScreens.join(', ')} · Reports: {u.allowedReports.join(', ')} ·{' '}
                          {u.permissions.canEdit ? 'Edit ' : ''}
                          {u.permissions.canDelete ? 'Delete ' : ''}
                          {u.permissions.canChat ? 'Chat' : ''}
                        </p>
                        <div className="flex flex-wrap gap-3 pt-1">
                          <label className="inline-flex items-center gap-1.5 rounded border border-[#243B61] bg-[#13233F] px-2.5 py-1.5 cursor-pointer text-slate-100">
                            <input
                              type="checkbox"
                              checked={Boolean(u.permissions.canDispatch)}
                              onChange={(e) =>
                                onUpdateStaffPermissions(u.id, { canDispatch: e.target.checked })
                              }
                              className="accent-[#D4AF37]"
                            />
                            Can Dispatch Invoices
                          </label>
                          <label className="inline-flex items-center gap-1.5 rounded border border-[#243B61] bg-[#13233F] px-2.5 py-1.5 cursor-pointer text-slate-100">
                            <input
                              type="checkbox"
                              checked={Boolean(u.permissions.canCreateSaleReturn)}
                              onChange={(e) =>
                                onUpdateStaffPermissions(u.id, {
                                  canCreateSaleReturn: e.target.checked,
                                })
                              }
                              className="accent-[#D4AF37]"
                            />
                            Can Create Sale Return
                          </label>
                        </div>
                      </>
                    )}
                  </div>
                  {!u.locked && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete staff user ${u.name}?`)) {
                          onDeleteStaff(u.id);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded border border-red-500/40 px-2.5 py-1.5 text-red-300 self-start sm:self-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. Company Profile */}
      {tab === 'company' && (
        <form
          onSubmit={handleSaveCompany}
          className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-5 max-w-3xl"
        >
          <div>
            <h2 className="text-lg font-bold text-white">Company Profile</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Only the Owner can edit logo, company name, owner name, address, and contact details. Changes appear on login, header, dashboard, and every Sale / Sale Return invoice.
            </p>
          </div>

          {/* Company Logo Block */}
          <div className="rounded-xl border border-[#243B61] bg-[#0A1628]/70 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex h-24 w-28 shrink-0 items-center justify-center rounded-xl bg-white p-2 border border-[#D4AF37]/60 overflow-hidden">
              {compLogoUrl ? (
                <img
                  src={compLogoUrl}
                  alt={compName || 'Company Logo'}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-[11px] font-medium text-slate-500 text-center">
                  No logo set
                </span>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-white">Company Logo</p>
              <p className="text-[11px] text-slate-400">
                PNG, JPG, or WebP up to 1 MB. Shown clearly without stretching or cropping.
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[38px]"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Change Logo
                </button>
                {isOwnerEmail(currentUser.email) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompLogoUrl(DEFAULT_COMPANY_LOGO);
                      setCompMsg('Default company logo restored. Click Save to keep.');
                      setCompError('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[38px]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Use Default Logo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCompLogoUrl('');
                    setCompMsg('Logo removed. Click Save to apply.');
                    setCompError('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/70 min-h-[38px]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Logo
                </button>
              </div>
              <label className="mt-1 inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={compShowLogoOnInvoice}
                  onChange={(e) => setCompShowLogoOnInvoice(e.target.checked)}
                  className="h-4 w-4 accent-[#D4AF37]"
                />
                <span>
                  {language === 'ur'
                    ? 'بل / انوائس پر لوگو دکھائیں'
                    : 'Show logo on Bills / Invoices'}
                </span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="comp-name" className="block text-xs text-slate-300 mb-1">
                Company Name
              </label>
              <input
                id="comp-name"
                type="text"
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                required
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="comp-owner" className="block text-xs text-slate-300 mb-1">
                Owner Name
              </label>
              <input
                id="comp-owner"
                type="text"
                value={compOwnerName}
                onChange={(e) => setCompOwnerName(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="comp-address" className="block text-xs text-slate-300 mb-1">
              Company Address (full address, multiple lines)
            </label>
            <textarea
              id="comp-address"
              rows={3}
              value={compAddress}
              onChange={(e) => setCompAddress(e.target.value)}
              placeholder="Shop #, Street, Area..."
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="comp-phone" className="block text-xs text-slate-300 mb-1">
                Phone / WhatsApp Number
              </label>
              <input
                id="comp-phone"
                type="text"
                value={compPhone}
                onChange={(e) => setCompPhone(e.target.value)}
                placeholder="0300-0000000, 0300-0000001"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="comp-email" className="block text-xs text-slate-300 mb-1">
                Email
              </label>
              <input
                id="comp-email"
                type="email"
                value={compEmail}
                onChange={(e) => setCompEmail(e.target.value)}
                placeholder="info@nagems.com"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="comp-city" className="block text-xs text-slate-300 mb-1">
                City
              </label>
              <input
                id="comp-city"
                type="text"
                value={compCity}
                onChange={(e) => setCompCity(e.target.value)}
                placeholder="Hyderabad"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="comp-ntn" className="block text-xs text-slate-300 mb-1">
                NTN / GST Number (optional)
              </label>
              <input
                id="comp-ntn"
                type="text"
                value={compNtnGst}
                onChange={(e) => setCompNtnGst(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="comp-owner-mob" className="block text-xs text-slate-300 mb-1">
                Owner Mobile (Carry Invoice Header)
              </label>
              <input
                id="comp-owner-mob"
                type="text"
                value={compOwnerMobile}
                onChange={(e) => setCompOwnerMobile(e.target.value)}
                placeholder="0300-0000000"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="comp-ptcl" className="block text-xs text-slate-300 mb-1">
                PTCL Number (Carry Invoice Header)
              </label>
              <input
                id="comp-ptcl"
                type="text"
                value={compPtcl}
                onChange={(e) => setCompPtcl(e.target.value)}
                placeholder="022-XXXXXXX"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="comp-assigned-no" className="block text-xs text-slate-300 mb-1">
                Assigned Person Number (Carry Invoice)
              </label>
              <input
                id="comp-assigned-no"
                type="text"
                value={compAssignedNo}
                onChange={(e) => setCompAssignedNo(e.target.value)}
                placeholder="03115005554"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              />
            </div>
          </div>

          <div className="border-t border-[#243B61] pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="comp-lowstock" className="block text-xs text-slate-300 mb-1">
                Low Stock Limit
              </label>
              <input
                id="comp-lowstock"
                type="number"
                min="0"
                value={lowStock}
                onChange={(e) => setLowStock(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="comp-rmb" className="block text-xs text-slate-300 mb-1">
                RMB to PKR Rate
              </label>
              <input
                id="comp-rmb"
                type="number"
                step="0.1"
                min="1"
                value={rmbRate}
                onChange={(e) => setRmbRate(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="comp-courier" className="block text-xs text-slate-300 mb-1">
                Default Courier Charges (PKR)
              </label>
              <input
                id="comp-courier"
                type="number"
                min="0"
                value={defaultCourier}
                onChange={(e) => setDefaultCourier(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              />
            </div>
          </div>

          {compError && (
            <p role="alert" className="rounded-lg border border-red-500/40 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {compError}
            </p>
          )}
          {compMsg && (
            <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">
              {compMsg}
            </p>
          )}

          <button
            type="submit"
            className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[42px]"
          >
            Save Company Profile
          </button>
        </form>
      )}

      {/* 3. Master Data */}
      {tab === 'master' && (
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
          <h2 className="text-lg font-bold text-white">Master Data (Purchase Dropdowns)</h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['categories', 'Category'],
                ['subCategories', 'Sub-Categories'],
                ['colours', 'Colour'],
                ['sizes', 'Size'],
                ['shapes', 'Shape'],
                ['oneTps', '1TP'],
                ['units', 'Unit'],
                ['suppliers', 'Supplier'],
              ] as [
                Exclude<keyof MasterDataLists, 'lastSkuNumber' | 'deletedSubCategories' | 'expenseCategories'>,
                string,
              ][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setMdKey(k);
                  setMdWarning('');
                  setMdSuccess('');
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  mdKey === k
                    ? 'bg-[#D4AF37] text-[#0A1628]'
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {mdWarning && (
            <p
              role="alert"
              className="rounded-lg border border-amber-500/50 bg-amber-950/60 px-3.5 py-2.5 text-xs text-amber-200"
            >
              {mdWarning}
            </p>
          )}

          {mdSuccess && (
            <p
              role="status"
              className="rounded-lg border border-emerald-500/50 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              {mdSuccess}
            </p>
          )}

          {mdKey === 'categories' || mdKey === 'subCategories' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Categories Panel */}
              <div className="rounded-xl border border-[#243B61] bg-[#0A1628]/60 p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#D4AF37]">Categories</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const val = mdValue.trim();
                    if (!val) return;
                    setMdWarning('');
                    if (db.masterData.categories.some((x) => x.toLowerCase() === val.toLowerCase())) {
                      setMdWarning(`Category "${val}" already exists.`);
                      return;
                    }
                    onUpdateMasterData({
                      ...db.masterData,
                      categories: [...db.masterData.categories, val],
                    });
                    if (!subCatParent) setSubCatParent(val);
                    setMdValue('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    aria-label="New category name"
                    value={mdValue}
                    onChange={(e) => setMdValue(e.target.value)}
                    placeholder="Add new category..."
                    className="flex-1 min-w-0 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[42px] whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {db.masterData.categories.map((cat) => {
                    const subCount = (db.masterData.subCategories || []).filter(
                      (sc) => sc.category.trim().toLowerCase() === cat.trim().toLowerCase(),
                    ).length;
                    return (
                      <div
                        key={cat}
                        className="flex items-center justify-between rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="text-white font-medium truncate block">{cat}</span>
                          <span className="text-[11px] text-slate-400">
                            {subCount} sub-categor{subCount === 1 ? 'y' : 'ies'}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete category ${cat}`}
                          onClick={() => {
                            setMdWarning('');
                            setMdSuccess('');
                            const check = canDeleteCategory(
                              cat,
                              db.masterData,
                              db.inventory,
                              db.purchases,
                            );
                            if (!check.ok) {
                              setMdWarning(check.reason || `Cannot delete category "${cat}".`);
                              return;
                            }
                            setPendingDeleteMaster({ key: 'categories', value: cat });
                          }}
                          className="text-slate-400 hover:text-red-400 ml-2 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sub-Categories Section next to Categories */}
              <div className="rounded-xl border border-[#243B61] bg-[#0A1628]/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#D4AF37]">Sub-Categories</h3>
                  {editingSubCatId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSubCatId(null);
                        setSubCatName('');
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#243B61] px-2 py-1 text-[11px] text-slate-200 hover:border-[#D4AF37]"
                    >
                      <X className="w-3 h-3" />
                      Cancel
                    </button>
                  )}
                </div>

                <form onSubmit={handleSaveSubCategory} className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="subcat-parent-select" className="block text-[11px] text-slate-300 mb-1">
                        Parent Category *
                      </label>
                      <select
                        id="subcat-parent-select"
                        value={subCatParent}
                        onChange={(e) => setSubCatParent(e.target.value)}
                        className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                      >
                        {db.masterData.categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="subcat-name-input" className="block text-[11px] text-slate-300 mb-1">
                        Sub-Category Name *
                      </label>
                      <input
                        id="subcat-name-input"
                        type="text"
                        value={subCatName}
                        onChange={(e) => setSubCatName(e.target.value)}
                        placeholder="e.g. Machine Cut"
                        className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[40px] whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {editingSubCatId ? 'Save Sub-Category' : 'Add Sub-Category'}
                  </button>
                </form>

                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {(db.masterData.subCategories || []).length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">
                      No sub-categories added yet.
                    </p>
                  ) : (
                    (db.masterData.subCategories || []).map((sc) => {
                      const usedCount = countItemsInSubCategory(
                        sc.category,
                        sc.name,
                        db.inventory,
                      );
                      return (
                        <div
                          key={sc.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="text-white font-semibold">{sc.name}</span>
                            <span className="ml-2 rounded bg-[#13233F] border border-[#243B61] px-2 py-0.5 text-[11px] text-[#D4AF37]">
                              {sc.category}
                            </span>
                            {usedCount > 0 && (
                              <span className="ml-2 text-[10px] font-mono-num text-amber-300">
                                ({usedCount} item{usedCount === 1 ? '' : 's'})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              aria-label={`Edit sub-category ${sc.name}`}
                              onClick={() => {
                                setEditingSubCatId(sc.id);
                                setSubCatParent(sc.category);
                                setSubCatName(sc.name);
                                setMdWarning('');
                                setMdSuccess('');
                              }}
                              className="p-1.5 rounded border border-[#243B61] text-slate-200 hover:border-[#D4AF37]"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#D4AF37]" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete sub-category ${sc.name}`}
                              onClick={() => handleRequestDeleteSubCategory(sc)}
                              className="p-1.5 rounded border border-red-500/40 text-red-300 hover:bg-red-950/60"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Delete Ki Hui (Trash / Restore) Section */}
                {(db.masterData.deletedSubCategories || []).length > 0 && (
                  <div className="pt-3 border-t border-[#243B61] space-y-2">
                    <h4 className="text-xs font-bold text-amber-300">
                      Delete Ki Hui ({(db.masterData.deletedSubCategories || []).length})
                    </h4>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {(db.masterData.deletedSubCategories || []).map((del) => (
                        <div
                          key={del.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-950/25 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="text-slate-200 font-semibold line-through">
                              {del.name}
                            </span>
                            <span className="ml-2 text-[11px] text-[#D4AF37]">
                              ({del.category})
                            </span>
                            <div className="text-[10px] text-slate-400">
                              Deleted: {del.deletedAt}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRestoreSubCategory(del.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-950/50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/60 shrink-0"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Wapis Lao
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <form onSubmit={handleAddMasterValue} className="flex gap-2 max-w-md">
                <input
                  type="text"
                  value={mdValue}
                  onChange={(e) => setMdValue(e.target.value)}
                  placeholder={`Add new ${mdKey}...`}
                  className="flex-1 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[42px] whitespace-nowrap shrink-0"
                >
                  Add
                </button>
              </form>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(db.masterData[mdKey as StringMasterKey] || []).map((item) => (
                  <div
                    key={item}
                    className="flex items-center justify-between rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs"
                  >
                    <span className="text-white truncate">{item}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${item}`}
                      onClick={() => handleRemoveMasterValue(item)}
                      className="text-slate-400 hover:text-red-400 ml-2"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Sub-Category Delete Confirmation + Item-Move Modal */}
          {pendingDeleteSubCat && (() => {
            const check = canDeleteSubCategory(
              pendingDeleteSubCat,
              db.inventory,
              db.purchases,
            );
            const otherSubsSameCat = (db.masterData.subCategories || []).filter(
              (sc) =>
                sc.id !== pendingDeleteSubCat.id &&
                sc.category.trim().toLowerCase() ===
                  pendingDeleteSubCat.category.trim().toLowerCase(),
            );
            return (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
                onClick={() => setPendingDeleteSubCat(null)}
              >
                <div
                  className="w-full max-w-md rounded-2xl border border-[#243B61] bg-[#13233F] p-5 space-y-4 shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <h3 className="text-base font-bold text-white">
                    Kya aap waqai ye sub-category delete karna chahte hain?
                  </h3>
                  <div className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs">
                    <div className="font-bold text-[#D4AF37]">{pendingDeleteSubCat.name}</div>
                    <div className="text-slate-400">
                      Parent Category: {pendingDeleteSubCat.category}
                    </div>
                  </div>

                  {!check.ok ? (
                    <div className="space-y-3">
                      <p className="rounded-lg border border-amber-500/50 bg-amber-950/60 px-3 py-2 text-xs text-amber-200">
                        {check.reason}
                      </p>
                      {check.itemCount > 0 && onMoveSubCategoryItems && (
                        <div className="space-y-2">
                          <label className="block text-[11px] text-slate-300">
                            Items kisi doosri sub-category me move karein (qty, rate, code nahi badlega):
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={moveTargetSubCat}
                              onChange={(e) => setMoveTargetSubCat(e.target.value)}
                              className="flex-1 min-w-[160px] rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[38px]"
                            >
                              {otherSubsSameCat.map((s) => (
                                <option key={s.id} value={s.name}>
                                  {s.name}
                                </option>
                              ))}
                              <option value="__NONE__">Koi Sub-Category nahi (Khali)</option>
                            </select>
                            <button
                              type="button"
                              onClick={handleMoveItemsFromPendingSubCat}
                              className="rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-bold text-[#0A1628] min-h-[38px]"
                            >
                              Move {check.itemCount} Item(s)
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteSubCat(null)}
                          className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-200"
                        >
                          Band Karo
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPendingDeleteSubCat(null)}
                        className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs text-slate-200"
                      >
                        Nahi
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDeleteSubCategory}
                        className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500"
                      >
                        Haan, Delete Karo
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Category / Unit / Supplier Delete Confirmation Modal */}
          {pendingDeleteMaster && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
              onClick={() => setPendingDeleteMaster(null)}
            >
              <div
                className="w-full max-w-sm rounded-2xl border border-[#243B61] bg-[#13233F] p-5 space-y-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="text-sm font-bold text-white">
                  Kya aap waqai &ldquo;{pendingDeleteMaster.value}&rdquo; delete karna chahte hain?
                </h3>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingDeleteMaster(null)}
                    className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs text-slate-200"
                  >
                    Nahi
                  </button>
                  <button
                    type="button"
                    onClick={confirmDeleteMasterValue}
                    className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500"
                  >
                    Haan, Delete Karo
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Online Platforms (with ON/OFF toggle + Manuals) */}
      {tab === 'online' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-white">Online Platforms</h2>
              <p className="text-xs text-slate-400">
                When OFF, Online Orders and platform cards stay completely hidden without deleting saved keys or orders.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={db.onlineState.active}
              onClick={() => onToggleOnlineActive(!db.onlineState.active)}
              className={`rounded-lg px-4 py-2.5 text-xs font-bold min-h-[44px] transition-colors whitespace-nowrap shrink-0 ${
                db.onlineState.active
                  ? 'bg-emerald-500 text-[#0A1628]'
                  : 'border border-[#243B61] bg-[#0A1628] text-slate-200'
              }`}
            >
              Online Orders Active Karo: {db.onlineState.active ? 'ON' : 'OFF'}
            </button>
          </div>

          {db.onlineState.active && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {PLATFORM_DEFS.map((def) => {
                const saved = db.onlineState.platforms[def.id];
                const draft = platformDrafts[def.id];
                return (
                  <div
                    key={def.id}
                    className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-white">{def.title}</h3>
                        <p className="text-xs text-slate-400">
                          Status:{' '}
                          <span
                            className={
                              saved.connected ? 'text-emerald-300 font-semibold' : 'text-amber-300'
                            }
                          >
                            {saved.connected ? 'Connected' : 'Not Connected'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setManualModalId(def.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-semibold text-[#D4AF37] min-h-[38px] whitespace-nowrap shrink-0"
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        API Key Manual
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">{def.storeLabel}</label>
                      <input
                        type="text"
                        value={draft.storeName}
                        onChange={(e) =>
                          setPlatformDrafts((p) => ({
                            ...p,
                            [def.id]: { ...p[def.id], storeName: e.target.value },
                          }))
                        }
                        placeholder={saved.storeName || def.storeLabel}
                        className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
                      />
                    </div>

                    {def.fields.map((f) => (
                      <div key={f.key}>
                        <label className="block text-xs text-slate-300 mb-1">
                          {f.label}{' '}
                          {saved.maskedPreview[f.key] && (
                            <span className="font-mono-num text-[#D4AF37]">
                              (Saved: {saved.maskedPreview[f.key]})
                            </span>
                          )}
                        </label>
                        <input
                          type={f.secret ? 'password' : 'text'}
                          value={draft.fields[f.key] || ''}
                          onChange={(e) =>
                            setPlatformDrafts((p) => ({
                              ...p,
                              [def.id]: {
                                ...p[def.id],
                                fields: { ...p[def.id].fields, [f.key]: e.target.value },
                              },
                            }))
                          }
                          placeholder={saved.maskedPreview[f.key] || `Enter ${f.label}`}
                          className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
                        />
                      </div>
                    ))}

                    {platformStatusMsg[def.id] && (
                      <p className="rounded-lg bg-[#0A1628] border border-[#243B61] px-3 py-2 text-xs text-amber-200">
                        {platformStatusMsg[def.id]}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAttachPlatform(def.id)}
                        className="rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#0A1628] min-h-[38px]"
                      >
                        Attach / Save
                      </button>

                      {def.id !== 'yuplify' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleTestPlatform(def.id)}
                            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-white hover:border-[#D4AF37] min-h-[38px]"
                          >
                            Test Connection
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSyncPlatform(def.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-white hover:border-[#D4AF37] min-h-[38px]"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Sync Orders
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Remove saved credentials for ${def.title}?`)) {
                            onRemovePlatformConfig(def.id);
                            setPlatformDrafts((p) => ({
                              ...p,
                              [def.id]: { storeName: '', fields: {} },
                            }));
                            setPlatformStatusMsg((p) => ({ ...p, [def.id]: 'Removed.' }));
                          }
                        }}
                        className="rounded-lg border border-red-500/40 px-3 py-2 text-xs font-semibold text-red-300 min-h-[38px]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 5. Backup & Restore */}
      {tab === 'backup' && (
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
          <h2 className="text-lg font-bold text-white">Backup &amp; Restore</h2>
          <p className="text-xs text-[#D4AF37]">
            Auto Daily 3:00 AM PKT · Keep 30 days local snapshot history + manual JSON backup.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] min-h-[42px]"
            >
              <Download className="w-4 h-4" />
              Backup Now (JSON)
            </button>
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#D4AF37] min-h-[42px]"
            >
              <Upload className="w-4 h-4" />
              Restore Backup
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json"
              onChange={handleRestoreFile}
              className="hidden"
            />
          </div>
          {backupMsg && <p className="text-xs text-emerald-300">{backupMsg}</p>}

          <div className="pt-2">
            <h3 className="text-sm font-bold text-white mb-2">
              30-Day Auto Snapshot History ({autoBackups.length})
            </h3>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {autoBackups.map((snap) => (
                <div
                  key={snap.date}
                  className="flex items-center justify-between rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs"
                >
                  <span className="font-mono-num text-white">
                    {snap.date} · Sales: {snap.data.sales.length} · Stock: {snap.data.inventory.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Restore auto snapshot from ${snap.date}?`)) {
                        onRestoreBackup(snap.data);
                        setBackupMsg(`Restored snapshot from ${snap.date}.`);
                      }
                    }}
                    className="rounded border border-[#D4AF37] px-2.5 py-1 text-[11px] font-semibold text-[#D4AF37]"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Emergency Backup */}
          <div className="rounded-xl border border-amber-500/50 bg-[#0A1628] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#D4AF37]">
                  {language === 'ur' ? 'ایمرجنسی بیک اپ' : 'Emergency Backup'}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {language === 'ur'
                    ? 'تمام ڈیٹا، اوپننگ بیلنس، بینک/ایزی پیسہ/جاز کیش اکاؤنٹس اور کیری انوائسز کا فوری بیک اپ ڈاؤن لوڈ اور محفوظ کریں۔'
                    : 'Immediately save a snapshot and download a full JSON copy including Opening Balances, Bank/Easypaisa/JazzCash Accounts, and Carry Invoices.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleTriggerEmergencyBackup('Manual Emergency Backup')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[40px] shrink-0"
              >
                <Download className="w-4 h-4" />
                {language === 'ur' ? 'ایمرجنسی بیک اپ لیں' : 'Emergency Backup'}
              </button>
            </div>
            {emergencyMsg && <p className="text-xs font-semibold text-emerald-300">{emergencyMsg}</p>}
            {(() => {
              void emergencyRefreshKey;
              const emList = getEmergencyBackupList();
              if (emList.length === 0) return null;
              return (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                  {emList.map((em) => (
                    <div
                      key={em.id}
                      className="flex items-center justify-between gap-2 rounded border border-[#243B61] bg-[#13233F] px-3 py-1.5 text-[11px]"
                    >
                      <span className="font-mono-num text-slate-200 truncate">
                        {em.date} · {em.reason}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreBackup(em.data);
                          setBackupMsg(
                            language === 'ur'
                              ? `ایمرجنسی بیک اپ بحال ہو گیا (${em.date})۔`
                              : `Restored Emergency Backup from ${em.date}.`,
                          );
                        }}
                        className="rounded border border-[#D4AF37] px-2 py-0.5 text-[11px] font-semibold text-[#D4AF37] shrink-0"
                      >
                        {language === 'ur' ? 'بحال کریں' : 'Restore'}
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Data Reset — Red Button with Multi-Step Guard */}
          {currentUser.role === 'Owner' && (
            <div className="rounded-xl border border-red-500/60 bg-red-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-red-300">
                  {language === 'ur' ? 'ڈیٹا ری سیٹ' : 'Data Reset'}
                </h3>
                <p className="text-xs text-red-200/80 mt-0.5">
                  {language === 'ur'
                    ? 'صرف اس کمپنی کا ڈیٹا صاف کریں (کسٹمرز، وینڈرز، آئٹمز، اسٹاک، انٹریز، کیری انوائسز، اوپننگ بیلنس اور اکاؤنٹس)۔ دوسری کمپنیز کا ڈیٹا اور آپ کا لاگ ان اکاؤنٹ محفوظ رہے گا۔'
                    : 'Clear ONLY this company’s business data (customers, vendors, items, stock, entries, Carry Invoices, opening balances, and accounts). Other companies and login accounts remain untouched.'}
                </p>
              </div>
              <button
                type="button"
                onClick={openResetModal}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 hover:bg-red-700 px-5 py-2.5 text-xs font-bold text-white min-h-[42px] shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                {language === 'ur' ? 'ڈیٹا ری سیٹ' : 'Data Reset'}
              </button>
            </div>
          )}

          {/* Emergency Backup & Reset — BIG Separate Red Button (Email ZIP first, abort if failed!) */}
          <EmergencyBackupResetCard
            db={db}
            currentUser={currentUser}
            theme={theme}
            language={language}
            onEmergencyResetAll={async () => {
              if (onEmergencyResetAll) {
                await onEmergencyResetAll();
              } else {
                await onResetCompanyData();
              }
            }}
            onLogAudit={onLogAudit}
          />

          {/* Data Reset Multi-Step Confirmation Modal */}
          {showResetModal && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4"
            >
              <div className="w-full max-w-md rounded-2xl border border-red-500 bg-[#13233F] p-5 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-red-300">
                    {language === 'ur' ? 'ڈیٹا ری سیٹ' : 'Data Reset'} ({resetStep}/3)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="p-1 text-slate-300 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {resetStep === 1 && (
                  <div className="space-y-3 text-xs text-slate-200">
                    <p className="rounded-lg border border-red-500/40 bg-red-950/50 p-3 text-red-100 leading-relaxed">
                      {language === 'ur'
                        ? 'خبردار! اس سے اس کمپنی کے کسٹمرز، وینڈرز، آئٹمز، اسٹاک، سیلز، پرچیز، انٹریز، کیری انوائسز، اوپننگ بیلنس اور بینک/ایزی پیسہ/جاز کیش اکاؤنٹس حذف ہو جائیں گے۔ دوسری کمپنیز اور لاگ ان اکاؤنٹس محفوظ رہیں گے۔'
                        : 'Warning! This removes all customers, vendors, items, stock, sales, purchases, entries, Carry Invoices, opening balances, and Bank/Easypaisa/JazzCash accounts for THIS company only. Other companies and login accounts stay completely safe.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleTriggerEmergencyBackup('Pre-Reset Emergency Backup')}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-2.5 text-xs font-bold text-[#D4AF37] min-h-[40px]"
                    >
                      <Download className="w-4 h-4" />
                      {language === 'ur'
                        ? 'پہلے ایمرجنسی بیک اپ ڈاؤن لوڈ کریں'
                        : 'Download Emergency Backup First'}
                    </button>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowResetModal(false)}
                        className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
                      >
                        {language === 'ur' ? 'منسوخ کریں' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setResetStep(2)}
                        className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white"
                      >
                        {language === 'ur' ? 'آگے بڑھیں' : 'Continue'}
                      </button>
                    </div>
                  </div>
                )}

                {resetStep === 2 && (
                  <div className="space-y-3 text-xs text-slate-200">
                    <p>
                      {language === 'ur'
                        ? 'تصدیق کے لیے نیچے بڑے حروف میں RESET لکھیں:'
                        : 'Type RESET in capital letters to confirm:'}
                    </p>
                    <input
                      type="text"
                      dir="ltr"
                      value={resetKeyword}
                      onChange={(e) => {
                        setResetKeyword(e.target.value);
                        setResetError('');
                      }}
                      placeholder="RESET"
                      className="w-full rounded-lg border border-red-500/60 bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                    />
                    {resetError && <p className="text-xs font-semibold text-red-300">{resetError}</p>}
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setResetStep(1)}
                        className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
                      >
                        {language === 'ur' ? 'واپس' : 'Back'}
                      </button>
                      <button
                        type="button"
                        onClick={handleProceedResetStep2}
                        className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white"
                      >
                        {language === 'ur' ? 'آگے بڑھیں' : 'Continue'}
                      </button>
                    </div>
                  </div>
                )}

                {resetStep === 3 && (
                  <form onSubmit={handleConfirmFinalReset} className="space-y-3 text-xs text-slate-200">
                    <p>
                      {currentUser.passwordHash && currentUser.passwordSalt
                        ? language === 'ur'
                          ? 'آخری تصدیق کے لیے اپنا لاگ ان پاس ورڈ دوبارہ درج کریں:'
                          : 'Re-enter your login password for final confirmation:'
                        : language === 'ur'
                        ? 'آخری تصدیق کے لیے اپنا Owner ای میل درج کریں:'
                        : 'Enter your Owner email for final confirmation:'}
                    </p>
                    <input
                      type={currentUser.passwordHash && currentUser.passwordSalt ? 'password' : 'email'}
                      dir="ltr"
                      value={resetPassword}
                      onChange={(e) => {
                        setResetPassword(e.target.value);
                        setResetError('');
                      }}
                      placeholder={
                        currentUser.passwordHash && currentUser.passwordSalt
                          ? 'Password'
                          : currentUser.email
                      }
                      className="w-full rounded-lg border border-red-500/60 bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                      required
                    />
                    {resetError && <p className="text-xs font-semibold text-red-300">{resetError}</p>}
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={resetBusy}
                        onClick={() => setResetStep(2)}
                        className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
                      >
                        {language === 'ur' ? 'واپس' : 'Back'}
                      </button>
                      <button
                        type="submit"
                        disabled={resetBusy}
                        className="rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                      >
                        {resetBusy
                          ? language === 'ur'
                            ? 'ری سیٹ ہو رہا ہے...'
                            : 'Resetting...'
                          : language === 'ur'
                          ? 'حتمی تصدیق اور ری سیٹ'
                          : 'Final Confirm & Reset'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. Audit Log & App Info */}
      {tab === 'audit' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-white">App Info</h2>
              <p className="text-sm font-bold text-[#D4AF37] mt-1">
                Version {APP_VERSION}
              </p>
              <p className="text-xs text-slate-300 mt-1">
                Aqsa Inventory System · Business Management System · PKR (Rs) · DD.MM.YYYY
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {db.settings.companyName} · {db.settings.ownerName}
              </p>
            </div>
            <PWAInstallButton />
          </div>

          {isOwnerEmail(currentUser.email) && (
            <div className="rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#D4AF37]">
                    Audit Cost (Owner Only — Hidden from Purchase Screen)
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    1TP Formula: Total Weight / Total Pcs × 1000. Audit only (Grams): ((Cent × Pieces + Freight) × Rate / Weight g) × {COST_AUDIT_MULTIPLIER.toFixed(2)} (1% Constant — Locked).
                  </p>
                </div>
                <span className="rounded border border-[#D4AF37]/40 bg-[#0A1628] px-2.5 py-1 text-xs font-mono-num font-bold text-[#D4AF37]">
                  {(db.costAuditHistory || []).length} Records
                </span>
              </div>
              {(db.costAuditHistory || []).length === 0 ? (
                <p className="text-xs text-slate-400">Abhi koi gram audit cost record saved nahi hai.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#243B61]/70">
                  <table className="w-full text-xs text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Item</th>
                        <th className="py-2 px-3">Batch</th>
                        <th className="py-2 px-3 text-right">Weight (g)</th>
                        <th className="py-2 px-3 text-right">Cost / Gram</th>
                        <th className="py-2 px-3 text-right">Total Lot Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(db.costAuditHistory || []).slice(0, 30).map((rec) => (
                        <tr key={rec.id} className="border-b border-[#243B61]/60">
                          <td className="py-2 px-3 font-mono-num whitespace-nowrap">{rec.date}</td>
                          <td className="py-2 px-3 text-white">{rec.sku} · {rec.itemName}</td>
                          <td className="py-2 px-3 font-mono-num text-amber-200">{rec.batch || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono-num">{rec.totalWeightGrams} g</td>
                          <td className="py-2 px-3 text-right font-mono-num font-bold text-[#D4AF37]">
                            {formatCostPerGram(rec.costPerGramPkr)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-num text-white">
                            {formatAuditPKR(rec.totalLotCostPkr)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 overflow-x-auto">
            <h3 className="text-base font-bold text-white mb-3">
              Audit Log ({db.auditLogs.length})
            </h3>
            <table className="w-full text-xs text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {db.auditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-[#243B61]/70">
                    <td className="py-2 px-3 font-mono-num whitespace-nowrap">{log.time}</td>
                    <td className="py-2 px-3 font-semibold text-white">{log.user}</td>
                    <td className="py-2 px-3 text-slate-200">{log.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Platform API Key Manual Modal */}
      {activeManualDef && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#243B61] bg-[#13233F] p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#D4AF37]">
              {activeManualDef.title} — API Key Manual
            </h3>
            <div className="space-y-2 text-sm text-slate-100 leading-relaxed">
              {activeManualDef.manualSteps.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setManualModalId(null)}
              className="w-full rounded-lg bg-[#D4AF37] py-2.5 text-sm font-bold text-[#0A1628]"
            >
              Close Manual
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
