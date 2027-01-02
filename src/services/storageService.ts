import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../config/firebaseConfig';
import type { QueuedSyncOperation, SyncCollectionKey } from '../utils/realtimeSync';
import type {
  ABMSDatabase,
  CarryInvoice,
  CashOpeningBalance,
  CashSaleEntry,
  ConsignmentService,
  CostAuditRecord,
  CustomerReceivingEntry,
  DamageEntryRecord,
  DarazOrderRecord,
  ExcelImportBatchRecord,
  GoodsReturnRecord,
  InventoryItem,
  KarigarPaymentRecord,
  KarigarRecord,
  LedgerEntry,
  PartyRecord,
  PaymentAccount,
  ProductionOrder,
  PurchaseRecord,
  SaleInvoice,
  StockAdjustmentRecord,
  VendorPaymentEntry,
} from '../types/abms';
import {
  migrateLegacyCarryInvoices,
  migrateLegacyShipmentNumbers,
  migrateLegacyShipmentPartyDetails,
  normalizeSaleInvoice,
  repairMisplacedCourierInPaid,
} from '../utils/calculations';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import { isValidThemeId } from '../utils/themes';
import { runNaGemsInventoryCleanup, STANDARD_UNITS } from '../utils/naGemsInventoryCleanup';
import { upsertNaGemsParties } from '../utils/naGemsParties';
import { upsertNaGemsPurchaseBatchAam } from '../utils/naGemsPurchaseBatchAam';
import { upsertNaGemsPurchaseBatchIm } from '../utils/naGemsPurchaseBatchIm';
import { removeDuplicateNa221 } from '../utils/purchaseDedupe';
import {
  buildOneTimeResetNa1215,
  markOneTimeNa1215ResetDone,
  shouldRunOneTimeNa1215Reset,
} from '../utils/oneTimeReset';
import {
  createEmptyWorkspaceDatabase,
  createInitialDatabase,
  DEFAULT_COMPANY_LOGO,
  DEFAULT_COMPANY_NAME,
  DEFAULT_COMPANY_OWNER,
  getConsignmentServices,
  getExpenseCategories,
  getItemColours,
  getItemShapes,
  getItemSizes,
  getStorageKeyForEmail,
  getWorkspaceIdForUser,
  isOwnerEmail,
  OWNER_EMAIL,
  OWNER_NAME,
  OWNER_STORAGE_KEY,
  OWNER_WORKSPACE_ID,
} from '../utils/seedData';

const STORAGE_KEY = OWNER_STORAGE_KEY;
const SESSION_KEY = 'abms_active_user_email_v1';
const AUTO_BACKUP_HISTORY_KEY = 'abms_auto_backups_30d_v1';
const EMERGENCY_BACKUP_KEY = 'abms_emergency_backups_v1';

let activeWorkspaceId = OWNER_WORKSPACE_ID;
let activeStorageKey = OWNER_STORAGE_KEY;
let activeAccountEmail = '';

export function isStaffOfOwnerLocal(email?: string | null): boolean {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return false;
  if (isOwnerEmail(clean)) return true;
  try {
    const raw = localStorage.getItem(OWNER_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<ABMSDatabase>;
    return Array.isArray(parsed.users)
      ? parsed.users.some((u) => u.active && u.email?.toLowerCase() === clean)
      : false;
  } catch {
    return false;
  }
}

export function setActiveWorkspaceContext(email?: string | null, uid?: string | null): void {
  const clean = (email || '').trim().toLowerCase();
  activeAccountEmail = clean;
  if (!clean) {
    activeWorkspaceId = '';
    activeStorageKey = 'abms_blank_preview_v1';
    return;
  }
  if (isOwnerEmail(clean) || isStaffOfOwnerLocal(clean)) {
    activeWorkspaceId = OWNER_WORKSPACE_ID;
    activeStorageKey = OWNER_STORAGE_KEY;
    return;
  }
  activeWorkspaceId = uid ? getWorkspaceIdForUser(uid, clean) : getWorkspaceIdForUser('', clean);
  activeStorageKey = getStorageKeyForEmail(clean);
}

export function getActiveWorkspaceId(): string {
  return activeWorkspaceId || OWNER_WORKSPACE_ID;
}

export function getActiveStorageKey(): string {
  return activeStorageKey || 'abms_blank_preview_v1';
}

export function getAllSafeStorageKeys(): string[] {
  const keys = [OWNER_STORAGE_KEY, activeStorageKey];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith('abms_ws_')) keys.push(k);
    }
  } catch {
    // Ignore
  }
  return Array.from(new Set(keys.filter(Boolean)));
}

function resolveCurrentEmailFromSession(): string {
  if (activeAccountEmail) return activeAccountEmail;
  try {
    return (localStorage.getItem(SESSION_KEY) || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

export interface AutoBackupEntry {
  date: string;
  createdAt: string;
  data: ABMSDatabase;
}

export interface EmergencyBackupEntry {
  id: string;
  date: string;
  createdAt: string;
  reason: string;
  data: ABMSDatabase;
}

function hydrateDatabaseShape(
  rawParsed: Partial<ABMSDatabase> | null,
  isOwnerWorkspace: boolean,
  fallbackEmail: string,
  fallbackName = '',
): { db: ABMSDatabase; didMigrate: boolean } {
  const base = isOwnerWorkspace
    ? createInitialDatabase()
    : createEmptyWorkspaceDatabase(fallbackEmail, fallbackName);

  if (!rawParsed) {
    if (!isOwnerWorkspace) {
      return { db: base, didMigrate: false };
    }
    const partyInit = upsertNaGemsParties(base.parties, true);
    const batchAamInit = upsertNaGemsPurchaseBatchAam(base.inventory, base.purchases, true);
    const batchImInit = upsertNaGemsPurchaseBatchIm(
      batchAamInit.inventory,
      batchAamInit.purchases,
      true,
    );
    const cleanupInit = runNaGemsInventoryCleanup(
      {
        ...base,
        parties: partyInit.parties,
        inventory: batchImInit.inventory,
        purchases: batchImInit.purchases,
      },
      true,
    );
    const anyInitChanged =
      partyInit.changed || batchAamInit.changed || batchImInit.changed || cleanupInit.changed;
    return {
      db: cleanupInit.db,
      didMigrate: anyInitChanged,
    };
  }

  const rawSettings = rawParsed.settings;
  const upgradedCompanyName = isOwnerWorkspace
    ? !rawSettings?.companyName || rawSettings.companyName === "N.A GEM'S"
      ? DEFAULT_COMPANY_NAME
      : rawSettings.companyName
    : rawSettings?.companyName || '';
  const upgradedOwnerName = isOwnerWorkspace
    ? !rawSettings?.ownerName || rawSettings.ownerName === OWNER_NAME
      ? DEFAULT_COMPANY_OWNER
      : rawSettings.ownerName
    : rawSettings?.ownerName || base.settings.ownerName;
  const resolvedLogoUrl = isOwnerWorkspace
    ? rawSettings && Object.prototype.hasOwnProperty.call(rawSettings, 'logoUrl')
      ? rawSettings.logoUrl
      : DEFAULT_COMPANY_LOGO
    : rawSettings?.logoUrl || '';

  const numMig = migrateLegacyShipmentNumbers(
    Array.isArray(rawParsed.shipments) ? rawParsed.shipments : base.shipments,
  );
  const partyMig = migrateLegacyShipmentPartyDetails(numMig.shipments);
  const migratedShipments = partyMig.shipments;
  const carryMig = migrateLegacyCarryInvoices(
    Array.isArray(rawParsed.carryInvoices) ? rawParsed.carryInvoices : [],
    migratedShipments,
  );
  const migratedCarryInvoices = carryMig.carryInvoices;
  const rawSaleReturns = Array.isArray(rawParsed.saleReturns) ? rawParsed.saleReturns : [];
  const rawSales = Array.isArray(rawParsed.sales) ? rawParsed.sales : base.sales;
  let salesNormalizedChanged = false;
  const normalizedSales = rawSales.map((s) => {
    const res = normalizeSaleInvoice(s, rawSaleReturns);
    if (res.changed) salesNormalizedChanged = true;
    return res.sale;
  });
  const didMigrate = numMig.changed || partyMig.changed || carryMig.changed || salesNormalizedChanged;

  const result: ABMSDatabase = {
    ...base,
    ...rawParsed,
    settings: {
      ...base.settings,
      ...(rawSettings || {}),
      companyName: upgradedCompanyName,
      ownerName: upgradedOwnerName,
      logoUrl: resolvedLogoUrl,
      ...(isValidThemeId(rawSettings?.themeId) ? { themeId: rawSettings.themeId } : {}),
      ...(typeof rawSettings?.showLogoOnInvoice === 'boolean'
        ? { showLogoOnInvoice: rawSettings.showLogoOnInvoice }
        : {}),
    },
    masterData: {
      ...base.masterData,
      ...(rawParsed.masterData || {}),
      colours: getItemColours(rawParsed.masterData?.colours),
      sizes: getItemSizes(rawParsed.masterData?.sizes),
      shapes: getItemShapes(rawParsed.masterData?.shapes),
      subCategories: Array.isArray(rawParsed.masterData?.subCategories)
        ? rawParsed.masterData.subCategories
        : base.masterData.subCategories,
      deletedSubCategories: Array.isArray(rawParsed.masterData?.deletedSubCategories)
        ? rawParsed.masterData.deletedSubCategories
        : base.masterData.deletedSubCategories || [],
      units: [...STANDARD_UNITS],
      expenseCategories: getExpenseCategories(rawParsed.masterData?.expenseCategories),
    },
    vendorPayments: Array.isArray(rawParsed.vendorPayments) ? rawParsed.vendorPayments : [],
    customerReceivings: Array.isArray(rawParsed.customerReceivings) ? rawParsed.customerReceivings : [],
    cashSales: Array.isArray(rawParsed.cashSales) ? rawParsed.cashSales : [],
    carryInvoices: migratedCarryInvoices,
    cashOpening: rawParsed.cashOpening
      ? {
          amount: Number(rawParsed.cashOpening.amount) || 0,
          date: rawParsed.cashOpening.date || formatDateDDMMYYYY(),
          updatedAt: rawParsed.cashOpening.updatedAt,
        }
      : { amount: 0, date: formatDateDDMMYYYY() },
    paymentAccounts: Array.isArray(rawParsed.paymentAccounts) ? rawParsed.paymentAccounts : [],
    costAuditHistory: Array.isArray(rawParsed.costAuditHistory) ? rawParsed.costAuditHistory : [],
    goodsReturns: Array.isArray(rawParsed.goodsReturns) ? rawParsed.goodsReturns : [],
    damageEntries: Array.isArray(rawParsed.damageEntries) ? rawParsed.damageEntries : [],
    stockAdjustments: Array.isArray(rawParsed.stockAdjustments) ? rawParsed.stockAdjustments : [],
    darazOrders: Array.isArray(rawParsed.darazOrders) ? rawParsed.darazOrders : [],
    cancelledSaleReturnIds: Array.isArray(rawParsed.cancelledSaleReturnIds)
      ? rawParsed.cancelledSaleReturnIds
      : [],
    consignmentServices: getConsignmentServices(rawParsed.consignmentServices),
    users: (rawParsed.users && rawParsed.users.length > 0 ? rawParsed.users : base.users).map((u) => ({
      ...u,
      permissions: {
        canEdit: Boolean(u.permissions?.canEdit),
        canDelete: Boolean(u.permissions?.canDelete),
        canChat: Boolean(u.permissions?.canChat),
        canDispatch: u.role === 'Owner' ? true : Boolean(u.permissions?.canDispatch),
        canCreateSaleReturn:
          u.role === 'Owner' ? true : Boolean(u.permissions?.canCreateSaleReturn),
      },
    })),
    sales: normalizedSales,
    shipments: migratedShipments,
    saleReturns: rawSaleReturns,
    onlineState: {
      active: Boolean(rawParsed.onlineState?.active),
      platforms: {
        ...base.onlineState.platforms,
        ...(rawParsed.onlineState?.platforms || {}),
      },
      orders: rawParsed.onlineState?.orders || [],
    },
  };

  const repaired = repairMisplacedCourierInPaid(result, isOwnerWorkspace);
  const partyUpsert = upsertNaGemsParties(repaired.db.parties, isOwnerWorkspace);
  const batchAamUpsert = upsertNaGemsPurchaseBatchAam(
    repaired.db.inventory,
    repaired.db.purchases,
    isOwnerWorkspace,
  );
  const batchImUpsert = upsertNaGemsPurchaseBatchIm(
    batchAamUpsert.inventory,
    batchAamUpsert.purchases,
    isOwnerWorkspace,
  );
  const preCleanupDb: ABMSDatabase =
    partyUpsert.changed || batchAamUpsert.changed || batchImUpsert.changed
      ? {
          ...repaired.db,
          parties: partyUpsert.parties,
          inventory: batchImUpsert.inventory,
          purchases: batchImUpsert.purchases,
        }
      : repaired.db;
  const cleanupRes = runNaGemsInventoryCleanup(preCleanupDb, isOwnerWorkspace);
  const na221Res = removeDuplicateNa221(cleanupRes.db, isOwnerWorkspace);
  const anyBatchOrPartyChanged =
    partyUpsert.changed ||
    batchAamUpsert.changed ||
    batchImUpsert.changed ||
    cleanupRes.changed ||
    na221Res.deleted;
  return {
    db: na221Res.db,
    didMigrate: didMigrate || repaired.changed || anyBatchOrPartyChanged,
  };
}

export function loadDatabaseForAccount(
  email?: string | null,
  displayName = '',
  uid?: string | null,
): ABMSDatabase {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) {
    return createEmptyWorkspaceDatabase();
  }
  const belongsToOwnerWorkspace = isOwnerEmail(cleanEmail) || isStaffOfOwnerLocal(cleanEmail);
  setActiveWorkspaceContext(cleanEmail, uid);

  const key = belongsToOwnerWorkspace ? STORAGE_KEY : getStorageKeyForEmail(cleanEmail);
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as Partial<ABMSDatabase>) : null;
    let { db: hydrated, didMigrate } = hydrateDatabaseShape(
      parsed,
      belongsToOwnerWorkspace,
      cleanEmail,
      displayName,
    );

    // Strictly ONE-TIME reset requested for Owner workspace `na_gems` only
    if (belongsToOwnerWorkspace && shouldRunOneTimeNa1215Reset(cleanEmail)) {
      hydrated = buildOneTimeResetNa1215(hydrated);
      markOneTimeNa1215ResetDone();
      didMigrate = true;
    }

    if (!raw || didMigrate) {
      try {
        localStorage.setItem(key, JSON.stringify(hydrated));
      } catch {
        // Ignore storage quota errors
      }
    }
    return hydrated;
  } catch {
    const fallback = belongsToOwnerWorkspace
      ? createInitialDatabase()
      : createEmptyWorkspaceDatabase(cleanEmail, displayName);
    try {
      localStorage.setItem(key, JSON.stringify(fallback));
    } catch {
      // Ignore
    }
    return fallback;
  }
}

export function findLocalOwnerUserMatch(email: string) {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ABMSDatabase>;
    if (!Array.isArray(parsed.users)) return null;
    return parsed.users.find((u) => u.active && u.email?.toLowerCase() === clean) || null;
  } catch {
    return null;
  }
}

export function loadLocalDatabase(): ABMSDatabase {
  const sessionEmail = resolveCurrentEmailFromSession();
  if (!sessionEmail) {
    // Fresh download / logged-out state MUST be completely blank (no owner data!)
    return createEmptyWorkspaceDatabase();
  }
  return loadDatabaseForAccount(sessionEmail);
}

export function saveLocalDatabase(data: ABMSDatabase): void {
  const sessionEmail = resolveCurrentEmailFromSession();
  if (!sessionEmail) return;
  const key =
    isOwnerEmail(sessionEmail) || isStaffOfOwnerLocal(sessionEmail)
      ? STORAGE_KEY
      : getStorageKeyForEmail(sessionEmail);
  localStorage.setItem(key, JSON.stringify(data));
  if (isOwnerEmail(sessionEmail)) {
    maybeRunAutoDailyBackup(data);
  }
}

export function maybeRunAutoDailyBackup(data: ABMSDatabase): void {
  try {
    const today = formatDateDDMMYYYY();
    const raw = localStorage.getItem(AUTO_BACKUP_HISTORY_KEY);
    const list: AutoBackupEntry[] = raw ? (JSON.parse(raw) as AutoBackupEntry[]) : [];
    if (list.some((b) => b.date === today)) return;
    const next: AutoBackupEntry[] = [
      { date: today, createdAt: new Date().toISOString(), data },
      ...list,
    ].slice(0, 30);
    localStorage.setItem(AUTO_BACKUP_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors for optional backup history
  }
}

export function getAutoBackupList(): AutoBackupEntry[] {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as AutoBackupEntry[]) : [];
  } catch {
    return [];
  }
}

export function createEmergencyBackupSnapshot(
  data: ABMSDatabase,
  reason: string,
): EmergencyBackupEntry {
  const entry: EmergencyBackupEntry = {
    id: `emg_${Date.now()}`,
    date: formatDateDDMMYYYY(),
    createdAt: new Date().toISOString(),
    reason,
    data,
  };
  try {
    const raw = localStorage.getItem(EMERGENCY_BACKUP_KEY);
    const list: EmergencyBackupEntry[] = raw ? (JSON.parse(raw) as EmergencyBackupEntry[]) : [];
    const next = [entry, ...list].slice(0, 10);
    localStorage.setItem(EMERGENCY_BACKUP_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues; JSON file download still runs
  }
  return entry;
}

export function getEmergencyBackupList(): EmergencyBackupEntry[] {
  try {
    const raw = localStorage.getItem(EMERGENCY_BACKUP_KEY);
    return raw ? (JSON.parse(raw) as EmergencyBackupEntry[]) : [];
  } catch {
    return [];
  }
}

export async function syncDatabaseFromFirestore(): Promise<ABMSDatabase | null> {
  if (!db || !auth?.currentUser) return null;
  const uid = auth.currentUser.uid;
  const userEmail = (auth.currentUser.email || '').trim().toLowerCase();
  const isOwnerUser = isOwnerEmail(userEmail);
  const belongsToOwnerWorkspace = isOwnerUser || isStaffOfOwnerLocal(userEmail);
  const wsId = belongsToOwnerWorkspace ? OWNER_WORKSPACE_ID : getWorkspaceIdForUser(uid, userEmail);
  setActiveWorkspaceContext(userEmail, uid);
  const workspacePath = `workspaces/${wsId}`;
  try {
    const wsSnap = await getDoc(doc(db, 'workspaces', wsId));
    if (!wsSnap.exists()) {
      return null;
    }
    const wsData = wsSnap.data();
    const seed = belongsToOwnerWorkspace
      ? createInitialDatabase()
      : createEmptyWorkspaceDatabase(userEmail, auth.currentUser.displayName || '');

    const loadCol = async <T>(subName: string): Promise<T[]> => {
      const colPath = `${workspacePath}/${subName}`;
      try {
        const q = query(
          collection(db!, colPath),
          where('ownerUid', '!=', ''),
          limit(500),
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => d.data() as T);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    };

    const [inventory, sales, saleReturns, purchases, shipments, parties, ledgerEntries, tasks, chatMessages, auditLogs, onlineOrders] =
      await Promise.all([
        loadCol<ABMSDatabase['inventory'][number]>('inventory'),
        loadCol<ABMSDatabase['sales'][number]>('sales'),
        loadCol<ABMSDatabase['saleReturns'][number]>('saleReturns').catch(() => []),
        loadCol<ABMSDatabase['purchases'][number]>('purchases'),
        loadCol<ABMSDatabase['shipments'][number]>('shipments'),
        loadCol<ABMSDatabase['parties'][number]>('parties'),
        loadCol<Record<string, unknown>>('ledgerEntries'),
        loadCol<ABMSDatabase['tasks'][number]>('tasks'),
        loadCol<ABMSDatabase['chatMessages'][number]>('chatMessages'),
        auth.currentUser.email === OWNER_EMAIL
          ? loadCol<ABMSDatabase['auditLogs'][number]>('auditLogs')
          : Promise.resolve([]),
        loadCol<ABMSDatabase['onlineState']['orders'][number]>('onlineOrders'),
      ]);

    const local = loadLocalDatabase();
    const migratedRemoteShipments = migrateLegacyShipmentPartyDetails(
      migrateLegacyShipmentNumbers(shipments).shipments,
    ).shipments;
    const rawRemoteCarry =
      ledgerEntries.filter((e) => e.kind === 'carry_invoice').length > 0
        ? (ledgerEntries.filter((e) => e.kind === 'carry_invoice') as unknown as CarryInvoice[])
        : local.carryInvoices || [];
    const migratedRemoteCarry = migrateLegacyCarryInvoices(
      rawRemoteCarry,
      migratedRemoteShipments.length > 0 ? migratedRemoteShipments : local.shipments,
    ).carryInvoices;

    return {
      ...local,
      settings: {
        ...seed.settings,
        ...local.settings,
        companyName: belongsToOwnerWorkspace
          ? wsData.companyName && wsData.companyName !== "N.A GEM'S"
            ? wsData.companyName
            : local.settings.companyName || seed.settings.companyName
          : typeof wsData.companyName === 'string'
          ? wsData.companyName
          : local.settings.companyName,
        subtitle: typeof wsData.subtitle === 'string' ? wsData.subtitle : local.settings.subtitle,
        ownerName: belongsToOwnerWorkspace
          ? wsData.ownerName && wsData.ownerName !== OWNER_NAME
            ? wsData.ownerName
            : local.settings.ownerName || seed.settings.ownerName
          : typeof wsData.ownerName === 'string'
          ? wsData.ownerName
          : local.settings.ownerName,
        address: typeof wsData.address === 'string' ? wsData.address : local.settings.address,
        phone: typeof wsData.phone === 'string' ? wsData.phone : local.settings.phone,
        email: typeof wsData.email === 'string' ? wsData.email : local.settings.email,
        city: typeof wsData.city === 'string' ? wsData.city : local.settings.city,
        ntnGst: typeof wsData.ntnGst === 'string' ? wsData.ntnGst : local.settings.ntnGst,
        logoUrl:
          typeof wsData.logoUrl === 'string'
            ? wsData.logoUrl
            : local.settings.logoUrl !== undefined
            ? local.settings.logoUrl
            : seed.settings.logoUrl,
        ...(isValidThemeId(wsData.themeId)
          ? { themeId: wsData.themeId }
          : isValidThemeId(local.settings.themeId)
          ? { themeId: local.settings.themeId }
          : {}),
        ...(typeof wsData.showLogoOnInvoice === 'boolean'
          ? { showLogoOnInvoice: wsData.showLogoOnInvoice }
          : typeof local.settings.showLogoOnInvoice === 'boolean'
          ? { showLogoOnInvoice: local.settings.showLogoOnInvoice }
          : {}),
        rmbRate: typeof wsData.rmbRate === 'number' ? wsData.rmbRate : seed.settings.rmbRate,
        lowStockLimit:
          typeof wsData.lowStockLimit === 'number'
            ? wsData.lowStockLimit
            : seed.settings.lowStockLimit,
        defaultCourierCharges:
          typeof wsData.defaultCourierCharges === 'number'
            ? wsData.defaultCourierCharges
            : local.settings.defaultCourierCharges,
      },
      masterData: (() => {
        const attrEntries = ledgerEntries.filter((e) => e.kind === 'item_attribute');
        const remoteColours = attrEntries
          .filter((e) => e.attribute === 'colours' && typeof e.value === 'string')
          .map((e) => e.value as string);
        const remoteSizes = attrEntries
          .filter((e) => e.attribute === 'sizes' && typeof e.value === 'string')
          .map((e) => e.value as string);
        const remoteShapes = attrEntries
          .filter((e) => e.attribute === 'shapes' && typeof e.value === 'string')
          .map((e) => e.value as string);
        return {
          ...local.masterData,
          ...(wsData.masterData || {}),
          colours: getItemColours([
            ...(Array.isArray(wsData.masterData?.colours) ? wsData.masterData.colours : []),
            ...(local.masterData.colours || []),
            ...remoteColours,
          ]),
          sizes: getItemSizes([
            ...(Array.isArray(wsData.masterData?.sizes) ? wsData.masterData.sizes : []),
            ...(local.masterData.sizes || []),
            ...remoteSizes,
          ]),
          shapes: getItemShapes([
            ...(Array.isArray(wsData.masterData?.shapes) ? wsData.masterData.shapes : []),
            ...(local.masterData.shapes || []),
            ...remoteShapes,
          ]),
          subCategories: Array.isArray(wsData.masterData?.subCategories)
            ? wsData.masterData.subCategories
            : local.masterData.subCategories,
          deletedSubCategories: Array.isArray(wsData.masterData?.deletedSubCategories)
            ? wsData.masterData.deletedSubCategories
            : local.masterData.deletedSubCategories || [],
          expenseCategories: getExpenseCategories(
            Array.isArray(wsData.masterData?.expenseCategories)
              ? [...wsData.masterData.expenseCategories, ...(local.masterData.expenseCategories || [])]
              : local.masterData.expenseCategories,
          ),
        };
      })(),
      inventory: inventory.length > 0 ? inventory : local.inventory,
      sales: (sales.length > 0 ? sales : local.sales).map(
        (s) =>
          normalizeSaleInvoice(s, saleReturns.length > 0 ? saleReturns : local.saleReturns).sale,
      ),
      saleReturns: saleReturns.length > 0 ? saleReturns : local.saleReturns,
      purchases,
      shipments: migratedRemoteShipments,
      parties: parties.length > 0 ? parties : local.parties,
      expenses:
        ledgerEntries.filter((e) => e.kind === 'expense').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'expense') as unknown as LedgerEntry[])
          : local.expenses,
      carries:
        ledgerEntries.filter((e) => e.kind === 'carry').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'carry') as unknown as LedgerEntry[])
          : local.carries,
      vendorPayments:
        ledgerEntries.filter((e) => e.kind === 'vendor_payment').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'vendor_payment') as unknown as VendorPaymentEntry[])
          : local.vendorPayments || [],
      customerReceivings:
        ledgerEntries.filter((e) => e.kind === 'customer_receiving').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'customer_receiving') as unknown as CustomerReceivingEntry[])
          : local.customerReceivings || [],
      cashSales:
        ledgerEntries.filter((e) => e.kind === 'cash_sale').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'cash_sale') as unknown as CashSaleEntry[])
          : local.cashSales || [],
      carryInvoices: migratedRemoteCarry,
      cashOpening: (() => {
        const remote = ledgerEntries.find(
          (e) => e.kind === 'opening_balance' && e.id === 'cash_opening_balance',
        );
        if (remote) {
          return {
            amount: Number(remote.amount) || 0,
            date: typeof remote.date === 'string' ? remote.date : formatDateDDMMYYYY(),
            updatedAt: typeof remote.updatedAt === 'string' ? remote.updatedAt : undefined,
          } as CashOpeningBalance;
        }
        return local.cashOpening || { amount: 0, date: formatDateDDMMYYYY() };
      })(),
      paymentAccounts:
        ledgerEntries.filter((e) => e.kind === 'payment_account').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'payment_account') as unknown as PaymentAccount[])
          : local.paymentAccounts || [],
      costAuditHistory:
        ledgerEntries.filter((e) => e.kind === 'inventory_cost_audit').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'inventory_cost_audit') as unknown as CostAuditRecord[])
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
          : local.costAuditHistory || [],
      goodsReturns:
        ledgerEntries.filter((e) => e.kind === 'goods_return').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'goods_return') as unknown as GoodsReturnRecord[])
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
          : local.goodsReturns || [],
      damageEntries:
        ledgerEntries.filter((e) => e.kind === 'damage_entry').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'damage_entry') as unknown as DamageEntryRecord[])
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
          : local.damageEntries || [],
      stockAdjustments:
        ledgerEntries.filter((e) => e.kind === 'stock_adjustment').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'stock_adjustment') as unknown as StockAdjustmentRecord[])
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
          : local.stockAdjustments || [],
      karigars:
        ledgerEntries.filter((e) => e.kind === 'karigar').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'karigar') as unknown as KarigarRecord[])
          : local.karigars || [],
      productionOrders:
        ledgerEntries.filter((e) => e.kind === 'production_order').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'production_order') as unknown as ProductionOrder[])
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
          : local.productionOrders || [],
      karigarPayments:
        ledgerEntries.filter((e) => e.kind === 'karigar_payment').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'karigar_payment') as unknown as KarigarPaymentRecord[])
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
          : local.karigarPayments || [],
      excelImportBatches:
        ledgerEntries.filter((e) => e.kind === 'excel_import_batch').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'excel_import_batch') as unknown as ExcelImportBatchRecord[])
              .sort((a, b) => (b.importedAtMs || 0) - (a.importedAtMs || 0))
          : local.excelImportBatches || [],
      darazOrders:
        ledgerEntries.filter((e) => e.kind === 'daraz_order').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'daraz_order') as unknown as DarazOrderRecord[])
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
          : local.darazOrders || [],
      cancelledSaleReturnIds: Array.from(
        new Set([
          ...(local.cancelledSaleReturnIds || []),
          ...ledgerEntries
            .filter((e) => e.kind === 'cancelled_sale_return' && typeof e.saleReturnId === 'string')
            .map((e) => e.saleReturnId as string),
        ]),
      ),
      consignmentServices: getConsignmentServices([
        ...(local.consignmentServices || []),
        ...(ledgerEntries.filter((e) => e.kind === 'consignment_service') as unknown as ConsignmentService[]),
      ]),
      tasks,
      chatMessages,
      auditLogs: auditLogs.length > 0 ? auditLogs : local.auditLogs,
      onlineState: {
        active: Boolean(wsData.onlineActive),
        platforms: wsData.onlineState?.platforms || local.onlineState.platforms,
        orders: onlineOrders,
      },
    };
  } catch (error) {
    console.warn('Firestore sync skipped or waiting for permissions:', error);
    void uid;
    return null;
  }
}

const ALLOWED_SALE_FIRESTORE_KEYS = new Set([
  'id',
  'invoiceNo',
  'date',
  'customerName',
  'customerPhone',
  'billingAddress',
  'city',
  'shippingAddress',
  'consignmentNo',
  'expectedDelivery',
  'items',
  'subtotal',
  'courierCharges',
  'grandTotal',
  'paidAmount',
  'paymentMethod',
  'dispatched',
  'stockDeducted',
  'dispatchedBy',
  'dispatchedByEmail',
  'dispatchedAt',
  'returned',
  'createdBy',
  'ownerUid',
  'updatedAt',
  'lastModifiedBy',
  'lastModifiedAt',
  'lastModifiedAtMs',
]);

export async function syncSaleInvoiceToFirestore(sale: SaleInvoice): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) {
    return;
  }
  const cleanPayload: Record<string, unknown> = { ownerUid: auth.currentUser.uid };
  for (const [key, value] of Object.entries(sale)) {
    if (ALLOWED_SALE_FIRESTORE_KEYS.has(key) && value !== undefined) {
      cleanPayload[key] = value;
    }
  }
  const colPath = `workspaces/${wsId}/sales/${sale.id}`;
  try {
    await setDoc(doc(db, 'workspaces', wsId, 'sales', sale.id), cleanPayload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncPartyToFirestore(party: PartyRecord): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) {
    return;
  }
  const cleanPayload: Record<string, unknown> = {
    ownerUid: auth.currentUser.uid,
    updatedAt: new Date().toISOString(),
  };
  for (const [key, value] of Object.entries(party)) {
    if (value !== undefined) {
      cleanPayload[key] = value;
    }
  }
  const colPath = `workspaces/${wsId}/parties/${party.id}`;
  try {
    await setDoc(doc(db, 'workspaces', wsId, 'parties', party.id), cleanPayload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

const ALLOWED_INVENTORY_FIRESTORE_KEYS = new Set([
  'id',
  'sku',
  'name',
  'category',
  'subCategory',
  'colour',
  'size',
  'shape',
  'oneTp',
  'unit',
  'batch',
  'centRmb',
  'freight',
  'freightMode',
  'inHand',
  'salePricePkr',
  'supplier',
  'remarks',
  'pieces',
  'totalWeightGrams',
  'costPerGramPkr',
  'costAuditMultiplier',
  'ownerUid',
  'updatedAt',
  'lastModifiedBy',
  'lastModifiedAt',
  'lastModifiedAtMs',
]);

export async function syncInventoryItemToFirestore(item: InventoryItem): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) {
    return;
  }
  const cleanPayload: Record<string, unknown> = {
    ownerUid: auth.currentUser.uid,
    updatedAt: item.updatedAt || new Date().toISOString(),
  };
  for (const [key, value] of Object.entries(item)) {
    if (ALLOWED_INVENTORY_FIRESTORE_KEYS.has(key) && value !== undefined) {
      cleanPayload[key] = value;
    }
  }
  const colPath = `workspaces/${wsId}/inventory/${item.id}`;
  try {
    await setDoc(doc(db, 'workspaces', wsId, 'inventory', item.id), cleanPayload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncPurchaseToFirestore(purchase: PurchaseRecord): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) {
    return;
  }
  const cleanPayload: Record<string, unknown> = {
    ownerUid: auth.currentUser.uid,
    updatedAt: new Date().toISOString(),
  };
  for (const [key, value] of Object.entries(purchase)) {
    if (value !== undefined) {
      cleanPayload[key] = value;
    }
  }
  const colPath = `workspaces/${wsId}/purchases/${purchase.id}`;
  try {
    await setDoc(doc(db, 'workspaces', wsId, 'purchases', purchase.id), cleanPayload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function deleteInventoryItemFromFirestore(itemId: string): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified || !itemId) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) {
    return;
  }
  const colPath = `workspaces/${wsId}/inventory/${itemId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'inventory', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colPath);
  }
}

export async function deletePurchaseFromFirestore(purchaseId: string): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified || !purchaseId) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) {
    return;
  }
  const colPath = `workspaces/${wsId}/purchases/${purchaseId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'purchases', purchaseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colPath);
  }
}

export async function syncItemsInChunks<T>(
  items: readonly T[],
  fn: (item: T) => Promise<void>,
  chunkSize = 20,
): Promise<void> {
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    await Promise.all(chunk.map((item) => fn(item).catch(() => {})));
  }
}

export async function pushWorkspaceSnapshotToFirestore(
  data: ABMSDatabase,
  meta?: { lastModifiedBy: string; lastModifiedAt: string; lastModifiedAtMs: number },
): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const uid = auth.currentUser.uid;
  const userEmail = (auth.currentUser.email || '').trim().toLowerCase();
  const isOwnerUser = isOwnerEmail(userEmail);
  const wsId = isOwnerUser ? OWNER_WORKSPACE_ID : getWorkspaceIdForUser(uid, userEmail);
  const isTenantOwner = wsId === getWorkspaceIdForUser(uid, userEmail);
  const wsPath = `workspaces/${wsId}`;

  if (isOwnerUser || isTenantOwner) {
    try {
      const logoForFirestore =
        typeof data.settings.logoUrl === 'string' && data.settings.logoUrl.length <= 800000
          ? data.settings.logoUrl
          : undefined;
      await setDoc(
        doc(db, 'workspaces', wsId),
        {
          id: wsId,
          ownerEmail: isOwnerUser ? OWNER_EMAIL : userEmail,
          ownerUid: uid,
          companyName: data.settings.companyName,
          subtitle: data.settings.subtitle,
          ownerName: data.settings.ownerName,
          address: data.settings.address,
          phone: data.settings.phone,
          email: data.settings.email,
          city: data.settings.city,
          ntnGst: data.settings.ntnGst || '',
          ...(logoForFirestore !== undefined ? { logoUrl: logoForFirestore } : {}),
          ...(isValidThemeId(data.settings.themeId) ? { themeId: data.settings.themeId } : {}),
          ...(typeof data.settings.showLogoOnInvoice === 'boolean'
            ? { showLogoOnInvoice: data.settings.showLogoOnInvoice }
            : {}),
          rmbRate: data.settings.rmbRate,
          lowStockLimit: data.settings.lowStockLimit,
          defaultCourierCharges: data.settings.defaultCourierCharges,
          onlineActive: data.onlineState.active,
          masterData: data.masterData,
          updatedAt: new Date().toISOString(),
          ...(meta
            ? {
                lastModifiedBy: meta.lastModifiedBy,
                lastModifiedAt: meta.lastModifiedAt,
                lastModifiedAtMs: meta.lastModifiedAtMs,
              }
            : {}),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, wsPath);
    }
  }
}

export async function syncRozanaEntryToFirestore(
  entry:
    | (CashSaleEntry & { kind: 'cash_sale' })
    | (CarryInvoice & { kind: 'carry_invoice' })
    | (VendorPaymentEntry & { kind: 'vendor_payment' })
    | (CustomerReceivingEntry & { kind: 'customer_receiving' })
    | LedgerEntry,
): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${entry.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', entry.id),
      {
        ...entry,
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function deleteRozanaEntryFromFirestore(entryId: string): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) return;
  const colPath = `workspaces/${wsId}/ledgerEntries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'ledgerEntries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colPath);
  }
}

export async function syncCashOpeningToFirestore(opening: CashOpeningBalance): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) return;
  const colPath = `workspaces/${wsId}/ledgerEntries/cash_opening_balance`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', 'cash_opening_balance'),
      {
        id: 'cash_opening_balance',
        kind: 'opening_balance',
        amount: Number(opening.amount) || 0,
        date: opening.date,
        updatedAt: opening.updatedAt || new Date().toISOString(),
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncPaymentAccountToFirestore(account: PaymentAccount): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) return;
  const colPath = `workspaces/${wsId}/ledgerEntries/${account.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', account.id),
      {
        ...account,
        kind: 'payment_account',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function deletePaymentAccountFromFirestore(accountId: string): Promise<void> {
  return deleteRozanaEntryFromFirestore(accountId);
}

export async function syncConsignmentServiceToFirestore(service: ConsignmentService): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${service.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', service.id),
      {
        ...service,
        kind: 'consignment_service',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncItemAttributeToFirestore(
  attribute: 'sizes' | 'colours' | 'shapes',
  value: string,
): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const clean = value.trim();
  if (!clean) return;
  const wsId = getActiveWorkspaceId();
  const slug = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  const docId = `attr_${attribute}_${slug || Date.now()}`;
  const colPath = `workspaces/${wsId}/ledgerEntries/${docId}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', docId),
      {
        id: docId,
        kind: 'item_attribute',
        attribute,
        value: clean,
        ownerUid: auth.currentUser.uid,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncCostAuditToFirestore(record: CostAuditRecord): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${record.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', record.id),
      {
        ...record,
        kind: 'inventory_cost_audit',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncGoodsReturnToFirestore(record: GoodsReturnRecord): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${record.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', record.id),
      {
        ...record,
        kind: 'goods_return',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncDamageEntryToFirestore(record: DamageEntryRecord): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${record.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', record.id),
      {
        ...record,
        kind: 'damage_entry',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncStockAdjustmentToFirestore(record: StockAdjustmentRecord): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${record.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', record.id),
      {
        ...record,
        kind: 'stock_adjustment',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncKarigarToFirestore(record: KarigarRecord): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${record.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', record.id),
      {
        ...record,
        kind: 'karigar',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncProductionOrderToFirestore(record: ProductionOrder): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${record.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', record.id),
      {
        ...record,
        kind: 'production_order',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncKarigarPaymentToFirestore(record: KarigarPaymentRecord): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${record.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', record.id),
      {
        ...record,
        kind: 'karigar_payment',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncDarazOrderToFirestore(record: DarazOrderRecord): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${record.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', record.id),
      {
        ...record,
        kind: 'daraz_order',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function deleteDarazOrderFromFirestore(orderId: string): Promise<void> {
  return deleteRozanaEntryFromFirestore(orderId);
}

export async function syncCancelledSaleReturnToFirestore(saleReturnId: string): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const docId = `cancel_sr_${saleReturnId}`;
  const colPath = `workspaces/${wsId}/ledgerEntries/${docId}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', docId),
      {
        id: docId,
        kind: 'cancelled_sale_return',
        saleReturnId,
        cancelledAt: new Date().toISOString(),
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncExcelImportBatchToFirestore(
  batch: ExcelImportBatchRecord,
): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const colPath = `workspaces/${wsId}/ledgerEntries/${batch.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', wsId, 'ledgerEntries', batch.id),
      {
        ...batch,
        kind: 'excel_import_batch',
        ownerUid: auth.currentUser.uid,
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

/**
 * Deletes ONLY the active workspace's business subcollection documents.
 * Never touches other companies/workspaces or login accounts (staffMembers / users).
 */
export async function clearWorkspaceDataInFirestore(): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const wsId = getActiveWorkspaceId();
  const userEmail = auth.currentUser.email?.toLowerCase();
  if (!isOwnerEmail(userEmail) && wsId !== getWorkspaceIdForUser(auth.currentUser.uid, userEmail)) return;
  const collections = [
    'inventory',
    'sales',
    'purchases',
    'shipments',
    'parties',
    'ledgerEntries',
    'tasks',
    'chatMessages',
    'onlineOrders',
  ];
  for (const subName of collections) {
    const colPath = `workspaces/${wsId}/${subName}`;
    try {
      const q = query(collection(db, colPath), where('ownerUid', '!=', ''), limit(500));
      const snap = await getDocs(q);
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    } catch {
      // Continue clearing other collections even if one is empty or restricted
    }
  }
}

function getFirestoreSubcollectionForSyncKey(col: SyncCollectionKey): string | null {
  switch (col) {
    case 'inventory':
      return 'inventory';
    case 'sales':
      return 'sales';
    case 'saleReturns':
      return 'saleReturns';
    case 'purchases':
      return 'purchases';
    case 'shipments':
      return 'shipments';
    case 'parties':
      return 'parties';
    case 'tasks':
      return 'tasks';
    case 'chatMessages':
      return 'chatMessages';
    case 'onlineOrders':
      return 'onlineOrders';
    case 'expenses':
    case 'carries':
    case 'vendorPayments':
    case 'customerReceivings':
    case 'cashSales':
    case 'carryInvoices':
    case 'cashOpening':
    case 'paymentAccounts':
    case 'costAuditHistory':
    case 'goodsReturns':
    case 'damageEntries':
    case 'stockAdjustments':
    case 'karigars':
    case 'productionOrders':
    case 'karigarPayments':
    case 'excelImportBatches':
    case 'consignmentServices':
    case 'darazOrders':
      return 'ledgerEntries';
    default:
      return null;
  }
}

/**
 * Flushes a single queued sync operation to Firestore cleanly (idempotent upsert/delete).
 * Returns true if persisted, false if skipped (unauthenticated), or throws on network/permission error.
 */
export async function executeQueuedSyncOperation(
  op: QueuedSyncOperation,
  latestDb: ABMSDatabase,
): Promise<boolean> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return false;
  const uid = auth.currentUser.uid;
  const userEmail = (auth.currentUser.email || '').trim().toLowerCase();
  const isOwnerUser = isOwnerEmail(userEmail);
  const wsId = getActiveWorkspaceId();
  const isTenantOwner = wsId === getWorkspaceIdForUser(uid, userEmail);

  if (op.collection === 'workspace') {
    if (!isOwnerUser && !isTenantOwner) return true;
    await pushWorkspaceSnapshotToFirestore(latestDb, op.meta);
    return true;
  }

  const subCol = getFirestoreSubcollectionForSyncKey(op.collection);
  if (!subCol || !op.docId) return true;
  const docPath = `workspaces/${wsId}/${subCol}/${op.docId}`;
  const ref = doc(db, 'workspaces', wsId, subCol, op.docId);

  if (op.op === 'delete') {
    if (op.collection === 'saleReturns') return true;
    if (!isOwnerUser && !isTenantOwner) return true;
    try {
      await deleteDoc(ref);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  }

  const rawPayload = op.payload || {};
  const cleanPayload: Record<string, unknown> = {
    ownerUid: uid,
  };
  if (subCol === 'sales') {
    for (const [k, v] of Object.entries(rawPayload)) {
      if (ALLOWED_SALE_FIRESTORE_KEYS.has(k) && v !== undefined) {
        cleanPayload[k] = v;
      }
    }
    if (typeof cleanPayload.updatedAt !== 'string') {
      cleanPayload.updatedAt = new Date(op.meta.lastModifiedAtMs).toISOString();
    }
  } else if (subCol === 'inventory') {
    for (const [k, v] of Object.entries(rawPayload)) {
      if (ALLOWED_INVENTORY_FIRESTORE_KEYS.has(k) && v !== undefined) {
        cleanPayload[k] = v;
      }
    }
    if (typeof cleanPayload.updatedAt !== 'string') {
      cleanPayload.updatedAt = new Date(op.meta.lastModifiedAtMs).toISOString();
    }
  } else {
    for (const [k, v] of Object.entries(rawPayload)) {
      if (v !== undefined) {
        cleanPayload[k] = v;
      }
    }
  }

  try {
    await setDoc(ref, cleanPayload, { merge: true });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export interface WorkspaceRealtimeCallbacks {
  onWorkspaceDoc: (wsData: Record<string, unknown>, fromCache: boolean) => void;
  onCollectionSnapshot: (
    collection: SyncCollectionKey,
    items: Record<string, unknown>[],
    fromCache: boolean,
  ) => void;
  onLedgerSnapshot: (entries: Record<string, unknown>[], fromCache: boolean) => void;
  onError?: (err: unknown, path: string) => void;
}

/**
 * Attaches bounded real-time onSnapshot listeners for the active workspace so
 * every price, stock, purchase, sale, vendor, customer, ledger, and settings change
 * arrives immediately on all connected phones, staff devices, and computers without refresh.
 */
export function subscribeToWorkspaceRealtime(
  wsId: string,
  callbacks: WorkspaceRealtimeCallbacks,
): () => void {
  if (!db || !auth?.currentUser || !wsId) {
    return () => {};
  }

  const unsubs: Array<() => void> = [];
  const wsPath = `workspaces/${wsId}`;

  // 1. Live workspace doc (settings, masterData, onlineActive)
  try {
    const unsubWs = onSnapshot(
      doc(db, 'workspaces', wsId),
      (snap) => {
        if (!snap.exists()) return;
        callbacks.onWorkspaceDoc(snap.data() as Record<string, unknown>, snap.metadata.fromCache);
      },
      (err) => {
        callbacks.onError?.(err, wsPath);
      },
    );
    unsubs.push(unsubWs);
  } catch (err) {
    callbacks.onError?.(err, wsPath);
  }

  // 2. Direct subcollections
  const directCollections: Array<{ key: SyncCollectionKey; pathName: string }> = [
    { key: 'inventory', pathName: 'inventory' },
    { key: 'sales', pathName: 'sales' },
    { key: 'saleReturns', pathName: 'saleReturns' },
    { key: 'purchases', pathName: 'purchases' },
    { key: 'shipments', pathName: 'shipments' },
    { key: 'parties', pathName: 'parties' },
    { key: 'tasks', pathName: 'tasks' },
    { key: 'chatMessages', pathName: 'chatMessages' },
    { key: 'onlineOrders', pathName: 'onlineOrders' },
  ];

  for (const entry of directCollections) {
    const colPath = `${wsPath}/${entry.pathName}`;
    try {
      const q = query(collection(db, colPath), where('ownerUid', '!=', ''), limit(500));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => d.data() as Record<string, unknown>);
          callbacks.onCollectionSnapshot(entry.key, items, snap.metadata.fromCache);
        },
        (err) => {
          callbacks.onError?.(err, colPath);
        },
      );
      unsubs.push(unsub);
    } catch (err) {
      callbacks.onError?.(err, colPath);
    }
  }

  // 3. Multiplexed ledgerEntries subcollection
  const ledgerPath = `${wsPath}/ledgerEntries`;
  try {
    const q = query(collection(db, ledgerPath), where('ownerUid', '!=', ''), limit(500));
    const unsubLedger = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as Record<string, unknown>);
        callbacks.onLedgerSnapshot(items, snap.metadata.fromCache);
      },
      (err) => {
        callbacks.onError?.(err, ledgerPath);
      },
    );
    unsubs.push(unsubLedger);
  } catch (err) {
    callbacks.onError?.(err, ledgerPath);
  }

  return () => {
    for (const unsub of unsubs) {
      try {
        unsub();
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}
