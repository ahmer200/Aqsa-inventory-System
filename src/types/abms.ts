export type ScreenId =
  | 'dashboard'
  | 'sale'
  | 'sale_return'
  | 'purchase'
  | 'inventory'
  | 'shipments'
  | 'reports'
  | 'daily_closing'
  | 'vendor'
  | 'customer'
  | 'chat'
  | 'settings'
  | 'online'
  | 'news_rates'
  | 'rozana_entry'
  | 'carry_invoice'
  | 'invoice_panel'
  | 'ledger_assistant'
  | 'birthstone_zaicha'
  | 'production'
  | 'daraz_orders'
  | 'sale_profit'
  | 'subscription'
  | 'owner_subscriptions';

export type RozanaTabId =
  | 'cash_sale'
  | 'customer_receiving'
  | 'vendor_payment'
  | 'expense'
  | 'aaj_ka_hisab';

export type ThemeMode = 'light' | 'dark';
export type ThemeModePreference = 'light' | 'dark' | 'system';

export type ReportId =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13;

export type FontSizeOption = 'small' | 'medium' | 'large';
export type LanguageOption = 'en' | 'ur';
export type PaymentMethod = 'Cash' | 'Bank' | 'JazzCash' | 'EasyPaisa';
export type AccountType = 'bank' | 'easypaisa' | 'jazzcash';

export interface PaymentAccount {
  id: string;
  type: AccountType;
  name: string; // Bank Name (for bank) or Account Title (for wallet)
  title: string; // Account Title / Name
  accountNumber?: string; // Bank Account Number (optional) or Mobile Number
  openingBalance: number;
  openingDate: string; // DD.MM.YYYY
  createdAt?: string;
  updatedAt?: string;
}

export interface CashOpeningBalance {
  amount: number;
  date: string; // DD.MM.YYYY
  updatedAt?: string;
}

export type FreightMode = 'By Sea' | 'By Air';
export type OnlinePlatformId = 'daraz' | 'ebay' | 'shopify' | 'yuplify' | 'alibaba';
export type OnlineOrderStatus = 'Pending' | 'Packed' | 'Shipped' | 'Delivered' | 'Cancelled';

export interface StaffPermissions {
  canEdit: boolean;
  canDelete: boolean;
  canChat: boolean;
  canDispatch: boolean;
  canCreateSaleReturn: boolean;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: 'Owner' | 'Staff';
  passwordHash?: string;
  passwordSalt?: string;
  allowedScreens: ScreenId[];
  allowedReports: ReportId[];
  permissions: StaffPermissions;
  locked?: boolean;
  active: boolean;
}

export interface InventoryItem {
  id: string;
  sku: string;
  /** Local-only legacy SKU convenience field (synced via `Purana Code: ...` in remarks) */
  oldSku?: string;
  name: string;
  category: string;
  subCategory: string;
  colour: string;
  size: string;
  shape: string;
  oneTp: string;
  unit: string;
  batch: string;
  centRmb: number;
  freight: number;
  freightMode: FreightMode;
  inHand: number;
  salePricePkr: number;
  supplier: string;
  remarks: string;
  updatedAt: string;
  /** Optional image shown ONLY inside Item Detail popup (never in list rows) */
  photoUrl?: string;
  /** Gram-based Cost Audit fields ONLY (never auto-sets salePricePkr or invoice rate) */
  pieces?: number;
  totalWeightGrams?: number;
  costPerGramPkr?: number;
  costAuditMultiplier?: number;
}

export interface SaleLineItem {
  itemId: string;
  sku: string;
  detail: string;
  qty: number;
  unit: string;
  basePricePkr: number;
  ratePkr: number;
  amountPkr: number;
  costPkrAtSale: number;
}

export interface SaleInvoice {
  id: string;
  invoiceNo: string;
  date: string; // DD.MM.YYYY
  customerName: string;
  customerPhone?: string;
  billingAddress?: string;
  city: string;
  shippingAddress: string;
  consignmentNo: string;
  expectedDelivery: string;
  items: SaleLineItem[];
  subtotal: number;
  courierCharges: number;
  grandTotal: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  dispatched: boolean;
  stockDeducted?: boolean; // true once inventory has been deducted for this invoice
  dispatchedBy?: string;
  dispatchedByEmail?: string;
  dispatchedAt?: string; // DD.MM.YYYY HH:MM PKT
  returned: boolean;
  createdBy: string;
  updatedAt: string;
}

export interface SaleReturnLineItem {
  itemId: string;
  sku: string;
  detail: string;
  qtySold: number;
  qtyReturned: number;
  unit: string;
  ratePkr: number;
  amountPkr: number;
}

export interface SaleReturnInvoice {
  id: string;
  returnNo: string; // e.g. SR-1001
  originalInvoiceId: string;
  originalInvoiceNo: string;
  date: string; // DD.MM.YYYY
  createdAt: string; // DD.MM.YYYY HH:MM PKT
  createdBy: string;
  createdByEmail: string;
  customerName: string;
  customerPhone?: string;
  billingAddress?: string;
  city: string;
  items: SaleReturnLineItem[];
  subtotalReturnAmount?: number; // Sum of returned items before courier charges
  courierCharges?: number; // Optional courier charges added to totalReturnAmount
  totalReturnAmount: number;
  reason?: string;
  stockRestored: boolean;
  ledgerCredited: boolean;
}

export interface GoodsReturnRecord {
  id: string;
  returnNo: string; // e.g. GR-1, GR-2
  date: string; // DD.MM.YYYY
  vendorId: string;
  vendorName: string;
  batch: string;
  itemId: string;
  sku: string;
  itemName: string;
  unit: string;
  qty: number;
  rateRmb: number; // Auto-locked from item's Batch purchase rate (6 decimals preserved)
  amountRmb: number; // qty * rateRmb (exact RMB)
  reason: string;
  createdAt: string; // DD.MM.YYYY HH:MM PKT
  createdAtMs: number;
  createdBy: string;
  createdByEmail: string;
}

export interface DamageEntryRecord {
  id: string;
  damageNo: string; // e.g. DMG-1, DMG-2
  date: string; // DD.MM.YYYY
  batch: string;
  itemId: string;
  sku: string;
  itemName: string;
  unit: string;
  qty: number;
  reason: string;
  createdAt: string; // DD.MM.YYYY HH:MM PKT
  createdAtMs: number;
  createdBy: string;
  createdByEmail: string;
}

export interface StockAdjustmentRecord {
  id: string;
  adjNo: string; // e.g. ADJ-1, ADJ-2
  date: string; // DD.MM.YYYY
  batch: string;
  itemId: string;
  sku: string;
  itemName: string;
  unit: string;
  direction: 'increase' | 'decrease';
  qty: number;
  previousQty: number;
  newQty: number;
  reason: string;
  createdAt: string; // DD.MM.YYYY HH:MM PKT
  createdAtMs: number;
  createdBy: string;
  createdByEmail: string;
}

export interface PurchaseRecord {
  id: string;
  date: string; // DD.MM.YYYY
  sku: string;
  name: string;
  category: string;
  subCategory: string;
  colour: string;
  size: string;
  shape: string;
  oneTp: string;
  unit: string;
  batch: string;
  centRmb: number;
  freight: number;
  freightMode: FreightMode;
  rmbRate: number;
  qty: number;
  costPkr: number;
  totalCostPkr: number;
  salePricePkr: number;
  vendorId?: string;
  supplier: string;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  remarks: string;
  /** Purchase currency metadata (RMB purchases are NOT converted to PKR) */
  currency?: 'PKR' | 'RMB';
  amountRmb?: number;
  /** Gram-based Cost Audit fields ONLY (never auto-sets salePricePkr or invoice rate) */
  pieces?: number;
  totalWeightGrams?: number;
  costPerGramPkr?: number;
  costAuditMultiplier?: number;
}

export interface CostAuditRecord {
  id: string;
  date: string; // DD.MM.YYYY
  createdAt: string; // DD.MM.YYYY HH:MM PKT
  createdAtMs: number;
  itemId?: string;
  sku: string;
  itemName: string;
  batch?: string;
  supplier?: string;
  cent: number;
  pieces: number;
  freightTotal: number; // ALWAYS total freight for the whole lot, NOT per gram
  currencyRate: number;
  totalWeightGrams: number; // ALWAYS in Grams
  multiplier: number; // CONSTANT 1.01 (1%) — not editable
  costPerGramPkr: number; // ((cent * pieces + freightTotal) * currencyRate / totalWeightGrams) * 1.01
  totalLotCostPkr: number; // (cent * pieces + freightTotal) * currencyRate * 1.01
  recordedBy: string;
  recordedByEmail: string;
  note?: string;
}

export interface ShipmentPartyItem {
  id: string;
  detail: string;
  box?: number; // Separate Box / Ball count
  weightKg?: number; // Separate Weight in KG
  qty: number; // Kept synced with weightKg for backwards compatibility
  rate: number; // Legacy — Party Rate is entered in Carry Invoice, NOT Shipment
  amount: number; // Legacy — Party receivable is computed in Carry Invoice
  remarks?: string;
  itemId?: string;
  sku?: string;
}

export interface ShipmentPartyEntry {
  id: string;
  partyId?: string;
  partyName: string;
  items: ShipmentPartyItem[];
  totalBox?: number;
  totalWeightKg?: number;
  totalAmount: number;
}

export interface ShipmentRecord {
  id: string;
  shipmentNumber?: string; // Auto-generated: BS-DD-MM-YYYY-001 / BA-DD-MM-YYYY-001
  date: string; // DD.MM.YYYY
  mode: FreightMode;
  box: number;
  weight: number;
  days: number;
  detail: string;
  supplier: string;
  rate: number;
  amount: number;
  paid: number;
  parties?: ShipmentPartyEntry[];
  totalAmount?: number;
}

export interface PartyRecord {
  id: string;
  type: 'vendor' | 'customer';
  name: string;
  phone: string;
  city: string;
  billingAddress?: string;
  email?: string;
  ntnCnic?: string;
  openingBalance: number;
}

export interface LedgerEntry {
  id: string;
  kind: 'expense' | 'carry';
  date: string; // DD.MM.YYYY
  detail: string;
  amount: number;
  paidBy: PaymentMethod;
  accountId?: string;
  accountName?: string;
  category?: string;
  paidTo?: string;
  note?: string;
  createdAt?: string; // DD.MM.YYYY HH:MM PKT
  createdAtMs?: number;
  createdBy?: string;
  createdByEmail?: string;
  updatedAt?: string;
}

export interface VendorPaymentEntry {
  id: string;
  date: string; // DD.MM.YYYY
  vendorId: string;
  vendorName: string;
  amount: number;
  method: PaymentMethod;
  accountId?: string;
  accountName?: string;
  note: string;
  isAdvance?: boolean;
  advanceAmount?: number;
  createdAt: string; // DD.MM.YYYY HH:MM PKT
  createdAtMs: number;
  createdBy: string;
  createdByEmail: string;
  updatedAt?: string;
}

export interface CustomerReceivingEntry {
  id: string;
  date: string; // DD.MM.YYYY
  customerId: string;
  customerName: string;
  amount: number;
  method: PaymentMethod;
  accountId?: string;
  accountName?: string;
  note: string;
  isAdvance?: boolean;
  advanceAmount?: number;
  createdAt: string; // DD.MM.YYYY HH:MM PKT
  createdAtMs: number;
  createdBy: string;
  createdByEmail: string;
  updatedAt?: string;
}

export interface CashSaleEntry {
  id: string;
  date: string; // DD.MM.YYYY
  itemId: string;
  sku: string;
  itemName: string;
  unit: string;
  qty: number;
  rate: number;
  discount: number;
  total: number;
  costPkrAtSale: number;
  customerName: string;
  method: PaymentMethod;
  note: string;
  createdAt: string; // DD.MM.YYYY HH:MM PKT
  createdAtMs: number;
  createdBy: string;
  createdByEmail: string;
  updatedAt?: string;
}

export interface ConsignmentService {
  id: string;
  name: string;
  uanNumber: string;
  isDefault?: boolean;
}

export interface CarryInvoiceItem {
  id: string;
  source: 'shipment' | 'actual' | 'manual';
  invoiceNumber: string;
  description: string;
  boxCount: number;
  totalWeightKg: number;
  ratePerKg: number;
  amount: number;
  received: boolean; // false = Deselected / Not Received (excluded from totals)
  locked?: boolean;
  qty?: number;
  remarks?: string;
  itemId?: string;
  sku?: string;
}

export interface CarryInvoice {
  id: string;
  invoiceNo: string; // e.g. CI-1001
  shipmentNumber?: string; // e.g. BS-25-12-2026-001
  linkedShipmentId?: string; // Live link to ShipmentRecord.id
  linkedShipmentPartyId?: string; // Live link to ShipmentPartyEntry.id
  linkedShipmentPartyName?: string; // Snapshot of selected party name inside shipment
  shipmentSupplier?: string;
  shipmentDate?: string;
  shipmentDays?: number;
  shipmentDetail?: string;
  shipmentRate?: number;
  shipmentAmount?: number;
  shipmentPaid?: number;
  linkedInvoiceNo?: string; // Section 3 Invoice Number (matched & locked)
  invoiceMatchedLocked?: boolean;
  actualInvoiceNo?: string; // Section 4 Actual Goods Received Invoice Number
  date: string; // DD.MM.YYYY
  deliveredDate?: string; // DD.MM.YYYY
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  boxCount: number;
  via: FreightMode; // 'By Sea' | 'By Air'
  totalWeightKg: number;
  ratePerKg: number;
  subTotal?: number;
  cargoFreightCharges?: number;
  amount: number; // Final Total Amount (Sub Total + Cargo Freight Charges)
  paidAmount?: number; // Paid amount received from customer on this Carry Invoice
  stockDeducted?: boolean;
  deductedItems?: { itemId: string; qty: number }[];
  lineItems?: CarryInvoiceItem[];
  actualGoodsReceived?: CarryInvoiceItem[];
  manualEntries?: CarryInvoiceItem[];
  consignmentServiceId?: string;
  consignmentServiceName?: string;
  consignmentUan?: string;
  trackingId?: string;
  expectedDeliveryDate?: string;
  note?: string;
  createdAt: string; // DD.MM.YYYY HH:MM PKT
  createdAtMs: number;
  createdBy: string;
  createdByEmail: string;
  updatedAt?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  done: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderEmail: string;
  text: string;
  attachmentType?: 'image' | 'pdf' | 'invoice' | 'qr' | 'voice' | '';
  attachmentLabel?: string;
  timestamp: string;
}

export interface AuditLog {
  id: string;
  time: string;
  user: string;
  action: string;
}

export interface SubCategoryItem {
  id: string;
  name: string;
  category: string;
}

export interface DeletedSubCategoryItem extends SubCategoryItem {
  deletedAt: string;
  deletedBy?: string;
}

export interface MasterDataLists {
  categories: string[];
  subCategories: SubCategoryItem[];
  deletedSubCategories?: DeletedSubCategoryItem[];
  colours: string[];
  sizes: string[];
  shapes: string[];
  oneTps: string[];
  units: string[];
  suppliers: string[];
  expenseCategories?: string[];
  /** Highest sequential SKU number ever issued (so deleted NA-XXX numbers are never reused) */
  lastSkuNumber?: number;
}

export interface CompanySettings {
  companyName: string;
  subtitle: string;
  ownerName: string;
  ownerEmail: string;
  address: string;
  phone: string;
  ownerMobile?: string;
  ptclNumber?: string;
  assignedPersonNumber?: string;
  email: string;
  city: string;
  ntnGst?: string;
  logoUrl?: string; // undefined => default logo, '' => explicitly removed by Owner
  themeId?: string; // per-company selected theme ID from APP_THEMES
  showLogoOnInvoice?: boolean; // undefined/true => show logo on bills/invoices, false => hide on invoices
  lowStockLimit: number;
  rmbRate: number;
  defaultCourierCharges: number;
}

export type RateCardId =
  | 'gold_local_tola'
  | 'gold_local_10g'
  | 'gold_intl_oz'
  | 'silver_local_tola'
  | 'silver_intl_oz'
  | 'fx_usd_pkr'
  | 'fx_eur_pkr'
  | 'fx_gbp_pkr'
  | 'fx_aed_pkr'
  | 'fx_sar_pkr'
  | 'fx_cny_pkr';

export type RateFreshnessStatus = 'live' | 'stale' | 'manual' | 'unavailable';

export interface RateCardSnapshot {
  id: RateCardId;
  value: number | null;
  previousValue: number | null;
  currency: 'PKR' | 'USD';
  updatedAt: string | null; // ISO string of the rate's actual timestamp
  status: RateFreshnessStatus;
  source: string;
  rateLabel?: string; // e.g. 'Mid-Market Rate', 'Manual Sarafa Rate', 'Spot-Calculated'
  buying?: number | null;
  selling?: number | null;
}

export interface ManualLocalRateOverride {
  goldLocalTola?: number;
  goldLocal10g?: number;
  silverLocalTola?: number;
  updatedAt: string; // ISO string
  updatedBy: string;
  updatedByEmail: string;
}

export interface RatesCacheState {
  cards: Partial<Record<RateCardId, RateCardSnapshot>>;
  manualOverride?: ManualLocalRateOverride | null;
  lastRefreshAttemptAt?: string | null;
  lastRefreshFailed?: boolean;
  lastError?: string | null;
}

export type NewsCategory =
  | 'All'
  | 'Pakistan'
  | 'World'
  | 'Business'
  | 'Gold & Currency';

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  source: string;
  category: Exclude<NewsCategory, 'All'>;
  link: string;
  publishedAt: string; // ISO string
}

export interface NewsCacheState {
  articles: NewsArticle[];
  fetchedAt: string | null;
  failedCategories: Exclude<NewsCategory, 'All'>[];
  error?: string | null;
}

export interface PlatformCredentialConfig {
  platform: OnlinePlatformId;
  connected: boolean;
  storeName: string;
  fields: Record<string, string>; // Secrets stored masked or encrypted in state; never exported to Excel
  maskedPreview: Record<string, string>;
  lastTestedAt?: string;
  lastSyncedAt?: string;
}

export interface OnlineOrder {
  id: string;
  platform: OnlinePlatformId;
  orderId: string;
  date: string; // DD.MM.YYYY
  customerName: string;
  city: string;
  itemDetail: string;
  amount: number;
  status: OnlineOrderStatus;
  linkedInvoiceNo?: string;
}

export interface OnlineState {
  active: boolean;
  platforms: Record<OnlinePlatformId, PlatformCredentialConfig>;
  orders: OnlineOrder[];
}

export interface ABMSDatabase {
  settings: CompanySettings;
  masterData: MasterDataLists;
  users: UserAccount[];
  inventory: InventoryItem[];
  sales: SaleInvoice[];
  saleReturns: SaleReturnInvoice[];
  cancelledSaleReturnIds?: string[];
  purchases: PurchaseRecord[];
  goodsReturns?: GoodsReturnRecord[];
  damageEntries?: DamageEntryRecord[];
  stockAdjustments?: StockAdjustmentRecord[];
  shipments: ShipmentRecord[];
  parties: PartyRecord[];
  expenses: LedgerEntry[];
  carries: LedgerEntry[];
  vendorPayments?: VendorPaymentEntry[];
  customerReceivings?: CustomerReceivingEntry[];
  cashSales?: CashSaleEntry[];
  carryInvoices?: CarryInvoice[];
  consignmentServices?: ConsignmentService[];
  cashOpening?: CashOpeningBalance;
  paymentAccounts?: PaymentAccount[];
  costAuditHistory?: CostAuditRecord[];
  karigars?: KarigarRecord[];
  productionOrders?: ProductionOrder[];
  karigarPayments?: KarigarPaymentRecord[];
  excelImportBatches?: ExcelImportBatchRecord[];
  tasks: TaskItem[];
  chatMessages: ChatMessage[];
  auditLogs: AuditLog[];
  onlineState: OnlineState;
  darazOrders?: DarazOrderRecord[];
  lastAutoBackupDate?: string;
}

export type ExcelImportMode = 'opening_stock' | 'purchase';

export interface ExcelImportInventoryDelta {
  itemId: string;
  action: 'created' | 'updated';
  addedQty: number;
  previousInHand?: number;
  previousRemarks?: string;
  previousUpdatedAt?: string;
}

export interface ExcelImportBatchRecord {
  id: string;
  kind: 'excel_import_batch';
  mode: ExcelImportMode;
  fileName: string;
  fileSize: number;
  fileFingerprint: string;
  importedAt: string;
  importedAtMs: number;
  importedBy: string;
  importedByEmail: string;
  totalRows: number;
  importedCount: number;
  newItemsCount: number;
  mergedItemsCount: number;
  newBatchCount: number;
  invalidCount: number;
  totalQty: number;
  totalAmount: number;
  createdItemIds: string[];
  updatedItemDeltas: ExcelImportInventoryDelta[];
  createdPurchaseIds: string[];
  createdVendorIds: string[];
  createdCategories: string[];
  createdSuppliers: string[];
  undone?: boolean;
  undoneAt?: string;
}

export interface KarigarRecord {
  id: string;
  name: string;
  phone?: string;
  notes?: string;
  createdAt: string;
}

export interface KarigarPaymentRecord {
  id: string;
  karigarId: string;
  karigarName: string;
  date: string; // DD.MM.YYYY
  amount: number; // PKR
  method: PaymentMethod;
  note?: string;
  createdAtMs: number;
}

export interface ProductionMaterialLine {
  id: string;
  itemId: string;
  sku: string;
  name: string;
  category: string;
  unit: 'Pcs' | 'Gram';
  issuedQty: number;
  ratePerUnit: number; // PKR per unit (Gram or Pcs)
  isDana: boolean;
  returnedQty: number;
  wastageQty: number;
}

export interface ProductionReceiveLineDelta {
  lineId: string;
  itemId: string;
  sku: string;
  qty: number;
}

export type MakingRateMode = 'per_piece' | 'per_gram' | 'total';

export interface ProductionMakingRateHistoryEntry {
  id: string;
  rateMode: MakingRateMode;
  rateValue: number; // PKR
  changedAt: string; // DD.MM.YYYY
  note?: string;
}

export interface ProductionLossRecord {
  id: string;
  date: string; // DD.MM.YYYY
  kind: 'lost' | 'damage';
  pieces: number;
  weightGrams: number;
  lossAmountPkr: number; // Extra direct PKR loss (optional; 0 when material loss is absorbed across good rings)
  reason: string;
  createdAtMs: number;
}

export interface ProductionReceiveRecord {
  id: string;
  date: string; // DD.MM.YYYY
  ringsProduced: number; // Pcs
  receivedWeightGrams?: number; // Weight received (Grams)
  mazdoriPerRing: number; // PKR effective rate per ring
  makingRateMode?: MakingRateMode;
  makingRateValue?: number;
  danaPerRing: number;
  danaRateUsed: number; // PKR per dana
  totalDanaQtyUsed: number;
  materialCostPkr: number;
  danaCostPkr: number;
  mazdoriTotalPkr: number;
  totalCostPkr: number;
  costPerRingPkr: number;
  returnedLines: ProductionReceiveLineDelta[];
  wastageLines: ProductionReceiveLineDelta[];
  createdRingSku: string;
  createdRingItemId: string;
  createdRingMerged: boolean;
  createdRingBatch: string;
  notes?: string;
  createdAtMs: number;
}

export type ProductionStatus = 'Pending' | 'Completed';

export interface ProductionOrder {
  id: string;
  prodNo: string; // PRD-001, PRD-002...
  date: string; // DD.MM.YYYY
  karigarId: string;
  karigarName: string;
  ringDesignName: string;
  status: ProductionStatus;
  issuedPieces?: number;
  issuedWeightGrams?: number;
  makingRateMode?: MakingRateMode;
  makingRateValue?: number;
  makingRateHistory?: ProductionMakingRateHistoryEntry[];
  materials: ProductionMaterialLine[];
  receives: ProductionReceiveRecord[];
  losses?: ProductionLossRecord[];
  totalRingsProduced: number;
  totalMazdoriPkr: number;
  lastMazdoriPerRing: number;
  lastCostPerRingPkr: number;
  outputBatch: string;
  notes?: string;
  createdAtMs: number;
  updatedAt: string;
}

export type DarazOrderStatus =
  | 'Pending'
  | 'Packed'
  | 'Shipped'
  | 'Delivered'
  | 'Returned'
  | 'Cancelled';

export interface DarazOrderItem {
  id: string;
  itemId: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  salePricePkr: number;
  costPkrAtOrder: number;
  hasMissingCost?: boolean;
}

export interface DarazOrderRecord {
  id: string;
  kind?: 'daraz_order';
  orderNo: string;
  date: string; // DD.MM.YYYY
  customerName: string;
  customerPhone: string;
  city: string;
  items: DarazOrderItem[];
  grossSalePkr: number;
  deliveryChargesPkr: number;
  commissionFeesPkr: number;
  netReceivablePkr: number;
  totalCostPkr: number;
  profitPkr: number;
  status: DarazOrderStatus;
  stockDeducted: boolean;
  paymentReceivedPkr: number;
  paymentReceivedDate?: string; // DD.MM.YYYY
  notes?: string;
  createdAtMs: number;
  updatedAt: string;
  createdBy?: string;
}
