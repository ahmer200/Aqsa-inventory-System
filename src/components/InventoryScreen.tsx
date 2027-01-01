import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  LayoutGrid,
  List,
  Lock,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  downloadSampleInventoryExcel,
  exportInventoryExcel,
} from '../services/excelExportService';
import type {
  ABMSDatabase,
  CostAuditRecord,
  DamageEntryRecord,
  ExcelImportMode,
  FreightMode,
  GoodsReturnRecord,
  InventoryItem,
  StockAdjustmentRecord,
  UserAccount,
} from '../types/abms';
import { isAuthorizedExcelUser } from '../utils/appVersion';
import type { ApplyExcelImportResult, ExcelImportParseResult } from '../utils/excelImport';
import {
  COST_AUDIT_MULTIPLIER,
  calcCostPerGramPkr,
  calcLotTotalCostAuditPkr,
  computeReservedStockByItem,
  formatAuditPKR,
  formatCostPerGram,
  getSubCategoriesForCategory,
} from '../utils/calculations';
import { formatDateDDMMYYYY, formatPKTDateTime } from '../utils/dateUtils';
import { useUI } from '../utils/i18n';
import {
  ITEM_SORT_OPTIONS,
  groupItemsByCategory,
  sortItemList,
  type ColumnSortKey,
  type ItemSortMode,
  type SortDirection,
} from '../utils/itemSort';
import {
  computeOrderSuggestions,
  type OrderSuggestionRow,
  type StockOrderStatus,
} from '../utils/ledgerAssistant';
import {
  extractOldSku,
  getUnitBadgeClasses,
  matchesInventorySearch,
  normalizeUnitLabel,
  STANDARD_UNITS,
} from '../utils/naGemsInventoryCleanup';
import { ExcelImportModal } from './ExcelImportModal';
import { ItemDetailModal } from './ItemDetailModal';
import { SearchableAttributeDropdown } from './SearchableAttributeDropdown';
import { StockReturnsPanel } from './StockReturnsPanel';

function formatRmbShort(value: number): string {
  const num = Number(value) || 0;
  if (num <= 0) return '—';
  const fixed6 = num.toFixed(6).replace(/0+$/, '');
  const parts = fixed6.split('.');
  if (parts.length === 1) return `${parts[0]}`;
  return `${parts[0]}.${parts[1]}`;
}

export type InventoryScreenTab =
  | 'inventory'
  | 'cost_audit'
  | 'goods_return'
  | 'damage'
  | 'stock_adjustment';

interface InventoryScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  initialTab?: InventoryScreenTab;
  onUpdateRmbRate: (rate: number) => void;
  onUpdateItem: (item: InventoryItem) => void;
  onDeleteItem: (itemId: string) => void;
  onOpenSticker: (item: InventoryItem) => void;
  onAddMasterAttribute: (field: 'sizes' | 'colours' | 'shapes', value: string) => void;
  onAddCostAuditRecord?: (record: CostAuditRecord) => void;
  onOpenSaleReturn?: () => void;
  onCreateGoodsReturn?: (params: {
    vendorId: string;
    vendorName: string;
    date: string;
    batch: string;
    itemId: string;
    qty: number;
    reason: string;
  }) => { ok: boolean; error?: string; record?: GoodsReturnRecord };
  onCancelGoodsReturn?: (returnId: string) => { ok: boolean; error?: string };
  onCreateDamageEntry?: (params: {
    date: string;
    batch: string;
    itemId: string;
    qty: number;
    reason: string;
  }) => { ok: boolean; error?: string; record?: DamageEntryRecord };
  onCancelDamageEntry?: (damageId: string) => { ok: boolean; error?: string };
  onCreateStockAdjustment?: (params: {
    date: string;
    batch: string;
    itemId: string;
    direction: 'increase' | 'decrease';
    qty: number;
    reason: string;
  }) => { ok: boolean; error?: string; record?: StockAdjustmentRecord };
  onCancelStockAdjustment?: (adjId: string) => { ok: boolean; error?: string };
  onCommitExcelImport?: (params: {
    parsed: ExcelImportParseResult;
    mode: ExcelImportMode;
    mergeExisting: boolean;
  }) => Promise<ApplyExcelImportResult>;
  onUndoExcelImportBatch?: (batchId: string) => Promise<{ ok: boolean; error?: string }>;
}

export const InventoryScreen: React.FC<InventoryScreenProps> = ({
  db,
  currentUser,
  initialTab = 'inventory',
  onUpdateRmbRate,
  onUpdateItem,
  onDeleteItem,
  onOpenSticker,
  onAddMasterAttribute,
  onAddCostAuditRecord,
  onOpenSaleReturn,
  onCreateGoodsReturn,
  onCancelGoodsReturn,
  onCreateDamageEntry,
  onCancelDamageEntry,
  onCreateStockAdjustment,
  onCancelStockAdjustment,
  onCommitExcelImport,
  onUndoExcelImportBatch,
}) => {
  const { language } = useUI();
  const isUr = language === 'ur';
  const [activeTab, setActiveTab] = useState<InventoryScreenTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [subCategoryFilter, setSubCategoryFilter] = useState('All');
  const [unitFilter, setUnitFilter] = useState<'all' | 'Pcs' | 'Gram'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StockOrderStatus>('all');
  const [viewMode, setViewMode] = useState<'list' | 'card'>('list');
  const [sortMode, setSortMode] = useState<ItemSortMode>('category');
  const [columnSort, setColumnSort] = useState<{ key: ColumnSortKey; dir: SortDirection } | null>(null);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [detailItem, setDetailItem] = useState<InventoryItem | null>(null);
  const [rmbInput, setRmbInput] = useState(String(db.settings.rmbRate));
  const [excelError, setExcelError] = useState('');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  // Cost Audit (Grams only, × 1.01 constant) state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditItemId, setAuditItemId] = useState('');
  const [auditSku, setAuditSku] = useState('');
  const [auditItemName, setAuditItemName] = useState('');
  const [auditBatch, setAuditBatch] = useState('');
  const [auditSupplier, setAuditSupplier] = useState('');
  const [auditCent, setAuditCent] = useState('');
  const [auditPieces, setAuditPieces] = useState('');
  const [auditFreightTotal, setAuditFreightTotal] = useState('');
  const [auditRate, setAuditRate] = useState(String(db.settings.rmbRate));
  const [auditWeightGrams, setAuditWeightGrams] = useState('');
  const [auditNote, setAuditNote] = useState('');
  const [auditError, setAuditError] = useState('');
  const [auditSuccess, setAuditSuccess] = useState('');

  const auditCentNum = Math.max(0, Number(auditCent) || 0);
  const auditPiecesNum = Math.max(0, Number(auditPieces) || 0);
  const auditFreightNum = Math.max(0, Number(auditFreightTotal) || 0);
  const auditRateNum = Math.max(0, Number(auditRate) || 0);
  const auditWeightNum = Math.max(0, Number(auditWeightGrams) || 0);
  const auditReady = auditWeightNum > 0 && auditRateNum > 0;
  const auditCostPerGram = auditReady
    ? calcCostPerGramPkr({
        cent: auditCentNum,
        pieces: auditPiecesNum,
        freightTotal: auditFreightNum,
        currencyRate: auditRateNum,
        totalWeightGrams: auditWeightNum,
      })
    : 0;
  const auditLotTotal = auditReady
    ? calcLotTotalCostAuditPkr({
        cent: auditCentNum,
        pieces: auditPiecesNum,
        freightTotal: auditFreightNum,
        currencyRate: auditRateNum,
      })
    : 0;

  const filteredAuditHistory = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    const list = db.costAuditHistory || [];
    if (!q) return list;
    return list.filter((rec) =>
      [rec.sku, rec.itemName, rec.batch || '', rec.supplier || '', rec.note || '']
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [db.costAuditHistory, auditSearch]);

  const handleSelectAuditItem = (itemId: string) => {
    setAuditItemId(itemId);
    setAuditError('');
    setAuditSuccess('');
    const matched = db.inventory.find((it) => it.id === itemId);
    if (!matched) return;
    setAuditSku(matched.sku);
    setAuditItemName(matched.name);
    setAuditBatch(matched.batch || '');
    setAuditSupplier(matched.supplier || '');
    setAuditCent(String(matched.centRmb || 0));
    if (matched.pieces) setAuditPieces(String(matched.pieces));
    setAuditFreightTotal(String(matched.freight || 0));
    if (matched.totalWeightGrams) setAuditWeightGrams(String(matched.totalWeightGrams));
  };

  const handleSaveCostAudit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuditError('');
    setAuditSuccess('');
    const cleanName = auditItemName.trim();
    if (!cleanName) {
      setAuditError(
        isUr ? 'براہ کرم آئٹم منتخب کریں یا نام درج کریں۔' : 'Please select an item or enter an item name.',
      );
      return;
    }
    if (auditWeightNum <= 0) {
      setAuditError(
        isUr ? 'کل وزن (گرام میں) صفر سے زیادہ ہونا چاہیے۔' : 'Total Weight (in Grams) must be greater than 0.',
      );
      return;
    }
    if (auditRateNum <= 0) {
      setAuditError(
        isUr ? 'کرنسی ریٹ صفر سے زیادہ ہونا چاہیے۔' : 'Currency Rate must be greater than 0.',
      );
      return;
    }
    const costPerGramPkr = calcCostPerGramPkr({
      cent: auditCentNum,
      pieces: auditPiecesNum,
      freightTotal: auditFreightNum,
      currencyRate: auditRateNum,
      totalWeightGrams: auditWeightNum,
    });
    const totalLotCostPkr = calcLotTotalCostAuditPkr({
      cent: auditCentNum,
      pieces: auditPiecesNum,
      freightTotal: auditFreightNum,
      currencyRate: auditRateNum,
    });
    const nowMs = Date.now();
    const record: CostAuditRecord = {
      id: `caud_${nowMs}`,
      date: formatDateDDMMYYYY(),
      createdAt: formatPKTDateTime(),
      createdAtMs: nowMs,
      itemId: auditItemId || undefined,
      sku: auditSku.trim() || 'AUDIT',
      itemName: cleanName,
      batch: auditBatch.trim() || undefined,
      supplier: auditSupplier.trim() || undefined,
      cent: auditCentNum,
      pieces: auditPiecesNum,
      freightTotal: auditFreightNum,
      currencyRate: auditRateNum,
      totalWeightGrams: auditWeightNum,
      multiplier: COST_AUDIT_MULTIPLIER,
      costPerGramPkr,
      totalLotCostPkr,
      recordedBy: currentUser.name,
      recordedByEmail: currentUser.email,
      note: auditNote.trim() || undefined,
    };
    if (onAddCostAuditRecord) {
      onAddCostAuditRecord(record);
    }
    setAuditSuccess(
      isUr
        ? `آڈٹ محفوظ ہو گیا: ${formatCostPerGram(costPerGramPkr)} (پرانا ریکارڈ محفوظ ہے، فروخت قیمت تبدیل نہیں ہوئی)`
        : `Cost Audit saved: ${formatCostPerGram(costPerGramPkr)} (previous history kept, selling price unchanged).`,
    );
    setAuditNote('');
  };

  const canEdit = currentUser.role === 'Owner' || currentUser.permissions.canEdit;
  const canDelete = currentUser.role === 'Owner' || currentUser.permissions.canDelete;
  const canDownloadExcel = isAuthorizedExcelUser(currentUser.email);
  const reservedByItem = useMemo(() => computeReservedStockByItem(db.sales), [db.sales]);

  const subCategoryFilterOptions = useMemo(() => {
    const names = new Set<string>();
    const scopedMaster =
      categoryFilter === 'All'
        ? db.masterData.subCategories || []
        : getSubCategoriesForCategory(db.masterData.subCategories, categoryFilter);
    scopedMaster.forEach((sc) => {
      if (sc.name.trim()) names.add(sc.name.trim());
    });
    db.inventory.forEach((it) => {
      if (
        it.subCategory?.trim() &&
        (categoryFilter === 'All' ||
          it.category.trim().toLowerCase() === categoryFilter.trim().toLowerCase())
      ) {
        names.add(it.subCategory.trim());
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [db.masterData.subCategories, db.inventory, categoryFilter]);

  const orderSuggestionByItemId = useMemo(() => {
    const map = new Map<string, OrderSuggestionRow>();
    computeOrderSuggestions(db).forEach((row) => map.set(row.itemId, row));
    return map;
  }, [db]);

  const sortedInventoryForSelect = useMemo(
    () => sortItemList(db.inventory, (it) => it, 'category'),
    [db.inventory],
  );

  const unitCounts = useMemo(() => {
    let pcs = 0;
    let gram = 0;
    for (const it of db.inventory) {
      if (normalizeUnitLabel(it.unit) === 'Pcs') pcs += 1;
      else gram += 1;
    }
    return { all: db.inventory.length, pcs, gram };
  }, [db.inventory]);

  const filtered = useMemo(() => {
    const matched = db.inventory.filter((it) => {
      if (
        categoryFilter !== 'All' &&
        it.category.trim().toLowerCase() !== categoryFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (subCategoryFilter === '__NONE__') {
        if ((it.subCategory || '').trim()) return false;
      } else if (
        subCategoryFilter !== 'All' &&
        (it.subCategory || '').trim().toLowerCase() !== subCategoryFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (unitFilter !== 'all' && normalizeUnitLabel(it.unit) !== unitFilter) {
        return false;
      }
      if (statusFilter !== 'all') {
        const st = orderSuggestionByItemId.get(it.id)?.status || 'no_sale';
        if (st !== statusFilter) return false;
      }
      return matchesInventorySearch(it, search);
    });
    return sortItemList(
      matched,
      (it) => ({
        sku: it.sku,
        name: it.name,
        category: it.category,
        subCategory: it.subCategory,
        shape: it.shape,
        size: it.size,
        colour: it.colour,
        stockQty: it.inHand,
        last30DaysSaleQty: orderSuggestionByItemId.get(it.id)?.last30DaysSaleQty ?? 0,
      }),
      sortMode,
      columnSort,
    );
  }, [
    db.inventory,
    search,
    categoryFilter,
    subCategoryFilter,
    unitFilter,
    statusFilter,
    sortMode,
    columnSort,
    orderSuggestionByItemId,
  ]);

  const showCategoryGroups = sortMode === 'category' && !columnSort;
  const groupedInventory = useMemo(
    () => groupItemsByCategory(filtered, (it) => it.category),
    [filtered],
  );

  const toggleColumnSort = (key: ColumnSortKey) => {
    setColumnSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: key === 'stock' || key === 'sale' ? 'desc' : 'asc' };
    });
  };

  const toggleCategoryCollapse = (catKey: string) => {
    setCollapsedCats((prev) => ({ ...prev, [catKey]: !prev[catKey] }));
  };

  const renderSortArrow = (key: ColumnSortKey) => {
    if (!columnSort || columnSort.key !== key) return null;
    return columnSort.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ms-0.5 text-[#D4AF37]" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ms-0.5 text-[#D4AF37]" />
    );
  };

  const getStatusBadge = (status: StockOrderStatus) => {
    if (status === 'urgent') {
      return { label: 'Urgent', cls: 'border-red-500/50 bg-red-950/60 text-red-300' };
    }
    if (status === 'soon') {
      return { label: 'Order Soon', cls: 'border-amber-500/50 bg-amber-950/60 text-amber-300' };
    }
    if (status === 'high') {
      return { label: 'Stock High', cls: 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300' };
    }
    if (status === 'normal') {
      return { label: 'Normal', cls: 'border-sky-500/50 bg-sky-950/60 text-sky-300' };
    }
    return { label: 'No Sale', cls: 'border-slate-500/40 bg-slate-800/70 text-slate-300' };
  };

  const editFormSubCategories = useMemo(() => {
    if (!editingItem) return [];
    return getSubCategoriesForCategory(db.masterData.subCategories, editingItem.category);
  }, [db.masterData.subCategories, editingItem]);

  const handleRmbSave = () => {
    const n = Number(rmbInput);
    if (Number.isFinite(n) && n > 0) {
      onUpdateRmbRate(n);
    }
  };

  const handleSampleExcel = async () => {
    setExcelError('');
    const res = await downloadSampleInventoryExcel(currentUser.email, language);
    if (!res.ok && res.error) setExcelError(res.error);
  };

  const handleExportExcel = async () => {
    setExcelError('');
    const res = await exportInventoryExcel(db, currentUser.email, language);
    if (!res.ok && res.error) setExcelError(res.error);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim()) return;
    const cleanPieces =
      editingItem.pieces !== undefined && editingItem.pieces !== null
        ? Math.max(0, Number(editingItem.pieces) || 0)
        : undefined;
    const cleanWeight =
      editingItem.totalWeightGrams !== undefined && editingItem.totalWeightGrams !== null
        ? Math.max(0, Number(editingItem.totalWeightGrams) || 0)
        : undefined;
    onUpdateItem({
      ...editingItem,
      name: editingItem.name.trim(),
      subCategory: (editingItem.subCategory || '').trim(),
      colour: (editingItem.colour || '').trim(),
      size: (editingItem.size || '').trim(),
      shape: (editingItem.shape || '').trim(),
      batch: editingItem.batch.trim(),
      remarks: editingItem.remarks.trim(),
      ...(cleanPieces !== undefined ? { pieces: cleanPieces } : {}),
      ...(cleanWeight !== undefined ? { totalWeightGrams: cleanWeight } : {}),
      updatedAt: formatDateDDMMYYYY(),
    });
    setEditingItem(null);
  };

  return (
    <div className="space-y-5">
      {/* Inventory / Returns / Damage / Adjustment / Cost Audit Tabs */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#243B61] bg-[#13233F] p-2.5">
        <button
          type="button"
          onClick={() => setActiveTab('inventory')}
          className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold min-h-[40px] transition-colors ${
            activeTab === 'inventory'
              ? 'bg-[#D4AF37] text-[#0A1628]'
              : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
          }`}
        >
          {isUr ? `انوینٹری (${db.inventory.length})` : `Inventory (${db.inventory.length})`}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('goods_return')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold min-h-[40px] transition-colors ${
            activeTab === 'goods_return'
              ? 'bg-[#D4AF37] text-[#0A1628]'
              : 'border border-[#243B61] bg-[#0A1628] text-amber-200 hover:border-[#D4AF37]'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {isUr
            ? `مال واپسی (${(db.goodsReturns || []).length})`
            : `Goods Return (GR) (${(db.goodsReturns || []).length})`}
        </button>
        {onOpenSaleReturn && (
          <button
            type="button"
            onClick={onOpenSaleReturn}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3.5 py-2 text-xs sm:text-sm font-bold text-sky-300 hover:border-[#D4AF37] min-h-[40px] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {isUr ? 'کسٹمر سیل ریٹرن' : 'Customer Sale Return'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('damage')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold min-h-[40px] transition-colors ${
            activeTab === 'damage'
              ? 'bg-[#D4AF37] text-[#0A1628]'
              : 'border border-[#243B61] bg-[#0A1628] text-rose-300 hover:border-[#D4AF37]'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          {isUr
            ? `ٹوٹ پھوٹ (${(db.damageEntries || []).length})`
            : `Damage (${(db.damageEntries || []).length})`}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('stock_adjustment')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold min-h-[40px] transition-colors ${
            activeTab === 'stock_adjustment'
              ? 'bg-[#D4AF37] text-[#0A1628]'
              : 'border border-[#243B61] bg-[#0A1628] text-emerald-300 hover:border-[#D4AF37]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          {isUr
            ? `اسٹاک ایڈجسٹمنٹ (${(db.stockAdjustments || []).length})`
            : `Stock Adjustment (${(db.stockAdjustments || []).length})`}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('cost_audit')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold min-h-[40px] transition-colors ${
            activeTab === 'cost_audit'
              ? 'bg-[#D4AF37] text-[#0A1628]'
              : 'border border-[#D4AF37]/40 bg-[#0A1628] text-[#D4AF37] hover:border-[#D4AF37]'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          {isUr
            ? `لاگت آڈٹ (${(db.costAuditHistory || []).length})`
            : `Cost Audit (${(db.costAuditHistory || []).length})`}
        </button>
      </div>

      {activeTab === 'goods_return' ||
      activeTab === 'damage' ||
      activeTab === 'stock_adjustment' ? (
        <StockReturnsPanel
          mode={activeTab}
          db={db}
          currentUser={currentUser}
          onCreateGoodsReturn={
            onCreateGoodsReturn || (() => ({ ok: false, error: 'Handler not connected.' }))
          }
          onCancelGoodsReturn={
            onCancelGoodsReturn || (() => ({ ok: false, error: 'Handler not connected.' }))
          }
          onCreateDamageEntry={
            onCreateDamageEntry || (() => ({ ok: false, error: 'Handler not connected.' }))
          }
          onCancelDamageEntry={
            onCancelDamageEntry || (() => ({ ok: false, error: 'Handler not connected.' }))
          }
          onCreateStockAdjustment={
            onCreateStockAdjustment || (() => ({ ok: false, error: 'Handler not connected.' }))
          }
          onCancelStockAdjustment={
            onCancelStockAdjustment || (() => ({ ok: false, error: 'Handler not connected.' }))
          }
        />
      ) : activeTab === 'cost_audit' ? (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveCostAudit}
            className="rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#D4AF37]">
                  {isUr ? 'انوینٹری لاگت آڈٹ (صرف گرام میں)' : 'Cost Audit (Grams Only — Audit Only)'}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {isUr
                    ? 'خریداری کے وقت کی اصل لاگت کا ریکارڈ۔ پرانی اور نئی دونوں ہسٹری محفوظ رہتی ہے۔ انوائس یا فروخت قیمت پر اثر نہیں۔'
                    : 'Tracks actual purchase Cost / Gram at purchase time. Keeps full history (old + new). Never shown on Invoices or Sales.'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-3 py-1.5 text-xs font-bold text-[#D4AF37]">
                <Lock className="w-3.5 h-3.5" />
                × {COST_AUDIT_MULTIPLIER.toFixed(2)} (1% Constant)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'موجودہ آئٹم منتخب کریں (اختیاری)' : 'Select Existing Item (Optional)'}
                </label>
                <select
                  value={auditItemId}
                  onChange={(e) => handleSelectAuditItem(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  <option value="">
                    {isUr ? '-- نیا یا دستی آئٹم / لاٹ --' : '-- Manual Item / Lot Entry --'}
                  </option>
                  {sortedInventoryForSelect.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.sku} | {it.category || '—'} | {it.shape || '—'} | {it.size || '—'} | {it.colour || '—'} | {it.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">SKU</label>
                <input
                  type="text"
                  value={auditSku}
                  onChange={(e) => setAuditSku(e.target.value)}
                  placeholder="e.g. ABMS-001"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'آئٹم کا نام *' : 'Item Name *'}
                </label>
                <input
                  type="text"
                  value={auditItemName}
                  onChange={(e) => setAuditItemName(e.target.value)}
                  placeholder="e.g. 2.00 mm CZ White"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'لاٹ / بیچ نمبر' : 'Lot / Batch Number'}
                </label>
                <input
                  type="text"
                  value={auditBatch}
                  onChange={(e) => setAuditBatch(e.target.value)}
                  placeholder="e.g. Lot-2026-A"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'سپلائر' : 'Supplier'}
                </label>
                <input
                  type="text"
                  value={auditSupplier}
                  onChange={(e) => setAuditSupplier(e.target.value)}
                  placeholder="Supplier name"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'سینٹ (فی پیس) *' : 'Cent (per piece) *'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={auditCent}
                  onChange={(e) => setAuditCent(e.target.value)}
                  placeholder="0.025"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'پیس (پورے لاٹ کے) *' : 'Pieces (total in lot) *'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={auditPieces}
                  onChange={(e) => setAuditPieces(e.target.value)}
                  placeholder="100000"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'کل کرایہ (پورے لاٹ کا) *' : 'Total Freight (Whole Lot) *'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={auditFreightTotal}
                  onChange={(e) => setAuditFreightTotal(e.target.value)}
                  placeholder="50"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'کرنسی ریٹ *' : 'Currency Rate *'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={auditRate}
                  onChange={(e) => setAuditRate(e.target.value)}
                  placeholder="45"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'کل وزن (گرام میں) *' : 'Total Weight (Grams) *'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  value={auditWeightGrams}
                  onChange={(e) => setAuditWeightGrams(e.target.value)}
                  placeholder="500"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? '1% ضرب (ثابت / بند)' : '1% Multiplier (Constant)'}
                </label>
                <input
                  type="text"
                  value={`× ${COST_AUDIT_MULTIPLIER.toFixed(2)}`}
                  readOnly
                  disabled
                  className="w-full rounded-lg border border-[#D4AF37]/40 bg-[#0A1628]/70 px-3 py-2 text-sm font-mono-num font-bold text-[#D4AF37] min-h-[42px] cursor-not-allowed"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'نوٹ (اختیاری)' : 'Note (Optional)'}
                </label>
                <input
                  type="text"
                  value={auditNote}
                  onChange={(e) => setAuditNote(e.target.value)}
                  placeholder={isUr ? 'خریداری یا لاٹ کی تفصیل...' : 'Lot purchase note...'}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[42px]"
                >
                  <Plus className="w-4 h-4" />
                  {isUr ? 'آڈٹ محفوظ کریں' : 'Save Cost Audit'}
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono-num">
                <span>
                  {isUr ? 'آڈٹ لاگت / گرام (خودکار):' : 'Audit Cost / Gram (Auto Calculated):'}{' '}
                  <strong className="text-base text-[#D4AF37]">
                    {auditReady ? formatCostPerGram(auditCostPerGram) : '—'}
                  </strong>
                </span>
                <span>
                  {isUr ? 'کل لاٹ لاگت:' : 'Total Lot Cost:'}{' '}
                  <strong className="text-white">{auditReady ? formatAuditPKR(auditLotTotal) : '—'}</strong>
                </span>
              </div>
              <span className="text-[11px] text-slate-400 font-mono-num">
                ((Cent × Pieces + Freight) × Rate / Weight g) × 1.01
              </span>
            </div>

            {auditError && (
              <p role="alert" className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2">
                {auditError}
              </p>
            )}
            {auditSuccess && (
              <p className="text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-500/40 rounded-lg px-3 py-2">
                {auditSuccess}
              </p>
            )}
          </form>

          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h3 className="text-base font-bold text-white">
                {isUr
                  ? `لاگت آڈٹ ہسٹری (${filteredAuditHistory.length})`
                  : `Cost Audit History (${filteredAuditHistory.length})`}
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder={isUr ? 'SKU، آئٹم، لاٹ تلاش کریں...' : 'Search SKU, Item, Lot...'}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-xs text-white min-h-[38px]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse min-w-[980px]">
                <thead>
                  <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                    <th className="py-2.5 px-3">{isUr ? 'تاریخ' : 'Date'}</th>
                    <th className="py-2.5 px-3">SKU</th>
                    <th className="py-2.5 px-3">{isUr ? 'آئٹم' : 'Item'}</th>
                    <th className="py-2.5 px-3">{isUr ? 'لاٹ / بیچ' : 'Lot / Batch'}</th>
                    <th className="py-2.5 px-3 text-right">{isUr ? 'سینٹ' : 'Cent'}</th>
                    <th className="py-2.5 px-3 text-right">{isUr ? 'پیس' : 'Pieces'}</th>
                    <th className="py-2.5 px-3 text-right">{isUr ? 'کل کرایہ' : 'Total Freight'}</th>
                    <th className="py-2.5 px-3 text-right">{isUr ? 'ریٹ' : 'Rate'}</th>
                    <th className="py-2.5 px-3 text-right">{isUr ? 'وزن (گرام)' : 'Weight (g)'}</th>
                    <th className="py-2.5 px-3 text-center">× 1.01</th>
                    <th className="py-2.5 px-3 text-right">{isUr ? 'لاگت / گرام' : 'Cost / Gram'}</th>
                    <th className="py-2.5 px-3 text-right">{isUr ? 'کل لاٹ لاگت' : 'Total Lot Cost'}</th>
                    <th className="py-2.5 px-3">{isUr ? 'ریکارڈ کنندہ' : 'Recorded By'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAuditHistory.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="py-6 text-center text-slate-400">
                        {isUr ? 'کوئی ڈیٹا نہیں' : 'No Data'}
                      </td>
                    </tr>
                  ) : (
                    filteredAuditHistory.map((rec) => (
                      <tr key={rec.id} className="border-b border-[#243B61]/70">
                        <td className="py-2.5 px-3 font-mono-num">{rec.date}</td>
                        <td className="py-2.5 px-3 font-mono-num font-bold text-[#D4AF37]">{rec.sku}</td>
                        <td className="py-2.5 px-3 text-white font-medium">{rec.itemName}</td>
                        <td className="py-2.5 px-3 font-mono-num">{rec.batch || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{rec.cent}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{rec.pieces.toLocaleString('en-PK')}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{rec.freightTotal}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{rec.currencyRate}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{rec.totalWeightGrams}</td>
                        <td className="py-2.5 px-3 text-center font-mono-num text-[#D4AF37]">× 1.01</td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#D4AF37]">
                          {formatCostPerGram(rec.costPerGramPkr)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-white">
                          {formatAuditPKR(rec.totalLotCostPkr)}
                        </td>
                        <td className="py-2.5 px-3">{rec.recordedBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Inventory ({db.inventory.length} SKUs)</h2>
            <p className="text-xs text-slate-400">
              {isUr
                ? `Showing ${filtered.length} items • Pcs: ${unitCounts.pcs} • Gram: ${unitCounts.gram} • کم اسٹاک حد: ≤ ${db.settings.lowStockLimit}`
                : `Showing ${filtered.length} items • Pcs: ${unitCounts.pcs} • Gram: ${unitCounts.gram} • Low stock at ≤ ${db.settings.lowStockLimit}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onCommitExcelImport && (
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-950/50 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/50 min-h-[38px]"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Excel
              </button>
            )}
            {canDownloadExcel && (
              <>
                <button
                  type="button"
                  onClick={handleSampleExcel}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[38px]"
                >
                  <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Sample Excel
                </button>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[38px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Excel
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1 border-t border-[#243B61]/60">
          <label htmlFor="inv-rmb-rate" className="text-xs text-slate-300 whitespace-nowrap">
            RMB to PKR Rate:
          </label>
          <input
            id="inv-rmb-rate"
            type="number"
            step="0.1"
            min="1"
            value={rmbInput}
            onChange={(e) => setRmbInput(e.target.value)}
            className="w-24 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-1.5 text-sm font-mono-num text-white min-h-[38px]"
          />
          <button
            type="button"
            onClick={handleRmbSave}
            className="rounded-lg border border-[#D4AF37] px-3 py-1.5 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/15 min-h-[38px]"
          >
            Apply
          </button>
        </div>

        {excelError && (
          <p role="alert" className="rounded-lg border border-red-500/40 bg-red-950/60 px-3 py-2 text-xs text-red-200">
            {excelError}
          </p>
        )}
      </div>

      {/* Sticky Search + Filter Bar directly beneath AppShell h-14 header */}
      <div className="sticky top-14 z-20 rounded-xl border border-[#243B61] bg-[#13233F] p-3 shadow-lg space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search inventory"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Name, NA-003, ABMS-003, Batch..."
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-xs sm:text-sm text-white min-h-[40px]"
              />
            </div>

            <select
              aria-label="Filter stock by Category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setSubCategoryFilter('All');
              }}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-xs text-white min-h-[40px]"
            >
              <option value="All">All Categories</option>
              {db.masterData.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter stock by Sub-Category"
              value={subCategoryFilter}
              onChange={(e) => setSubCategoryFilter(e.target.value)}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-xs text-white min-h-[40px]"
            >
              <option value="All">All Sub-Categories</option>
              <option value="__NONE__">No Sub-Category</option>
              {subCategoryFilterOptions.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </div>

          {/* Unit Filter: Sab / Sirf Pcs / Sirf Gram */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Sab (${unitCounts.all})`, activeCls: 'bg-[#D4AF37] text-[#0A1628]' },
                { id: 'Pcs', label: `Sirf Pcs (${unitCounts.pcs})`, activeCls: 'bg-sky-500 text-[#0A1628]' },
                { id: 'Gram', label: `Sirf Gram (${unitCounts.gram})`, activeCls: 'bg-amber-400 text-[#0A1628]' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setUnitFilter(btn.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold min-h-[34px] transition-colors cursor-pointer ${
                  unitFilter === btn.id
                    ? btn.activeCls
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: isUr ? 'سب' : 'All' },
                { id: 'urgent', label: isUr ? 'فوری' : 'Urgent' },
                { id: 'soon', label: isUr ? 'جلد آرڈر' : 'Order Soon' },
                { id: 'high', label: isUr ? 'اسٹاک زیادہ' : 'Stock High' },
                { id: 'no_sale', label: isUr ? 'فروخت نہیں' : 'No Sale' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
                className={`rounded-lg px-2 py-1 text-[10px] font-semibold min-h-[30px] transition-colors cursor-pointer ${
                  statusFilter === btn.id
                    ? 'bg-[#D4AF37] text-[#0A1628]'
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Sort inventory"
              value={sortMode}
              onChange={(e) => {
                setSortMode(e.target.value as ItemSortMode);
                setColumnSort(null);
              }}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-1 text-xs text-white min-h-[32px]"
            >
              {ITEM_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isUr ? opt.labelUr : opt.labelEn}
                </option>
              ))}
            </select>

            <div className="hidden md:inline-flex rounded-lg border border-[#243B61] bg-[#0A1628] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold min-h-[28px] cursor-pointer ${
                  viewMode === 'list' ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('card')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold min-h-[28px] cursor-pointer ${
                  viewMode === 'card' ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Cards
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Card List (always shown on mobile, or on desktop when Card View selected) */}
      <div className={`${viewMode === 'card' ? 'grid' : 'grid md:hidden'} grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5`}>
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-xl border border-[#243B61] bg-[#13233F] p-6 text-center text-xs text-slate-400">
            No inventory records match your search or filters.
          </div>
        ) : (
          filtered.map((item) => {
            const unitLabel = normalizeUnitLabel(item.unit);
            const oldSku = extractOldSku(item.remarks, item.oldSku);
            const isLow = item.inHand <= db.settings.lowStockLimit;
            const metaLine = [item.category, item.colour, item.shape, item.size]
              .filter(Boolean)
              .join(' • ');
            return (
              <div
                key={item.id}
                onClick={() => setDetailItem(item)}
                className="rounded-xl border border-[#243B61] bg-[#13233F] p-3 space-y-1.5 hover:border-[#D4AF37]/70 cursor-pointer"
              >
                {/* Line 1: Full Item Name + Code NA-XXX */}
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-bold text-white leading-snug break-words flex-1 min-w-0">
                    {item.name}
                  </h4>
                  <div className="shrink-0 text-right">
                    <span className="inline-block rounded bg-[#0A1628] border border-[#D4AF37]/50 px-1.5 py-0.5 text-[10px] font-mono-num font-bold text-[#D4AF37]">
                      {item.sku}
                    </span>
                    {oldSku && (
                      <p className="text-[9px] font-mono-num text-slate-400 mt-0.5">
                        {oldSku}
                      </p>
                    )}
                  </div>
                </div>

                {/* Line 2: Quantity + colored Unit badge, Pieces, Weight (g), Rate, Batch # */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs pt-0.5">
                  <span className={`font-mono-num font-bold inline-flex items-center gap-1 ${isLow ? 'text-red-400' : 'text-emerald-300'}`}>
                    {item.inHand}
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${getUnitBadgeClasses(unitLabel)}`}>
                      {unitLabel}
                    </span>
                  </span>
                  <span className="font-mono-num text-[11px] text-sky-300">
                    {item.pieces !== undefined && item.pieces !== null
                      ? `${item.pieces.toLocaleString('en-US')} Pcs`
                      : unitLabel === 'Pcs'
                      ? `${item.inHand.toLocaleString('en-US')} Pcs`
                      : 'Pcs: —'}
                  </span>
                  <span className="font-mono-num text-[11px] text-amber-300">
                    {item.totalWeightGrams !== undefined && item.totalWeightGrams !== null
                      ? `${item.totalWeightGrams.toLocaleString('en-US')} g`
                      : unitLabel === 'Gram'
                      ? `${item.inHand.toLocaleString('en-US')} g`
                      : 'Wt: —'}
                  </span>
                  <span className="font-mono-num text-sky-300 text-[11px]">
                    {item.centRmb > 0 ? `${formatRmbShort(item.centRmb)} RMB/${unitLabel}` : '—'}
                  </span>
                  <span className="text-[11px] text-[#D4AF37]/90 font-medium">
                    Batch: {item.batch || '—'}
                  </span>
                </div>

                {/* Line 3: Category, Colour, Shape, Size + Actions */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#243B61]/60">
                  <p className="text-[11px] text-slate-300 break-words flex-1 min-w-0">
                    {metaLine || '—'}
                  </p>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      aria-label={`QR Sticker for ${item.sku}`}
                      onClick={() => onOpenSticker(item)}
                      className="p-1.5 rounded border border-[#243B61] text-[#D4AF37] hover:border-[#D4AF37] cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        aria-label={`Edit ${item.sku}`}
                        onClick={() => setEditingItem({ ...item })}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D4AF37]/60 text-[10px] font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        aria-label={`Delete ${item.sku}`}
                        onClick={() => {
                          if (window.confirm(`Delete inventory item ${item.sku} (${item.name})?`)) {
                            onDeleteItem(item.id);
                          }
                        }}
                        className="p-1.5 rounded border border-red-500/40 text-red-300 hover:bg-red-950/60 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table with solid sticky thead tracking horizontal scroll cleanly */}
      {viewMode === 'list' && (
        <div className="hidden md:block rounded-xl border border-[#243B61] bg-[#13233F] overflow-hidden">
          <div className="max-h-[calc(100vh-240px)] overflow-auto">
            <table className="w-full text-[11px] text-left border-collapse min-w-[1220px]">
              <thead className="sticky top-0 z-10 bg-[#0A1628] shadow-md">
                <tr className="border-b-2 border-[#D4AF37]/40 bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2.5 px-2 bg-[#0A1628] whitespace-nowrap cursor-pointer select-none" onClick={() => toggleColumnSort('sku')}>
                    Code{renderSortArrow('sku')}
                  </th>
                  <th className="py-2.5 px-2 bg-[#0A1628] whitespace-nowrap cursor-pointer select-none" onClick={() => toggleColumnSort('name')}>
                    Item Name{renderSortArrow('name')}
                  </th>
                  <th className="py-2.5 px-2 bg-[#0A1628] whitespace-nowrap cursor-pointer select-none" onClick={() => toggleColumnSort('category')}>
                    Category{renderSortArrow('category')}
                  </th>
                  <th className="py-2.5 px-2 bg-[#0A1628] whitespace-nowrap cursor-pointer select-none" onClick={() => toggleColumnSort('subCategory')}>
                    Sub-Category{renderSortArrow('subCategory')}
                  </th>
                  <th className="py-2.5 px-2 bg-[#0A1628] whitespace-nowrap cursor-pointer select-none" onClick={() => toggleColumnSort('shape')}>
                    Shape{renderSortArrow('shape')}
                  </th>
                  <th className="py-2.5 px-2 bg-[#0A1628] whitespace-nowrap cursor-pointer select-none" onClick={() => toggleColumnSort('size')}>
                    Size{renderSortArrow('size')}
                  </th>
                  <th className="py-2.5 px-2 bg-[#0A1628] whitespace-nowrap cursor-pointer select-none" onClick={() => toggleColumnSort('colour')}>
                    Colour{renderSortArrow('colour')}
                  </th>
                  <th className="py-2.5 px-2 bg-[#0A1628] text-right whitespace-nowrap cursor-pointer select-none" onClick={() => toggleColumnSort('stock')}>
                    Qty{renderSortArrow('stock')}
                  </th>
                  <th className="py-2.5 px-2 bg-[#0A1628] text-right whitespace-nowrap">Pieces</th>
                  <th className="py-2.5 px-2 bg-[#0A1628] text-right whitespace-nowrap">Weight (g)</th>
                  <th className="py-2.5 px-2 bg-[#0A1628] text-center whitespace-nowrap">Unit</th>
                  <th className="py-2.5 px-2 bg-[#0A1628] text-right whitespace-nowrap">Rate (RMB)</th>
                  <th className="py-2.5 px-2 bg-[#0A1628] whitespace-nowrap">Batch #</th>
                  <th className="py-2.5 px-2 bg-[#0A1628] whitespace-nowrap text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="py-6 text-center text-slate-400">
                      No inventory records match your search or filters.
                    </td>
                  </tr>
                ) : showCategoryGroups ? (
                  groupedInventory.map((grp) => {
                    const isCollapsed = Boolean(collapsedCats[grp.key]);
                    return (
                      <React.Fragment key={grp.key}>
                        <tr
                          onClick={() => toggleCategoryCollapse(grp.key)}
                          className="bg-[#0E1B31] border-y border-[#D4AF37]/30 cursor-pointer hover:bg-[#0A1628]"
                        >
                          <td colSpan={14} className="py-1.5 px-2.5 text-xs font-bold text-[#D4AF37]">
                            <span className="inline-flex items-center gap-1.5">
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                              --- {grp.label} ---
                              <span className="text-[10px] font-normal text-slate-400">
                                ({grp.items.length})
                              </span>
                            </span>
                          </td>
                        </tr>
                        {!isCollapsed &&
                          grp.items.map((item) => {
                            const unitLabel = normalizeUnitLabel(item.unit);
                            const oldSku = extractOldSku(item.remarks, item.oldSku);
                            const isLow = item.inHand <= db.settings.lowStockLimit;
                            return (
                              <tr
                                key={item.id}
                                onClick={() => setDetailItem(item)}
                                className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60 cursor-pointer"
                              >
                                <td className="py-1.5 px-2 font-mono-num whitespace-nowrap">
                                  <span className="font-bold text-[#D4AF37]">{item.sku}</span>
                                  {oldSku && (
                                    <span className="block text-[9px] text-slate-400">{oldSku}</span>
                                  )}
                                </td>
                                <td className="py-1.5 px-2 text-white font-medium min-w-[200px] max-w-[300px] break-words">
                                  {item.name}
                                </td>
                                <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">
                                  {item.category || '—'}
                                </td>
                                <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">
                                  {item.subCategory || '—'}
                                </td>
                                <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">
                                  {item.shape || '—'}
                                </td>
                                <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">
                                  {item.size || '—'}
                                </td>
                                <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">
                                  {item.colour || '—'}
                                </td>
                                <td
                                  className={`py-1.5 px-2 text-right font-mono-num font-bold whitespace-nowrap ${
                                    isLow ? 'text-red-400' : 'text-emerald-300'
                                  }`}
                                >
                                  {item.inHand}
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono-num text-sky-300 whitespace-nowrap">
                                  {item.pieces !== undefined && item.pieces !== null
                                    ? item.pieces.toLocaleString('en-US')
                                    : unitLabel === 'Pcs'
                                    ? item.inHand.toLocaleString('en-US')
                                    : '—'}
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono-num text-amber-300 whitespace-nowrap">
                                  {item.totalWeightGrams !== undefined && item.totalWeightGrams !== null
                                    ? `${item.totalWeightGrams.toLocaleString('en-US')} g`
                                    : unitLabel === 'Gram'
                                    ? `${item.inHand.toLocaleString('en-US')} g`
                                    : '—'}
                                </td>
                                <td className="py-1.5 px-2 text-center whitespace-nowrap">
                                  <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getUnitBadgeClasses(unitLabel)}`}>
                                    {unitLabel}
                                  </span>
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono-num text-sky-300 whitespace-nowrap">
                                  {item.centRmb > 0 ? `${formatRmbShort(item.centRmb)}` : '—'}
                                </td>
                                <td className="py-1.5 px-2 text-[#D4AF37]/90 whitespace-nowrap">
                                  {item.batch || '—'}
                                </td>
                                <td
                                  className="py-1 px-2 whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      aria-label={`QR Sticker for ${item.sku}`}
                                      onClick={() => onOpenSticker(item)}
                                      className="p-1 rounded border border-[#243B61] text-[#D4AF37] hover:border-[#D4AF37] cursor-pointer"
                                    >
                                      <QrCode className="w-3.5 h-3.5" />
                                    </button>
                                    {canEdit && (
                                      <button
                                        type="button"
                                        aria-label={`Edit ${item.sku}`}
                                        onClick={() => setEditingItem({ ...item })}
                                        className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded border border-[#D4AF37]/60 text-[10px] font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 cursor-pointer"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                        Edit
                                      </button>
                                    )}
                                    {canDelete && (
                                      <button
                                        type="button"
                                        aria-label={`Delete ${item.sku}`}
                                        onClick={() => {
                                          if (window.confirm(`Delete inventory item ${item.sku} (${item.name})?`)) {
                                            onDeleteItem(item.id);
                                          }
                                        }}
                                        className="p-1 rounded border border-red-500/40 text-red-300 hover:bg-red-950/60 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })
                ) : (
                  filtered.map((item) => {
                    const unitLabel = normalizeUnitLabel(item.unit);
                    const oldSku = extractOldSku(item.remarks, item.oldSku);
                    const isLow = item.inHand <= db.settings.lowStockLimit;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setDetailItem(item)}
                        className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60 cursor-pointer"
                      >
                        <td className="py-1.5 px-2 font-mono-num whitespace-nowrap">
                          <span className="font-bold text-[#D4AF37]">{item.sku}</span>
                          {oldSku && (
                            <span className="block text-[9px] text-slate-400">{oldSku}</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-white font-medium min-w-[200px] max-w-[300px] break-words">
                          {item.name}
                        </td>
                        <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">
                          {item.category || '—'}
                        </td>
                        <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">
                          {item.subCategory || '—'}
                        </td>
                        <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">
                          {item.shape || '—'}
                        </td>
                        <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">
                          {item.size || '—'}
                        </td>
                        <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">
                          {item.colour || '—'}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono-num font-bold whitespace-nowrap ${
                            isLow ? 'text-red-400' : 'text-emerald-300'
                          }`}
                        >
                          {item.inHand}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-num text-sky-300 whitespace-nowrap">
                          {item.pieces !== undefined && item.pieces !== null
                            ? item.pieces.toLocaleString('en-US')
                            : unitLabel === 'Pcs'
                            ? item.inHand.toLocaleString('en-US')
                            : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-num text-amber-300 whitespace-nowrap">
                          {item.totalWeightGrams !== undefined && item.totalWeightGrams !== null
                            ? `${item.totalWeightGrams.toLocaleString('en-US')} g`
                            : unitLabel === 'Gram'
                            ? `${item.inHand.toLocaleString('en-US')} g`
                            : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-center whitespace-nowrap">
                          <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getUnitBadgeClasses(unitLabel)}`}>
                            {unitLabel}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-num text-sky-300 whitespace-nowrap">
                          {item.centRmb > 0 ? formatRmbShort(item.centRmb) : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-[#D4AF37]/90 whitespace-nowrap">
                          {item.batch || '—'}
                        </td>
                        <td
                          className="py-1 px-2 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              aria-label={`QR Sticker for ${item.sku}`}
                              onClick={() => onOpenSticker(item)}
                              className="p-1 rounded border border-[#243B61] text-[#D4AF37] hover:border-[#D4AF37] cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                aria-label={`Edit ${item.sku}`}
                                onClick={() => setEditingItem({ ...item })}
                                className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded border border-[#D4AF37]/60 text-[10px] font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                Edit
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                aria-label={`Delete ${item.sku}`}
                                onClick={() => {
                                  if (window.confirm(`Delete inventory item ${item.sku} (${item.name})?`)) {
                                    onDeleteItem(item.id);
                                  }
                                }}
                                className="p-1 rounded border border-red-500/40 text-red-300 hover:bg-red-950/60 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ItemDetailModal
        item={detailItem}
        reservedQty={detailItem ? reservedByItem[detailItem.id] || 0 : 0}
        suggestion={detailItem ? orderSuggestionByItemId.get(detailItem.id) || null : null}
        isUr={isUr}
        onClose={() => setDetailItem(null)}
        onEdit={canEdit ? (it) => setEditingItem({ ...it }) : undefined}
      />
        </>
      )}

      {/* Edit Item / Product Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Product"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-2xl rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-[#243B61] pb-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  Edit Item / Product — <span className="text-[#D4AF37] font-mono-num">{editingItem.sku}</span>
                </h3>
                <p className="text-xs text-slate-400">
                  {extractOldSku(editingItem.remarks, editingItem.oldSku)
                    ? `Purana Code: ${extractOldSku(editingItem.remarks, editingItem.oldSku)} • `
                    : ''}
                  Select Category, Colour, Shape, Size, or Unit (Pcs / Gram). Stock, rate &amp; batch stay safe unless changed.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Edit Product"
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-lg border border-[#243B61] text-slate-300 hover:border-[#D4AF37]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="sm:col-span-2 lg:col-span-3">
                <label htmlFor="edit-item-name" className="block text-xs text-slate-300 mb-1">
                  Item Name *
                </label>
                <input
                  id="edit-item-name"
                  type="text"
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                />
              </div>

              <div>
                <label htmlFor="edit-item-category" className="block text-xs text-slate-300 mb-1">
                  Category
                </label>
                <select
                  id="edit-item-category"
                  value={editingItem.category}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      category: e.target.value,
                      subCategory: '',
                    })
                  }
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {!db.masterData.categories.includes(editingItem.category) && editingItem.category && (
                    <option value={editingItem.category}>{editingItem.category}</option>
                  )}
                  {db.masterData.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-item-sub-category" className="block text-xs text-slate-300 mb-1">
                  Sub Category (Optional)
                </label>
                <select
                  id="edit-item-sub-category"
                  value={editingItem.subCategory}
                  onChange={(e) => setEditingItem({ ...editingItem, subCategory: e.target.value })}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  <option value="">
                    {editFormSubCategories.length === 0
                      ? '-- No Sub-Categories --'
                      : '-- Optional / None --'}
                  </option>
                  {editingItem.subCategory &&
                    !editFormSubCategories.some(
                      (sc) => sc.name.toLowerCase() === editingItem.subCategory.toLowerCase(),
                    ) && (
                      <option value={editingItem.subCategory}>{editingItem.subCategory}</option>
                    )}
                  {editFormSubCategories.map((sc) => (
                    <option key={sc.id} value={sc.name}>
                      {sc.name}
                    </option>
                  ))}
                </select>
              </div>

              <SearchableAttributeDropdown
                id="edit-item-size"
                label={isUr ? 'سائز (اختیاری)' : 'Size (Optional)'}
                value={editingItem.size || ''}
                options={db.masterData.sizes}
                placeholder={isUr ? 'اختیاری / خالی' : 'Optional / None'}
                searchPlaceholder={isUr ? 'سائز تلاش کریں...' : 'Search size (e.g. 2.00 mm)...'}
                emptyLabel={isUr ? 'کوئی سائز نہیں ملا' : 'No matching size.'}
                addNewLabel={isUr ? '+ نیا شامل کریں' : '+ Add New'}
                onChange={(val) => setEditingItem({ ...editingItem, size: val })}
                onAddNew={(val) => onAddMasterAttribute('sizes', val)}
              />

              <SearchableAttributeDropdown
                id="edit-item-colour"
                label={isUr ? 'رنگ (اختیاری)' : 'Colour (Optional)'}
                value={editingItem.colour || ''}
                options={db.masterData.colours}
                placeholder={isUr ? 'اختیاری / خالی' : 'Optional / None'}
                searchPlaceholder={isUr ? 'رنگ تلاش کریں...' : 'Search colour...'}
                emptyLabel={isUr ? 'کوئی رنگ نہیں ملا' : 'No matching colour.'}
                addNewLabel={isUr ? '+ نیا شامل کریں' : '+ Add New'}
                onChange={(val) => setEditingItem({ ...editingItem, colour: val })}
                onAddNew={(val) => onAddMasterAttribute('colours', val)}
              />

              <SearchableAttributeDropdown
                id="edit-item-shape"
                label={isUr ? 'شکل (اختیاری)' : 'Shape (Optional)'}
                value={editingItem.shape || ''}
                options={db.masterData.shapes}
                placeholder={isUr ? 'اختیاری / خالی' : 'Optional / None'}
                searchPlaceholder={isUr ? 'شکل تلاش کریں...' : 'Search shape...'}
                emptyLabel={isUr ? 'کوئی شکل نہیں ملی' : 'No matching shape.'}
                addNewLabel={isUr ? '+ نیا شامل کریں' : '+ Add New'}
                onChange={(val) => setEditingItem({ ...editingItem, shape: val })}
                onAddNew={(val) => onAddMasterAttribute('shapes', val)}
              />

              <div>
                <label htmlFor="edit-item-unit" className="block text-xs text-slate-300 mb-1">
                  Unit
                </label>
                <select
                  id="edit-item-unit"
                  value={normalizeUnitLabel(editingItem.unit)}
                  onChange={(e) => setEditingItem({ ...editingItem, unit: e.target.value })}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {STANDARD_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10px] text-slate-400">
                  {normalizeUnitLabel(editingItem.unit) === 'Gram'
                    ? 'Rate per Gram (Total = Weight × Rate)'
                    : 'Rate per Pcs (Total = Pieces × Rate)'}
                </p>
              </div>

              <div>
                <label htmlFor="edit-item-inhand" className="block text-xs text-slate-300 mb-1">
                  In Hand Qty ({normalizeUnitLabel(editingItem.unit)})
                </label>
                <input
                  id="edit-item-inhand"
                  type="number"
                  step="any"
                  min="0"
                  value={editingItem.inHand}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, inHand: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>

              <div>
                <label htmlFor="edit-item-pieces" className="block text-xs text-slate-300 mb-1">
                  Pieces (Whole Lot)
                </label>
                <input
                  id="edit-item-pieces"
                  type="number"
                  step="any"
                  min="0"
                  value={editingItem.pieces ?? ''}
                  placeholder="e.g. 10000"
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      pieces:
                        e.target.value === ''
                          ? undefined
                          : Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>

              <div>
                <label htmlFor="edit-item-weight" className="block text-xs text-slate-300 mb-1">
                  Total Weight (Grams)
                </label>
                <input
                  id="edit-item-weight"
                  type="number"
                  step="any"
                  min="0"
                  value={editingItem.totalWeightGrams ?? ''}
                  placeholder="e.g. 500"
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      totalWeightGrams:
                        e.target.value === ''
                          ? undefined
                          : Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>

              <div>
                <label htmlFor="edit-item-price" className="block text-xs text-slate-300 mb-1">
                  Sale Price PKR
                </label>
                <input
                  id="edit-item-price"
                  type="number"
                  min="0"
                  value={editingItem.salePricePkr}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      salePricePkr: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>

              <div>
                <label htmlFor="edit-item-batch" className="block text-xs text-slate-300 mb-1">
                  Batch #
                </label>
                <input
                  id="edit-item-batch"
                  type="text"
                  value={editingItem.batch}
                  onChange={(e) => setEditingItem({ ...editingItem, batch: e.target.value })}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>

              <div>
                <label htmlFor="edit-item-freight-mode" className="block text-xs text-slate-300 mb-1">
                  Freight Mode
                </label>
                <select
                  id="edit-item-freight-mode"
                  value={editingItem.freightMode}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, freightMode: e.target.value as FreightMode })
                  }
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  <option value="By Sea">By Sea</option>
                  <option value="By Air">By Air</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="edit-item-remarks" className="block text-xs text-slate-300 mb-1">
                  Remarks
                </label>
                <input
                  id="edit-item-remarks"
                  type="text"
                  value={editingItem.remarks}
                  onChange={(e) => setEditingItem({ ...editingItem, remarks: e.target.value })}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-300 min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-bold text-[#0A1628] min-h-[40px]"
              >
                Save Product Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {onCommitExcelImport && (
        <ExcelImportModal
          isOpen={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          db={db}
          currentUser={currentUser}
          onCommitImport={onCommitExcelImport}
          onUndoImportBatch={
            onUndoExcelImportBatch ||
            (async () => ({ ok: false, error: 'Undo handler not connected.' }))
          }
        />
      )}
    </div>
  );
};

