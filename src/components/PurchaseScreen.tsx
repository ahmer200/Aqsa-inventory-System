import React, { useMemo, useState } from 'react';
import { Plus, QrCode, RotateCcw } from 'lucide-react';
import type {
  ABMSDatabase,
  CostAuditRecord,
  FreightMode,
  InventoryItem,
  PaymentMethod,
  PurchaseRecord,
  UserAccount,
} from '../types/abms';
import {
  COST_AUDIT_MULTIPLIER,
  calcCostPerGramPkr,
  calcLotTotalCostAuditPkr,
  calcOneTpWeightGrams,
  formatAuditPKR,
  formatCategoryWithSub,
  formatCostPerGram,
  formatOneTpWeight,
  formatPKR,
  generateNextSku,
  getSubCategoriesForCategory,
} from '../utils/calculations';
import { formatDateDDMMYYYY, formatPKTDateTime } from '../utils/dateUtils';
import { useUI } from '../utils/i18n';
import { sortRecordsByNumber } from '../utils/itemSort';
import { SearchableAttributeDropdown } from './SearchableAttributeDropdown';

interface PurchaseScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onAddPurchase: (
    purchase: PurchaseRecord,
    inventoryItem: InventoryItem,
    costAuditRecord?: CostAuditRecord,
  ) => void;
  onOpenSticker: (item: InventoryItem) => void;
  onAddMasterAttribute: (field: 'sizes' | 'colours' | 'shapes', value: string) => void;
  onAddCategory: (name: string) => void;
  onAddSubCategory: (category: string, name: string) => void;
  onOpenGoodsReturn?: () => void;
}

export const PurchaseScreen: React.FC<PurchaseScreenProps> = ({
  db,
  currentUser,
  onAddPurchase,
  onOpenSticker,
  onAddMasterAttribute,
  onAddCategory,
  onAddSubCategory,
  onOpenGoodsReturn,
}) => {
  const { language } = useUI();
  const isUr = language === 'ur';
  const isOwner = currentUser.role === 'Owner';
  const [name, setName] = useState('');
  const [category, setCategory] = useState(db.masterData.categories[0] || 'CZ');
  const [subCategory, setSubCategory] = useState('');
  const [colour, setColour] = useState('');
  const [size, setSize] = useState('');
  const [shape, setShape] = useState('');
  const [oneTp, setOneTp] = useState(db.masterData.oneTps[0] || '1TP');
  const [unit, setUnit] = useState(db.masterData.units[0] || 'KG');
  const [batch, setBatch] = useState('');
  const [centRmb, setCentRmb] = useState('0');
  const [pieces, setPieces] = useState('');
  const [freight, setFreight] = useState('0');
  const [totalWeightGrams, setTotalWeightGrams] = useState('');
  const [freightMode, setFreightMode] = useState<FreightMode>('By Sea');
  const [rmbRate, setRmbRate] = useState(String(db.settings.rmbRate));
  const [qty, setQty] = useState('1');
  const [salePricePkr, setSalePricePkr] = useState('0');
  const [supplier, setSupplier] = useState(db.masterData.suppliers[0] || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paidAmount, setPaidAmount] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [ownerOverrideDup, setOwnerOverrideDup] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastCreatedItem, setLastCreatedItem] = useState<InventoryItem | null>(null);
  const [historyCatFilter, setHistoryCatFilter] = useState('All');
  const [historySubFilter, setHistorySubFilter] = useState('All');

  const formSubCategories = useMemo(
    () => getSubCategoriesForCategory(db.masterData.subCategories, category),
    [db.masterData.subCategories, category],
  );

  const historySubCategoryOptions = useMemo(() => {
    const names = new Set<string>();
    const scopedMaster =
      historyCatFilter === 'All'
        ? db.masterData.subCategories || []
        : getSubCategoriesForCategory(db.masterData.subCategories, historyCatFilter);
    scopedMaster.forEach((sc) => {
      if (sc.name.trim()) names.add(sc.name.trim());
    });
    db.purchases.forEach((p) => {
      if (
        p.subCategory?.trim() &&
        (historyCatFilter === 'All' ||
          p.category.trim().toLowerCase() === historyCatFilter.trim().toLowerCase())
      ) {
        names.add(p.subCategory.trim());
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [db.masterData.subCategories, db.purchases, historyCatFilter]);

  const filteredPurchases = useMemo(() => {
    const matched = db.purchases.filter((p) => {
      if (
        historyCatFilter !== 'All' &&
        p.category.trim().toLowerCase() !== historyCatFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (historySubFilter === '__NONE__') {
        return !(p.subCategory || '').trim();
      }
      if (
        historySubFilter !== 'All' &&
        (p.subCategory || '').trim().toLowerCase() !== historySubFilter.trim().toLowerCase()
      ) {
        return false;
      }
      return true;
    });
    return sortRecordsByNumber(matched, (p) => p.sku);
  }, [db.purchases, historyCatFilter, historySubFilter]);

  const centNum = Math.max(0, Number(centRmb) || 0);
  const piecesNum = Math.max(0, Number(pieces) || 0);
  const freightNum = Math.max(0, Number(freight) || 0);
  const weightGramsNum = Math.max(0, Number(totalWeightGrams) || 0);
  const rateNum = Math.max(0.01, Number(rmbRate) || db.settings.rmbRate);
  const qtyNum = Math.max(0, Number(qty) || 0);
  const hasGramAudit = weightGramsNum > 0 && rateNum > 0;
  const oneTpWeightGrams = calcOneTpWeightGrams(weightGramsNum, piecesNum);
  const hasOneTpWeight = oneTpWeightGrams > 0;
  const costPerGramPkr = hasGramAudit
    ? calcCostPerGramPkr({
        cent: centNum,
        pieces: piecesNum,
        freightTotal: freightNum,
        currencyRate: rateNum,
        totalWeightGrams: weightGramsNum,
      })
    : 0;
  const totalLotCostAuditPkr = hasGramAudit
    ? calcLotTotalCostAuditPkr({
        cent: centNum,
        pieces: piecesNum,
        freightTotal: freightNum,
        currencyRate: rateNum,
      })
    : 0;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const computedName =
      name.trim() || `${size} ${category} ${colour} ${shape}`.replace(/\s+/g, ' ').trim();
    if (!computedName || qtyNum <= 0) {
      setErrorMsg('Please enter valid Name/Specs and Quantity greater than 0.');
      return;
    }

    const dup = db.inventory.some(
      (it) =>
        it.name.trim().toLowerCase() === computedName.toLowerCase() &&
        it.batch.trim().toLowerCase() === batch.trim().toLowerCase(),
    );
    if (dup && (!isOwner || !ownerOverrideDup)) {
      setErrorMsg(
        isOwner
          ? 'Duplicate item & batch found. Tick Owner Override if you want to create another SKU.'
          : 'Duplicate item & batch is blocked for Staff.',
      );
      return;
    }

    const sku = generateNextSku(db.inventory);
    const today = formatDateDDMMYYYY();
    const salePriceNum = Math.max(0, Number(salePricePkr) || 0);
    const paidNum = Math.max(0, Number(paidAmount) || 0);

    const nowMs = Date.now();
    const itemId = `inv_${nowMs}`;
    const newItem: InventoryItem = {
      id: itemId,
      sku,
      name: computedName,
      category,
      subCategory: subCategory.trim(),
      colour,
      size,
      shape,
      oneTp,
      unit,
      batch: batch.trim(),
      centRmb: centNum,
      freight: freightNum,
      freightMode,
      inHand: qtyNum,
      salePricePkr: salePriceNum,
      supplier,
      remarks: remarks.trim(),
      updatedAt: today,
      ...(hasGramAudit
        ? {
            pieces: piecesNum,
            totalWeightGrams: weightGramsNum,
            costPerGramPkr,
            costAuditMultiplier: COST_AUDIT_MULTIPLIER,
          }
        : {}),
    };

    const newPurchase: PurchaseRecord = {
      id: `pur_${nowMs}`,
      date: today,
      sku,
      name: computedName,
      category,
      subCategory: subCategory.trim(),
      colour,
      size,
      shape,
      oneTp,
      unit,
      batch: batch.trim(),
      centRmb: centNum,
      freight: freightNum,
      freightMode,
      rmbRate: rateNum,
      qty: qtyNum,
      costPkr: costPerGramPkr,
      totalCostPkr: Math.round(totalLotCostAuditPkr),
      salePricePkr: salePriceNum,
      supplier,
      paymentMethod,
      paidAmount: paidNum,
      remarks: remarks.trim(),
      ...(hasGramAudit
        ? {
            pieces: piecesNum,
            totalWeightGrams: weightGramsNum,
            costPerGramPkr,
            costAuditMultiplier: COST_AUDIT_MULTIPLIER,
          }
        : {}),
    };

    const costAuditRecord: CostAuditRecord | undefined = hasGramAudit
      ? {
          id: `caud_${nowMs}`,
          date: today,
          createdAt: formatPKTDateTime(),
          createdAtMs: nowMs,
          itemId,
          sku,
          itemName: computedName,
          batch: batch.trim(),
          supplier,
          cent: centNum,
          pieces: piecesNum,
          freightTotal: freightNum,
          currencyRate: rateNum,
          totalWeightGrams: weightGramsNum,
          multiplier: COST_AUDIT_MULTIPLIER,
          costPerGramPkr,
          totalLotCostPkr: totalLotCostAuditPkr,
          recordedBy: currentUser.name,
          recordedByEmail: currentUser.email,
          note: remarks.trim() || 'Recorded at purchase time (Audit only)',
        }
      : undefined;

    onAddPurchase(newPurchase, newItem, costAuditRecord);
    setLastCreatedItem(newItem);
    setName('');
    setBatch('');
    setPieces('');
    setTotalWeightGrams('');
    setRemarks('');
    setOwnerOverrideDup(false);
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">New Purchase Entry</h2>
            <p className="text-xs text-slate-400">
              Automatically assigns next SKU ({generateNextSku(db.inventory)}) and adds stock to Inventory.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenGoodsReturn && (
              <button
                type="button"
                onClick={onOpenGoodsReturn}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3.5 py-2 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 min-h-[40px]"
              >
                <RotateCcw className="w-4 h-4" />
                {isUr ? 'گڈز ریٹرن (GR)' : 'Goods Return (GR)'}
              </button>
            )}
            {lastCreatedItem && (
              <button
                type="button"
                onClick={() => onOpenSticker(lastCreatedItem)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/15 px-3.5 py-2 text-xs font-bold text-[#D4AF37] min-h-[40px]"
              >
                <QrCode className="w-4 h-4" />
                Print QR Sticker ({lastCreatedItem.sku})
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">Item Name (Optional if using specs)</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. 2.00 mm CZ White Round"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            />
          </div>

          <SearchableAttributeDropdown
            id="purchase-category"
            label={isUr ? 'کیٹیگری' : 'Category'}
            value={category}
            options={db.masterData.categories}
            placeholder={isUr ? 'اختیاری / خالی' : 'Optional / None'}
            searchPlaceholder={isUr ? 'کیٹیگری تلاش کریں...' : 'Search category (e.g. CZ)...'}
            emptyLabel={isUr ? 'کوئی کیٹیگری نہیں ملی' : 'No matching category.'}
            addNewLabel={isUr ? '+ نیا شامل کریں' : '+ Add New'}
            addNewMode="modal"
            alwaysShowGoldAddNew
            modalTitle={isUr ? 'نئی کیٹیگری شامل کریں' : 'Add New Category'}
            modalInputPlaceholder={isUr ? 'مثلاً CZ, Zircon...' : 'e.g. CZ, Zircon...'}
            duplicateErrorText="Ye Category pehle se mojood hai!"
            onChange={(val) => {
              setCategory(val);
              setSubCategory('');
            }}
            onAddNew={(val) => onAddCategory(val)}
          />

          <SearchableAttributeDropdown
            id="purchase-sub-category"
            label={isUr ? 'سب کیٹیگری (اختیاری)' : 'Sub Category (Optional)'}
            value={subCategory}
            options={formSubCategories.map((sc) => sc.name)}
            disabled={!category.trim()}
            placeholder={
              !category.trim()
                ? 'Pehle Category Select Karo'
                : isUr
                ? 'اختیاری / خالی'
                : 'Optional / None'
            }
            searchPlaceholder={isUr ? 'سب کیٹیگری تلاش کریں...' : 'Search sub-category...'}
            emptyLabel={isUr ? 'کوئی سب کیٹیگری نہیں ملی' : 'No matching sub-category.'}
            addNewLabel={isUr ? '+ نیا شامل کریں' : '+ Add New'}
            addNewMode="modal"
            alwaysShowGoldAddNew
            modalTitle={isUr ? 'نئی سب کیٹیگری شامل کریں' : 'Add New Sub-Category'}
            modalParentLabel={isUr ? 'کیٹیگری' : 'Category'}
            modalParentValue={category}
            modalInputPlaceholder={isUr ? 'سب کیٹیگری کا نام لکھیں...' : 'Enter sub-category name...'}
            duplicateErrorText="Ye Sub-Category is Category me pehle se mojood hai!"
            onChange={setSubCategory}
            onAddNew={(val) => onAddSubCategory(category, val)}
          />

          <SearchableAttributeDropdown
            id="purchase-size"
            label={isUr ? 'سائز (اختیاری)' : 'Size (Optional)'}
            value={size}
            options={db.masterData.sizes}
            placeholder={isUr ? 'اختیاری / خالی' : 'Optional / None'}
            searchPlaceholder={isUr ? 'سائز تلاش کریں...' : 'Search size (e.g. 2.00 mm)...'}
            emptyLabel={isUr ? 'کوئی سائز نہیں ملا' : 'No matching size.'}
            addNewLabel={isUr ? '+ نیا شامل کریں' : '+ Add New'}
            onChange={setSize}
            onAddNew={(val) => onAddMasterAttribute('sizes', val)}
          />

          <SearchableAttributeDropdown
            id="purchase-colour"
            label={isUr ? 'رنگ (اختیاری)' : 'Colour (Optional)'}
            value={colour}
            options={db.masterData.colours}
            placeholder={isUr ? 'اختیاری / خالی' : 'Optional / None'}
            searchPlaceholder={isUr ? 'رنگ تلاش کریں...' : 'Search colour...'}
            emptyLabel={isUr ? 'کوئی رنگ نہیں ملا' : 'No matching colour.'}
            addNewLabel={isUr ? '+ نیا شامل کریں' : '+ Add New'}
            onChange={setColour}
            onAddNew={(val) => onAddMasterAttribute('colours', val)}
          />

          <SearchableAttributeDropdown
            id="purchase-shape"
            label={isUr ? 'شکل (اختیاری)' : 'Shape (Optional)'}
            value={shape}
            options={db.masterData.shapes}
            placeholder={isUr ? 'اختیاری / خالی' : 'Optional / None'}
            searchPlaceholder={isUr ? 'شکل تلاش کریں...' : 'Search shape...'}
            emptyLabel={isUr ? 'کوئی شکل نہیں ملی' : 'No matching shape.'}
            addNewLabel={isUr ? '+ نیا شامل کریں' : '+ Add New'}
            onChange={setShape}
            onAddNew={(val) => onAddMasterAttribute('shapes', val)}
          />

          <div>
            <label className="block text-xs text-slate-300 mb-1">1TP</label>
            <select
              value={oneTp}
              onChange={(e) => setOneTp(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            >
              {db.masterData.oneTps.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-mono-num">
              <span className="text-slate-400">
                {isUr ? '1TP وزن (1000 پیس):' : '1TP Auto (1000 pcs):'}
              </span>
              {hasOneTpWeight ? (
                <strong className="text-[#D4AF37]">{formatOneTpWeight(oneTpWeightGrams)}</strong>
              ) : weightGramsNum > 0 && piecesNum <= 0 ? (
                <span className="text-amber-300">
                  {isUr ? 'ٹوٹل پیس لکھیں' : 'Enter Total Pcs'}
                </span>
              ) : (
                <span className="text-slate-500">—</span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Unit</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            >
              {db.masterData.units.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Batch #</label>
            <input
              type="text"
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              placeholder="e.g. B-1220"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'سینٹ (Cent)' : 'Cent (per piece)'}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={centRmb}
              onChange={(e) => setCentRmb(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'تعداد پیس (پورا لاٹ)' : 'Pieces (Whole Lot)'}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={pieces}
              onChange={(e) => setPieces(e.target.value)}
              placeholder="e.g. 100000"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'کل کرایہ (پورے لاٹ کا)' : 'Total Freight (Whole Lot)'}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={freight}
              onChange={(e) => setFreight(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'کل وزن (گرام میں)' : 'Total Weight (Grams)'}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={totalWeightGrams}
              onChange={(e) => setTotalWeightGrams(e.target.value)}
              placeholder="e.g. 500"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Freight Mode</label>
            <select
              value={freightMode}
              onChange={(e) => setFreightMode(e.target.value as FreightMode)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            >
              <option value="By Sea">By Sea</option>
              <option value="By Air">By Air</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'کرنسی ریٹ (PKR)' : 'Currency Rate (PKR)'}
            </label>
            <input
              type="number"
              step="any"
              min="0.1"
              value={rmbRate}
              onChange={(e) => setRmbRate(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Qty *</label>
            <input
              type="number"
              step="any"
              min="0.01"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              required
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Sale Price PKR</label>
            <input
              type="number"
              min="0"
              value={salePricePkr}
              onChange={(e) => setSalePricePkr(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Supplier</label>
            <select
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            >
              {db.masterData.suppliers.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Payment</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            >
              <option value="Cash">Cash</option>
              <option value="Bank">Bank</option>
              <option value="JazzCash">JazzCash</option>
              <option value="EasyPaisa">Easypaisa</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Paid (PKR)</label>
            <input
              type="number"
              min="0"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional purchase notes"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            />
          </div>
        </div>

        <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono-num">
            <span>
              {isUr ? '1TP خودکار (1000 پیس):' : '1TP Auto (1000 pcs):'}{' '}
              <strong className={hasOneTpWeight ? 'text-[#D4AF37]' : 'text-slate-400'}>
                {hasOneTpWeight ? formatOneTpWeight(oneTpWeightGrams) : '—'}
              </strong>
            </span>
            <span>
              {isUr ? 'آڈٹ لاگت / گرام (خودکار):' : 'Audit Cost / Gram (Auto Calculated):'}{' '}
              <strong className="text-[#D4AF37]">
                {hasGramAudit ? formatCostPerGram(costPerGramPkr) : '—'}
              </strong>
            </span>
            <span>
              {isUr ? 'کل لاٹ لاگت (آڈٹ):' : 'Total Lot Cost (Audit):'}{' '}
              <strong className="text-white">
                {hasGramAudit ? formatAuditPKR(totalLotCostAuditPkr) : '—'}
              </strong>
            </span>
            <span className="rounded border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-2 py-0.5 text-[11px] font-semibold text-[#D4AF37]">
              × {COST_AUDIT_MULTIPLIER.toFixed(2)} (1% Constant — Locked)
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            {isUr
              ? '1TP فارمولا: کل وزن / کل پیس × 1000۔ صرف لاگت آڈٹ کے لیے (گرام میں) — فروخت کی قیمت یا انوائس ریٹ خودکار تبدیل نہیں ہوگا۔ فارمولا: ((سینٹ × پیس + کل کرایہ) × ریٹ / وزن گرام) × 1.01'
              : '1TP Formula: Total Weight / Total Pcs × 1000. Audit only (Grams) — does NOT set Selling Price or appear on Invoices. Formula: ((Cent × Pieces + Total Freight) × Rate / Total Weight in Grams) × 1.01'}
          </p>
        </div>

        {isOwner && (
          <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
            <input
              type="checkbox"
              checked={ownerOverrideDup}
              onChange={(e) => setOwnerOverrideDup(e.target.checked)}
              className="h-4 w-4 accent-[#D4AF37]"
            />
            Owner Duplicate Override
          </label>
        )}

        {errorMsg && (
          <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2" role="alert">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          Save Purchase &amp; Add to Inventory
        </button>
      </form>

      {/* Recent Purchases */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-base font-bold text-white">
            Purchase History ({filteredPurchases.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter purchases by Category"
              value={historyCatFilter}
              onChange={(e) => {
                setHistoryCatFilter(e.target.value);
                setHistorySubFilter('All');
              }}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[38px]"
            >
              <option value="All">All Categories</option>
              {db.masterData.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter purchases by Sub-Category"
              value={historySubFilter}
              onChange={(e) => setHistorySubFilter(e.target.value)}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[38px]"
            >
              <option value="All">All Sub-Categories</option>
              <option value="__NONE__">No Sub-Category</option>
              {historySubCategoryOptions.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] text-left border-collapse min-w-[880px]">
            <thead>
              <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                <th className="py-1.5 px-2 whitespace-nowrap">Date</th>
                <th className="py-1.5 px-2 whitespace-nowrap">SKU</th>
                <th className="py-1.5 px-2 whitespace-nowrap">Item</th>
                <th className="py-1.5 px-2 whitespace-nowrap">Category / Sub-Category</th>
                <th className="py-1.5 px-2 whitespace-nowrap">Supplier</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap">Qty</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap">{isUr ? 'کل لاٹ لاگت' : 'Total Lot Cost'}</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap">Paid</th>
              </tr>
            </thead>
            <tbody>
              {filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">
                    No purchases match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredPurchases.map((p) => (
                  <tr key={p.id} className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60">
                    <td className="py-1.5 px-2 font-mono-num whitespace-nowrap">{p.date}</td>
                    <td className="py-1.5 px-2 font-mono-num text-[#D4AF37] font-semibold whitespace-nowrap">{p.sku}</td>
                    <td className="py-1.5 px-2 text-white whitespace-nowrap max-w-[220px] truncate" title={p.name}>
                      {p.name}
                    </td>
                    <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">
                      {formatCategoryWithSub(p.category, p.subCategory)}
                    </td>
                    <td className="py-1.5 px-2 whitespace-nowrap">{p.supplier}</td>
                    <td className="py-1.5 px-2 text-right font-mono-num whitespace-nowrap">{p.qty} {p.unit}</td>
                    <td className="py-1.5 px-2 text-right font-mono-num text-white whitespace-nowrap">
                      {p.currency === 'RMB'
                        ? `${(p.amountRmb ?? Number((p.qty * p.centRmb).toFixed(2))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} RMB`
                        : p.costPerGramPkr
                        ? formatPKR(p.totalCostPkr)
                        : '—'}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono-num whitespace-nowrap">{formatPKR(p.paidAmount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
