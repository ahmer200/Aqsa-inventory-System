import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../config/firebaseConfig';
import type {
  ABMSDatabase,
  CarryInvoice,
  CashSaleEntry,
  CustomerReceivingEntry,
  LedgerEntry,
  VendorPaymentEntry,
} from '../types/abms';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import {
  createInitialDatabase,
  DEFAULT_COMPANY_LOGO,
  DEFAULT_COMPANY_NAME,
  DEFAULT_COMPANY_OWNER,
  getExpenseCategories,
  OWNER_EMAIL,
  OWNER_NAME,
} from '../utils/seedData';

const STORAGE_KEY = 'abms_na_gems_db_v1';
const AUTO_BACKUP_HISTORY_KEY = 'abms_auto_backups_30d_v1';
const WORKSPACE_ID = 'na_gems';

export interface AutoBackupEntry {
  date: string;
  createdAt: string;
  data: ABMSDatabase;
}

export function loadLocalDatabase(): ABMSDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createInitialDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<ABMSDatabase>;
    const seed = createInitialDatabase();
    const rawSettings = parsed.settings;
    const upgradedCompanyName =
      !rawSettings?.companyName || rawSettings.companyName === "N.A GEM'S"
        ? DEFAULT_COMPANY_NAME
        : rawSettings.companyName;
    const upgradedOwnerName =
      !rawSettings?.ownerName || rawSettings.ownerName === OWNER_NAME
        ? DEFAULT_COMPANY_OWNER
        : rawSettings.ownerName;
    const resolvedLogoUrl =
      rawSettings && Object.prototype.hasOwnProperty.call(rawSettings, 'logoUrl')
        ? rawSettings.logoUrl
        : DEFAULT_COMPANY_LOGO;

    return {
      ...seed,
      ...parsed,
      settings: {
        ...seed.settings,
        ...(rawSettings || {}),
        companyName: upgradedCompanyName,
        ownerName: upgradedOwnerName,
        logoUrl: resolvedLogoUrl,
      },
      masterData: {
        ...seed.masterData,
        ...(parsed.masterData || {}),
        subCategories: Array.isArray(parsed.masterData?.subCategories)
          ? parsed.masterData.subCategories
          : seed.masterData.subCategories,
        expenseCategories: getExpenseCategories(parsed.masterData?.expenseCategories),
      },
      vendorPayments: Array.isArray(parsed.vendorPayments) ? parsed.vendorPayments : [],
      customerReceivings: Array.isArray(parsed.customerReceivings) ? parsed.customerReceivings : [],
      cashSales: Array.isArray(parsed.cashSales) ? parsed.cashSales : [],
      carryInvoices: Array.isArray(parsed.carryInvoices) ? parsed.carryInvoices : [],
      users: (parsed.users && parsed.users.length > 0 ? parsed.users : seed.users).map((u) => ({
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
      sales: (Array.isArray(parsed.sales) ? parsed.sales : seed.sales).map((s) => ({
        ...s,
        stockDeducted:
          typeof s.stockDeducted === 'boolean' ? s.stockDeducted : Boolean(s.dispatched),
      })),
      saleReturns: Array.isArray(parsed.saleReturns) ? parsed.saleReturns : [],
      onlineState: {
        active: Boolean(parsed.onlineState?.active),
        platforms: {
          ...seed.onlineState.platforms,
          ...(parsed.onlineState?.platforms || {}),
        },
        orders: parsed.onlineState?.orders || [],
      },
    };
  } catch {
    const seed = createInitialDatabase();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
}

export function saveLocalDatabase(data: ABMSDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  maybeRunAutoDailyBackup(data);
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

export async function syncDatabaseFromFirestore(): Promise<ABMSDatabase | null> {
  if (!db || !auth?.currentUser) return null;
  const uid = auth.currentUser.uid;
  const workspacePath = `workspaces/${WORKSPACE_ID}`;
  try {
    const wsSnap = await getDoc(doc(db, 'workspaces', WORKSPACE_ID));
    if (!wsSnap.exists()) {
      return null;
    }
    const wsData = wsSnap.data();
    const seed = createInitialDatabase();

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
    return {
      ...local,
      settings: {
        ...seed.settings,
        ...local.settings,
        companyName:
          wsData.companyName && wsData.companyName !== "N.A GEM'S"
            ? wsData.companyName
            : local.settings.companyName || seed.settings.companyName,
        subtitle: typeof wsData.subtitle === 'string' ? wsData.subtitle : local.settings.subtitle,
        ownerName:
          wsData.ownerName && wsData.ownerName !== OWNER_NAME
            ? wsData.ownerName
            : local.settings.ownerName || seed.settings.ownerName,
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
      masterData: {
        ...local.masterData,
        ...(wsData.masterData || {}),
        subCategories: Array.isArray(wsData.masterData?.subCategories)
          ? wsData.masterData.subCategories
          : local.masterData.subCategories,
        expenseCategories: getExpenseCategories(
          Array.isArray(wsData.masterData?.expenseCategories)
            ? [...wsData.masterData.expenseCategories, ...(local.masterData.expenseCategories || [])]
            : local.masterData.expenseCategories,
        ),
      },
      inventory: inventory.length > 0 ? inventory : local.inventory,
      sales: (sales.length > 0 ? sales : local.sales).map((s) => ({
        ...s,
        stockDeducted:
          typeof s.stockDeducted === 'boolean' ? s.stockDeducted : Boolean(s.dispatched),
      })),
      saleReturns: saleReturns.length > 0 ? saleReturns : local.saleReturns,
      purchases,
      shipments,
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
      carryInvoices:
        ledgerEntries.filter((e) => e.kind === 'carry_invoice').length > 0
          ? (ledgerEntries.filter((e) => e.kind === 'carry_invoice') as unknown as CarryInvoice[])
          : local.carryInvoices || [],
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

export async function pushWorkspaceSnapshotToFirestore(data: ABMSDatabase): Promise<void> {
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return;
  const uid = auth.currentUser.uid;
  const isOwnerUser = auth.currentUser.email?.toLowerCase() === OWNER_EMAIL.toLowerCase();
  const wsPath = `workspaces/${WORKSPACE_ID}`;

  if (isOwnerUser) {
    try {
      const logoForFirestore =
        typeof data.settings.logoUrl === 'string' && data.settings.logoUrl.length <= 800000
          ? data.settings.logoUrl
          : undefined;
      await setDoc(
        doc(db, 'workspaces', WORKSPACE_ID),
        {
          id: WORKSPACE_ID,
          ownerEmail: OWNER_EMAIL,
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
          rmbRate: data.settings.rmbRate,
          lowStockLimit: data.settings.lowStockLimit,
          defaultCourierCharges: data.settings.defaultCourierCharges,
          onlineActive: data.onlineState.active,
          masterData: data.masterData,
          updatedAt: new Date().toISOString(),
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
  const colPath = `workspaces/${WORKSPACE_ID}/ledgerEntries/${entry.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', WORKSPACE_ID, 'ledgerEntries', entry.id),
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
  if (auth.currentUser.email?.toLowerCase() !== OWNER_EMAIL.toLowerCase()) return;
  const colPath = `workspaces/${WORKSPACE_ID}/ledgerEntries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'ledgerEntries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colPath);
  }
}

