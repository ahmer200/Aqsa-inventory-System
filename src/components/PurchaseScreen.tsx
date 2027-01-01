import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Edit3, Link2, Loader2, Plus, QrCode, RotateCcw, Trash2, UserPlus, X } from 'lucide-react';
import type {
  ABMSDatabase,
  CostAuditRecord,
  FreightMode,
  InventoryItem,
  PartyRecord,
  PaymentMethod,
  PurchaseRecord,
  UserAccount,
} from '../types/abms';
import {
  COST_AUDIT_MULTIPLIER,
  calcOneTpWeightGrams,
  calcUnitBasedPurchaseTotals,
  createQuickVendor,
  formatAuditPKR,
  formatCategoryWithSub,
  formatCostPerGram,
  formatOneTpWeight,
  formatPKR,
  generateNextSku,
  getSubCategoriesForCategory,
  getUnifiedVendors,
  partitionLegacyPurchases,
} from '../utils/calculations';
import { formatDateDDMMYYYY, formatPKTDateTime } from '../utils/dateUtils';
import { useUI } from '../utils/i18n';
import { sortRecordsByNumber } from '../utils/itemSort';
import {
  getUnitBadgeClasses,
  NA_GEMS_SKU_PREFIX,
  normalizeUnitLabel,
  STANDARD_UNITS,
} from '../utils/naGemsInventoryCleanup';
import {
  findDuplicateEntries,
  findPurchaseMatchForItem,
  type DuplicateEntryDetail,
  type DuplicateGroup,
} from '../utils/purchaseDedupe';
import { SearchableAttributeDropdown } from './SearchableAttributeDropdown';
import { SearchableVendorSelect } from './SearchableVendorSelect';

interface PurchaseScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onAddPurchase: (
    purchase: PurchaseRecord,
    inventoryItem: InventoryItem,
    costAuditRecord?: CostAuditRecord,
    options?: { mode: 'create_new' | 'merge_existing' },
  ) => Promise<void> | void;
  onUpdatePurchase?: (purchase: PurchaseRecord) => Promise<void> | void;
  onDeletePurchase?: (purchaseId: string) => Promise<void> | void;
  onAddVendor?: (vendor: PartyRecord) => Promise<void> | void;
  onLinkPurchaseVendor?: (purchaseId: string, vendor: PartyRecord) => Promise<void> | void;
  onDeleteDuplicateEntry?: (payload: {
    source: 'purchase' | 'inventory';
    sku: string;
    purchaseId?: string;
    inventoryId?: string;
    itemName: string;
  }) => Promise<void> | void;
  onOpenSticker: (item: InventoryItem) => void;
  onAddMasterAttribute: (field: 'sizes' | 'colours' | 'shapes', value: string) => void;
  onAddCategory: (name: string) => void;
  onAddSubCategory: (category: string, name: string) => void;
  onOpenGoodsReturn?: () => void;
}

interface PendingDiffRateConfirm {
  existingItem: InventoryItem;
  computedName: string;
  newRate: number;
}

function formatRmbAmount(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} RMB`;
}

export const PurchaseScreen: React.FC<PurchaseScreenProps> = ({
  db,
  currentUser,
  onAddPurchase,
  onUpdatePurchase,
  onDeletePurchase,
  onAddVendor,
  onLinkPurchaseVendor,
  onDeleteDuplicateEntry,
  onOpenSticker,
  onAddMasterAttribute,
  onAddCategory,
  onAddSubCategory,
  onOpenGoodsReturn,
}) => {
  const { language } = useUI();
  const isUr = language === 'ur';
  const isOwner = currentUser.role === 'Owner';
  const canEdit = isOwner || Boolean(currentUser.permissions?.canEdit);
  const canDelete = isOwner || Boolean(currentUser.permissions?.canDelete);
  const savingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<PurchaseRecord | null>(null);

  const unifiedVendors = useMemo(() => getUnifiedVendors(db.parties), [db.parties]);
  const legacyPartition = useMemo(
    () => partitionLegacyPurchases(db.purchases, db.parties),
    [db.purchases, db.parties],
  );
  const unlinkedPurchaseIds = useMemo(
    () => new Set(legacyPartition.unlinkedPurchases.map((p) => p.id)),
    [legacyPartition.unlinkedPurchases],
  );

  const [name, setName] = useState('');
  const [category, setCategory] = useState(db.masterData.categories[0] || 'CZ');
  const [subCategory, setSubCategory] = useState('');
  const [colour, setColour] = useState('');
  const [size, setSize] = useState('');
  const [shape, setShape] = useState('');
  const [oneTp, setOneTp] = useState(db.masterData.oneTps[0] || '1TP');
  const [unit, setUnit] = useState<string>('Pcs');
  const [batch, setBatch] = useState('');
  const [centRmb, setCentRmb] = useState('0');
  const [pieces, setPieces] = useState('');
  const [freight, setFreight] = useState('0');
  const [totalWeightGrams, setTotalWeightGrams] = useState('');
  const [freightMode, setFreightMode] = useState<FreightMode>('By Sea');
  const [rmbRate, setRmbRate] = useState(String(db.settings.rmbRate));
  const [salePricePkr, setSalePricePkr] = useState('0');
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [vendorError, setVendorError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paidAmount, setPaidAmount] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [lastCreatedItem, setLastCreatedItem] = useState<InventoryItem | null>(null);
  const [pendingDiffRate, setPendingDiffRate] = useState<PendingDiffRateConfirm | null>(null);
  const [showDuplicatesPanel, setShowDuplicatesPanel] = useState(true);
  const [showUnlinkedPanel, setShowUnlinkedPanel] = useState(true);
  const [pendingLinkVendorByPurchase, setPendingLinkVendorByPurchase] = useState<Record<string, string>>({});
  const [linkingPurchaseId, setLinkingPurchaseId] = useState<string | null>(null);
  const [pendingDeletePurchase, setPendingDeletePurchase] = useState<PurchaseRecord | null>(null);
  const [deletingPurchaseId, setDeletingPurchaseId] = useState<string | null>(null);
  const [showNewVendorModal, setShowNewVendorModal] = useState(false);
  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorPhone, setNewVendorPhone] = useState('');
  const [newVendorCity, setNewVendorCity] = useState('');
  const [newVendorOpening, setNewVendorOpening] = useState('0');
  const [newVendorError, setNewVendorError] = useState('');
  const [savingNewVendor, setSavingNewVendor] = useState(false);
  const [pendingDeleteDup, setPendingDeleteDup] = useState<{
    group: DuplicateGroup;
    entry: DuplicateEntryDetail;
  } | null>(null);
  const [deletingDupId, setDeletingDupId] = useState<string | null>(null);
  const [historyCatFilter, setHistoryCatFilter] = useState('All');
  const [historySubFilter, setHistorySubFilter] = useState('All');

  const selectedVendor = useMemo(
    () => unifiedVendors.find((v) => v.id === selectedVendorId) || null,
    [unifiedVendors, selectedVendorId],
  );

  const duplicateGroups = useMemo(
    () => findDuplicateEntries(db.inventory, db.purchases),
    [db.inventory, db.purchases],
  );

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
  const normalizedUnit = normalizeUnitLabel(unit);
  const isPcsUnit = normalizedUnit === 'Pcs';

  const purchaseCalc = useMemo(
    () =>
      calcUnitBasedPurchaseTotals({
        unit: normalizedUnit,
        pieces: piecesNum,
        totalWeightGrams: weightGramsNum,
        rate: centNum,
        freightTotal: freightNum,
        currencyRate: rateNum,
      }),
    [normalizedUnit, piecesNum, weightGramsNum, centNum, freightNum, rateNum],
  );

  const effectiveQty = purchaseCalc.effectiveQty;
  const amountRmb = purchaseCalc.amountRmb;
  const oneTpWeightGrams = purchaseCalc.oneTpWeightGrams;
  const hasOneTpWeight = oneTpWeightGrams > 0;
  const hasBothDimensions = piecesNum > 0 && weightGramsNum > 0;
  const hasGramAudit = hasBothDimensions && rateNum > 0;
  const costPerGramPkr = purchaseCalc.costPerGramPkr;
  const totalLotCostAuditPkr = purchaseCalc.totalLotCostAuditPkr;

  const resetFormAfterSave = () => {
    setName('');
    setBatch('');
    setPieces('');
    setTotalWeightGrams('');
    setRemarks('');
    setPaidAmount('0');
    setVendorError('');
    setEditingPurchase(null);
  };

  const handleStartEditPurchase = (p: PurchaseRecord) => {
    const linkedItem = db.inventory.find(
      (it) => it.sku.trim().toUpperCase() === p.sku.trim().toUpperCase(),
    );
    const pUnit = normalizeUnitLabel(p.unit);
    const resolvedPieces =
      p.pieces !== undefined && p.pieces !== null
        ? p.pieces
        : linkedItem?.pieces !== undefined && linkedItem?.pieces !== null
        ? linkedItem.pieces
        : pUnit === 'Pcs'
        ? p.qty
        : '';
    const resolvedWeight =
      p.totalWeightGrams !== undefined && p.totalWeightGrams !== null
        ? p.totalWeightGrams
        : linkedItem?.totalWeightGrams !== undefined && linkedItem?.totalWeightGrams !== null
        ? linkedItem.totalWeightGrams
        : pUnit === 'Gram'
        ? p.qty
        : '';
    const matchedVendor =
      (p.vendorId && unifiedVendors.find((v) => v.id === p.vendorId)) ||
      unifiedVendors.find(
        (v) => v.name.trim().toLowerCase() === (p.supplier || '').trim().toLowerCase(),
      ) ||
      null;

    setEditingPurchase(p);
    setName(p.name || '');
    setCategory(p.category || db.masterData.categories[0] || 'CZ');
    setSubCategory(p.subCategory || '');
    setColour(p.colour || '');
    setSize(p.size || '');
    setShape(p.shape || '');
    setOneTp(p.oneTp || db.masterData.oneTps[0] || '1TP');
    setUnit(pUnit);
    setBatch(p.batch || '');
    setCentRmb(String(p.centRmb ?? 0));
    setPieces(resolvedPieces !== '' ? String(resolvedPieces) : '');
    setTotalWeightGrams(resolvedWeight !== '' ? String(resolvedWeight) : '');
    setFreight(String(p.freight ?? 0));
    setFreightMode(p.freightMode || 'By Sea');
    setRmbRate(String(p.rmbRate || db.settings.rmbRate));
    setSalePricePkr(String(p.salePricePkr ?? 0));
    setSelectedVendorId(matchedVendor?.id || '');
    setVendorError('');
    setPaymentMethod(p.paymentMethod || 'Cash');
    setPaidAmount(String(p.paidAmount ?? 0));
    setRemarks(p.remarks || '');
    setErrorMsg('');
    setSuccessMsg('');
    setPendingDiffRate(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCancelEdit = () => {
    setEditingPurchase(null);
    setName('');
    setBatch('');
    setPieces('');
    setTotalWeightGrams('');
    setRemarks('');
    setCentRmb('0');
    setFreight('0');
    setPaidAmount('0');
    setSalePricePkr('0');
    setErrorMsg('');
  };

  const executeUpdate = async (computedName: string, vendor: PartyRecord) => {
    if (!editingPurchase || !onUpdatePurchase || savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const salePriceNum = Math.max(0, Number(salePricePkr) || 0);
      const paidNum = Math.max(0, Number(paidAmount) || 0);
      const updatedPurchase: PurchaseRecord = {
        ...editingPurchase,
        name: computedName,
        category,
        subCategory: subCategory.trim(),
        colour,
        size,
        shape,
        oneTp,
        unit: normalizedUnit,
        batch: batch.trim(),
        centRmb: centNum,
        freight: freightNum,
        freightMode,
        rmbRate: rateNum,
        qty: effectiveQty,
        currency: 'RMB',
        amountRmb,
        costPkr: costPerGramPkr,
        totalCostPkr: Math.round(totalLotCostAuditPkr),
        salePricePkr: salePriceNum,
        vendorId: vendor.id,
        supplier: vendor.name,
        paymentMethod,
        paidAmount: paidNum,
        remarks: remarks.trim(),
        pieces: piecesNum,
        totalWeightGrams: weightGramsNum,
        costPerGramPkr,
        costAuditMultiplier: COST_AUDIT_MULTIPLIER,
      };
      await onUpdatePurchase(updatedPurchase);
      setSuccessMsg(
        `Purchase ${updatedPurchase.sku} (${updatedPurchase.name}) update ho gayi! Vendor: ${vendor.name} • ${piecesNum} Pcs • ${weightGramsNum} g • Total: ${formatRmbAmount(amountRmb)}.`,
      );
      resetFormAfterSave();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Purchase update karte waqt masla aaya. Dobara check karein.',
      );
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const executeSave = async (opts: {
    computedName: string;
    vendor: PartyRecord;
    mergeTarget?: InventoryItem;
    forceNewCode?: boolean;
  }) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const today = formatDateDDMMYYYY();
      const salePriceNum = Math.max(0, Number(salePricePkr) || 0);
      const paidNum = Math.max(0, Number(paidAmount) || 0);
      const nowMs = Date.now();
      const mergeTarget = opts.mergeTarget;
      const vendor = opts.vendor;

      const isMerge = Boolean(mergeTarget && !opts.forceNewCode);
      const sku = isMerge
        ? mergeTarget!.sku
        : generateNextSku(db.inventory, {
            prefix: NA_GEMS_SKU_PREFIX,
            lastSkuNumber: db.masterData.lastSkuNumber,
          });
      const itemId = isMerge ? mergeTarget!.id : `inv_${nowMs}`;

      const inventoryItem: InventoryItem = isMerge
        ? {
            ...mergeTarget!,
            inHand: Number(((Number(mergeTarget!.inHand) || 0) + effectiveQty).toFixed(4)),
            pieces: Number(((Number(mergeTarget!.pieces) || 0) + piecesNum).toFixed(4)),
            totalWeightGrams: Number(
              ((Number(mergeTarget!.totalWeightGrams) || 0) + weightGramsNum).toFixed(4),
            ),
            salePricePkr: salePriceNum > 0 ? salePriceNum : mergeTarget!.salePricePkr,
            freight: freightNum > 0 ? (mergeTarget!.freight || 0) + freightNum : mergeTarget!.freight,
            costPerGramPkr: costPerGramPkr > 0 ? costPerGramPkr : mergeTarget!.costPerGramPkr,
            costAuditMultiplier: COST_AUDIT_MULTIPLIER,
            remarks: remarks.trim()
              ? mergeTarget!.remarks
                ? `${mergeTarget!.remarks} | ${remarks.trim()}`
                : remarks.trim()
              : mergeTarget!.remarks,
            updatedAt: today,
          }
        : {
            id: itemId,
            sku,
            name: opts.computedName,
            category,
            subCategory: subCategory.trim(),
            colour,
            size,
            shape,
            oneTp,
            unit: normalizedUnit,
            batch: batch.trim(),
            centRmb: centNum,
            freight: freightNum,
            freightMode,
            inHand: effectiveQty,
            pieces: piecesNum,
            totalWeightGrams: weightGramsNum,
            salePricePkr: salePriceNum,
            supplier: vendor.name,
            remarks: remarks.trim(),
            updatedAt: today,
            costPerGramPkr,
            costAuditMultiplier: COST_AUDIT_MULTIPLIER,
          };

      const newPurchase: PurchaseRecord = {
        id: `pur_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        date: today,
        sku,
        name: isMerge ? mergeTarget!.name : opts.computedName,
        category: isMerge ? mergeTarget!.category : category,
        subCategory: isMerge ? mergeTarget!.subCategory : subCategory.trim(),
        colour: isMerge ? mergeTarget!.colour : colour,
        size: isMerge ? mergeTarget!.size : size,
        shape: isMerge ? mergeTarget!.shape : shape,
        oneTp: isMerge ? mergeTarget!.oneTp : oneTp,
        unit: isMerge ? normalizeUnitLabel(mergeTarget!.unit) : normalizedUnit,
        batch: isMerge ? mergeTarget!.batch : batch.trim(),
        centRmb: centNum,
        freight: freightNum,
        freightMode,
        rmbRate: rateNum,
        qty: effectiveQty,
        currency: 'RMB',
        amountRmb,
        costPkr: costPerGramPkr,
        totalCostPkr: Math.round(totalLotCostAuditPkr),
        salePricePkr: salePriceNum > 0 ? salePriceNum : inventoryItem.salePricePkr,
        vendorId: vendor.id,
        supplier: vendor.name,
        paymentMethod,
        paidAmount: paidNum,
        remarks: isMerge
          ? remarks.trim()
            ? `Added to ${sku} | ${remarks.trim()}`
            : `Added to existing ${sku}`
          : remarks.trim(),
        pieces: piecesNum,
        totalWeightGrams: weightGramsNum,
        costPerGramPkr,
        costAuditMultiplier: COST_AUDIT_MULTIPLIER,
      };

      const costAuditRecord: CostAuditRecord | undefined = hasGramAudit
        ? {
            id: `caud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
            date: today,
            createdAt: formatPKTDateTime(),
            createdAtMs: nowMs,
            itemId,
            sku,
            itemName: inventoryItem.name,
            batch: inventoryItem.batch,
            supplier: inventoryItem.supplier,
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
            note: remarks.trim() || (isMerge ? `Merged into ${sku}` : 'Recorded at purchase time (Audit only)'),
          }
        : undefined;

      await onAddPurchase(newPurchase, inventoryItem, costAuditRecord, {
        mode: isMerge ? 'merge_existing' : 'create_new',
      });

      setLastCreatedItem(inventoryItem);
      setPendingDiffRate(null);
      setSuccessMsg(
        isMerge
          ? `Stock puranay item ${sku} (${inventoryItem.name}) me add ho gaya! Total: ${inventoryItem.pieces} Pcs • ${inventoryItem.totalWeightGrams} g (In Hand: ${inventoryItem.inHand} ${normalizeUnitLabel(inventoryItem.unit)}).`
          : `New Purchase Saved: ${sku} (${inventoryItem.name}) — ${piecesNum} Pcs • ${weightGramsNum} g • Total: ${formatRmbAmount(amountRmb)}.`,
      );
      resetFormAfterSave();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Purchase save karte waqt masla aaya. Dobara check karein.',
      );
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current || isSaving) return;

    setErrorMsg('');
    setSuccessMsg('');
    setVendorError('');

    if (!selectedVendor) {
      const msg = isUr
        ? 'پہلے Vendor منتخب کریں یا "+ نیا Vendor" بنائیں۔ Vendor کے بغیر purchase save نہیں ہو سکتی۔'
        : 'Vendor select karna lazmi hai! List se select karein ya "+ Naya Vendor" banayein.';
      setVendorError(msg);
      setErrorMsg(msg);
      return;
    }

    const computedName =
      name.trim() || `${size} ${category} ${colour} ${shape}`.replace(/\s+/g, ' ').trim();
    if (!computedName) {
      setErrorMsg('Please enter valid Item Name or Specs.');
      return;
    }
    if (piecesNum <= 0 || weightGramsNum <= 0) {
      setErrorMsg(
        isUr
          ? 'پیس (Pieces) اور کل وزن (Total Weight Grams) دونوں لکھنا لازمی ہے (0 سے زیادہ).'
          : 'Pieces (Whole Lot) aur Total Weight (Grams) dono likhna lazmi hai (0 se zyada).',
      );
      return;
    }

    if (editingPurchase) {
      void executeUpdate(computedName, selectedVendor);
      return;
    }

    const match = findPurchaseMatchForItem(db.inventory, {
      name: computedName,
      batch: batch.trim(),
      supplier: selectedVendor.name,
      rateRmb: centNum,
    });

    if (match.exactMatch) {
      void executeSave({ computedName, vendor: selectedVendor, mergeTarget: match.exactMatch });
      return;
    }

    if (match.diffRateMatch) {
      setPendingDiffRate({
        existingItem: match.diffRateMatch,
        computedName,
        newRate: centNum,
      });
      return;
    }

    void executeSave({ computedName, vendor: selectedVendor, forceNewCode: true });
  };

  const handleCreateQuickVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingNewVendor) return;
    setNewVendorError('');
    const result = createQuickVendor(db.parties, {
      name: newVendorName,
      phone: newVendorPhone,
      city: newVendorCity,
      openingBalance: Number(newVendorOpening) || 0,
    });
    if (!result.ok || !result.vendor) {
      setNewVendorError(result.error || 'Vendor ka naam likhein.');
      return;
    }
    setSavingNewVendor(true);
    try {
      if (result.created && onAddVendor) {
        await onAddVendor(result.vendor);
      }
      setSelectedVendorId(result.vendor.id);
      setVendorError('');
      setShowNewVendorModal(false);
      setNewVendorName('');
      setNewVendorPhone('');
      setNewVendorCity('');
      setNewVendorOpening('0');
      setSuccessMsg(
        result.created
          ? `Naya Vendor "${result.vendor.name}" save ho gaya aur select ho gaya!`
          : `Vendor "${result.vendor.name}" pehle se list me hai, wohi select kar diya gaya.`,
      );
    } finally {
      setSavingNewVendor(false);
    }
  };

  const handleLinkLegacyPurchase = async (purchaseId: string) => {
    if (!onLinkPurchaseVendor || linkingPurchaseId) return;
    const chosenId = pendingLinkVendorByPurchase[purchaseId];
    const vendor = unifiedVendors.find((v) => v.id === chosenId);
    if (!vendor) {
      setErrorMsg('Pehle us purchase ke samne Vendor select karein.');
      return;
    }
    setLinkingPurchaseId(purchaseId);
    try {
      await onLinkPurchaseVendor(purchaseId, vendor);
      setPendingLinkVendorByPurchase((prev) => {
        const next = { ...prev };
        delete next[purchaseId];
        return next;
      });
      setSuccessMsg(`Purchase vendor "${vendor.name}" ke sath link ho gayi aur ledger update ho gaya!`);
    } finally {
      setLinkingPurchaseId(null);
    }
  };

  const handleConfirmDeletePurchase = async () => {
    if (!pendingDeletePurchase || !onDeletePurchase || deletingPurchaseId) return;
    const target = pendingDeletePurchase;
    setDeletingPurchaseId(target.id);
    try {
      await onDeletePurchase(target.id);
      if (editingPurchase?.id === target.id) {
        handleCancelEdit();
      }
      setPendingDeletePurchase(null);
      setSuccessMsg(
        `Purchase ${target.sku} (${target.name}) delete ho gayi aur vendor ledger balance wapas theek ho gaya.`,
      );
    } finally {
      setDeletingPurchaseId(null);
    }
  };

  const handleConfirmDeleteDuplicate = async () => {
    if (!pendingDeleteDup || !onDeleteDuplicateEntry || deletingDupId) return;
    const { group, entry } = pendingDeleteDup;
    setDeletingDupId(entry.id);
    try {
      await onDeleteDuplicateEntry({
        source: group.source,
        sku: entry.sku,
        purchaseId: group.source === 'purchase' ? entry.id : undefined,
        inventoryId: group.source === 'inventory' ? entry.id : undefined,
        itemName: group.itemName,
      });
      setPendingDeleteDup(null);
      setSuccessMsg(`Duplicate entry ${entry.sku} (${group.itemName}) delete ho gayi.`);
    } finally {
      setDeletingDupId(null);
    }
  };

  return (
    <div className="space-y-6">
      <form
        ref={formRef}
        onSubmit={handleSave}
        className={`rounded-xl border p-5 space-y-4 ${
          editingPurchase
            ? 'border-[#D4AF37] bg-[#13233F]'
            : 'border-[#243B61] bg-[#13233F]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              {editingPurchase
                ? `Edit Purchase — ${editingPurchase.sku}`
                : 'New Purchase Entry'}
            </h2>
            <p className="text-xs text-slate-400">
              {editingPurchase
                ? `Editing past purchase (${editingPurchase.date}). Pieces aur Weight dono save aur update honge.`
                : `Automatically assigns next SKU (${generateNextSku(db.inventory, { prefix: NA_GEMS_SKU_PREFIX, lastSkuNumber: db.masterData.lastSkuNumber })}) — agar wohi Item + Batch + Vendor + Rate pehle se hai to naya code nahi banta, pieces aur weight puranay code me judte hain.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {editingPurchase && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/50 bg-[#0A1628] px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 min-h-[40px]"
              >
                <X className="w-4 h-4" />
                Cancel Edit
              </button>
            )}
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
            {lastCreatedItem && !editingPurchase && (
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
            <div className="flex items-center gap-2">
              <select
                value={oneTp}
                onChange={(e) => setOneTp(e.target.value)}
                aria-label="1TP Type"
                className="w-24 shrink-0 rounded-lg border border-[#243B61] bg-[#0A1628] px-2 py-2 text-sm text-white min-h-[42px]"
              >
                {db.masterData.oneTps.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
              <input
                type="text"
                readOnly
                aria-label="1TP Auto Calculated"
                data-testid="purchase-1tp-auto-box"
                value={
                  hasOneTpWeight
                    ? formatOneTpWeight(oneTpWeightGrams)
                    : weightGramsNum > 0 && piecesNum <= 0
                    ? (isUr ? 'پیس لکھیں' : 'Enter Pcs')
                    : ''
                }
                placeholder={isUr ? 'خودکار 1TP وزن' : 'Auto 1TP (g)'}
                className="flex-1 min-w-0 rounded-lg border border-[#D4AF37]/40 bg-[#0A1628] px-3 py-2 text-sm font-mono-num font-bold text-[#D4AF37] placeholder-slate-500 min-h-[42px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Unit *</label>
            <select
              aria-label="Unit"
              value={normalizedUnit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            >
              {STANDARD_UNITS.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
            <p
              data-testid="purchase-rate-rule-badge"
              className={`mt-1 text-[11px] font-semibold ${
                isPcsUnit ? 'text-sky-300' : 'text-amber-300'
              }`}
            >
              Rate {purchaseCalc.rateBasisLabel} ({purchaseCalc.formulaLabel})
            </p>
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
              {isUr
                ? `سینٹ / ریٹ (RMB) — ${purchaseCalc.rateBasisLabel}`
                : `Cent / Rate (RMB) — ${purchaseCalc.rateBasisLabel}`}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={centRmb}
              onChange={(e) => setCentRmb(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
            <p className="mt-1 text-[10px] text-slate-400">
              {isPcsUnit
                ? 'Weight sirf record ke liye save hoga.'
                : 'Pieces sirf record ke liye save honge.'}
            </p>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'تعداد پیس (پورا لاٹ) *' : 'Pieces (Whole Lot) *'}
            </label>
            <input
              type="number"
              step="any"
              min="0.0001"
              value={pieces}
              onChange={(e) => setPieces(e.target.value)}
              placeholder="e.g. 10000"
              aria-label="Pieces (Whole Lot)"
              required
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'کل وزن (گرام میں) *' : 'Total Weight (Grams) *'}
            </label>
            <input
              type="number"
              step="any"
              min="0.0001"
              value={totalWeightGrams}
              onChange={(e) => setTotalWeightGrams(e.target.value)}
              placeholder="e.g. 500"
              aria-label="Total Weight (Grams)"
              required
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
            <SearchableVendorSelect
              id="purchase-vendor-select"
              label={isUr ? 'Vendor / سپلائر (لازمی)' : 'Vendor / Supplier'}
              vendors={unifiedVendors}
              selectedVendorId={selectedVendorId}
              required
              errorText={vendorError}
              placeholder={isUr ? 'Vendor منتخب کریں...' : 'Select Vendor (Lazmi)...'}
              searchPlaceholder={isUr ? 'Vendor کا نام یا فون تلاش کریں...' : 'Search vendor name / phone...'}
              addNewLabel={isUr ? 'نیا Vendor' : 'Naya Vendor'}
              onSelectVendor={(vendor) => {
                setSelectedVendorId(vendor?.id || '');
                setVendorError('');
              }}
              onOpenAddNew={() => {
                setNewVendorError('');
                setShowNewVendorModal(true);
              }}
            />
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

        <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono-num">
            <span>
              {isUr ? 'ریٹ اصول:' : 'Total Rule:'}{' '}
              <strong className={isPcsUnit ? 'text-sky-300' : 'text-amber-300'}>
                {purchaseCalc.formulaLabel} ({purchaseCalc.rateBasisLabel})
              </strong>
            </span>
            <span data-testid="purchase-total-rmb">
              {isUr ? 'خریداری ٹوٹل (RMB):' : 'Purchase Total (RMB):'}{' '}
              <strong className="text-emerald-300">
                {effectiveQty > 0 && centNum > 0 ? formatRmbAmount(amountRmb) : '—'}
              </strong>
            </span>
            <span data-testid="purchase-stock-add">
              {isUr ? 'اسٹاک میں شامل:' : 'Stock Add:'}{' '}
              <strong className="text-white">
                {piecesNum > 0 ? `${piecesNum} Pcs` : '—'} •{' '}
                {weightGramsNum > 0 ? `${weightGramsNum} g` : '—'}
              </strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono-num pt-1 border-t border-[#243B61]/60">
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
        </div>

        {errorMsg && (
          <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2" role="alert">
            {errorMsg}
          </p>
        )}

        {successMsg && (
          <p className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 rounded-lg px-3 py-2" role="status">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={isSaving}
            aria-busy={isSaving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60 disabled:cursor-not-allowed min-h-[44px]"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : editingPurchase ? (
              <>
                <Edit3 className="w-4 h-4" />
                Update Purchase ({editingPurchase.sku})
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                Save Purchase &amp; Add to Inventory
              </>
            )}
          </button>
          {editingPurchase && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="inline-flex items-center gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2.5 text-sm font-semibold text-slate-300 hover:border-[#D4AF37] min-h-[44px]"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      {/* Read-Only Duplicate Audit Scanner (NEVER auto-deletes) */}
      <div
        className={`rounded-xl border p-4 space-y-3 ${
          duplicateGroups.length > 0
            ? 'border-amber-500/50 bg-amber-950/25'
            : 'border-emerald-500/30 bg-emerald-950/15'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {duplicateGroups.length > 0 ? (
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            )}
            <h3 className={`text-sm font-bold ${duplicateGroups.length > 0 ? 'text-amber-200' : 'text-emerald-200'}`}>
              {duplicateGroups.length > 0
                ? `Duplicate Audit: ${duplicateGroups.length} group(s) mile hain (khud delete nahi kiye gaye)`
                : 'Duplicate Audit: Koi duplicate entry nahi mili (same Name + Date + Qty + Rate)'}
            </h3>
          </div>
          {duplicateGroups.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDuplicatesPanel((v) => !v)}
              className="rounded-lg border border-amber-400/40 bg-[#0A1628] px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/30"
            >
              {showDuplicatesPanel ? 'Hide List' : 'Show List'}
            </button>
          )}
        </div>

        {duplicateGroups.length > 0 && showDuplicatesPanel && (
          <div className="space-y-2 max-h-[45vh] overflow-auto pr-1">
            {duplicateGroups.map((group) => (
              <div
                key={group.key}
                className="rounded-lg border border-amber-500/30 bg-[#0A1628] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-white">{group.itemName}</span>
                    <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 uppercase">
                      {group.source}
                    </span>
                  </div>
                  <div className="font-mono-num text-[11px] text-slate-300">
                    Date: <strong className="text-white">{group.date}</strong> • Qty:{' '}
                    <strong className="text-white">
                      {group.qty} {normalizeUnitLabel(group.unit)}
                    </strong>{' '}
                    • Rate: <strong className="text-[#D4AF37]">{group.rateRmb} RMB</strong>
                  </div>
                </div>
                <div className="space-y-1">
                  {group.entries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#243B61] bg-[#13233F]/60 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-slate-200">
                        <strong className="text-[#D4AF37]">{entry.sku}</strong>
                        <span>Batch: {entry.batch || '—'}</span>
                        <span>Vendor: {entry.vendor || '—'}</span>
                        <span>Paid: {formatPKR(entry.paidAmount)}</span>
                        <span>RMB: {entry.amountRmb.toFixed(2)}</span>
                      </div>
                      {isOwner && onDeleteDuplicateEntry && (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteDup({ group, entry })}
                          className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-950/50 px-2 py-1 text-[10px] font-bold text-red-300 hover:bg-red-900/60"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete {entry.sku}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Unlinked Legacy Purchases (NEVER auto-assigned to a random vendor) */}
      {legacyPartition.unlinkedPurchases.length > 0 && (
        <div className="rounded-xl border border-amber-500/50 bg-amber-950/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-amber-300 shrink-0" />
              <h3 className="text-sm font-bold text-amber-200">
                Bina Vendor Wali Purani Purchases ({legacyPartition.unlinkedPurchases.length}) — Vendor Link Karein
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowUnlinkedPanel((v) => !v)}
              className="rounded-lg border border-amber-400/40 bg-[#0A1628] px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/30 cursor-pointer"
            >
              {showUnlinkedPanel ? 'Hide List' : 'Show List'}
            </button>
          </div>
          <p className="text-[11px] text-amber-100/80">
            Ye purani purchases kisi verified Vendor se link nahi hain. System ne in ko khud kisi vendor ke khaatay me nahi dala — har line ke samne sahi Vendor select kar ke <strong>Link Karo</strong> dabayein.
          </p>
          {showUnlinkedPanel && (
            <div className="space-y-2 max-h-[42vh] overflow-auto pr-1">
              {legacyPartition.unlinkedPurchases.map((p) => {
                const chosenVendorId = pendingLinkVendorByPurchase[p.id] || '';
                const isLinking = linkingPurchaseId === p.id;
                return (
                  <div
                    key={p.id}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-[#0A1628] p-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num font-bold text-[#D4AF37]">{p.sku}</span>
                        <span className="font-semibold text-white truncate">{p.name}</span>
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                          {p.date}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 font-mono-num flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>Purana naam: <strong className="text-slate-100">{p.supplier || '(khali)'}</strong></span>
                        <span>PKR: <strong className="text-white">{formatPKR(p.totalCostPkr)}</strong></span>
                        <span>Paid: <strong className="text-emerald-300">{formatPKR(p.paidAmount)}</strong></span>
                      </div>
                    </div>
                    {canEdit && onLinkPurchaseVendor ? (
                      <div className="flex items-center gap-2 md:w-[320px] shrink-0">
                        <div className="flex-1 min-w-0">
                          <SearchableVendorSelect
                            id={`link-vendor-${p.id}`}
                            vendors={unifiedVendors}
                            selectedVendorId={chosenVendorId}
                            compact
                            placeholder="Vendor chunein..."
                            onSelectVendor={(vendor) =>
                              setPendingLinkVendorByPurchase((prev) => ({
                                ...prev,
                                [p.id]: vendor?.id || '',
                              }))
                            }
                            onOpenAddNew={() => {
                              setNewVendorError('');
                              setShowNewVendorModal(true);
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!chosenVendorId || isLinking}
                          onClick={() => void handleLinkLegacyPurchase(p.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-[11px] font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-50 shrink-0 min-h-[34px] cursor-pointer"
                        >
                          {isLinking ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Link2 className="w-3.5 h-3.5" />
                          )}
                          Link Karo
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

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
        <div className="max-h-[60vh] overflow-auto rounded-lg border border-[#243B61]/70">
          <table className="w-full text-[11px] text-left border-collapse min-w-[1000px]">
            <thead className="sticky top-0 z-10 bg-[#0A1628] shadow-md">
              <tr className="border-b-2 border-[#D4AF37]/40 bg-[#0A1628] text-[#D4AF37]">
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Date</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Code</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Item</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Category / Sub-Category</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Vendor</th>
                <th className="py-2 px-2 bg-[#0A1628] text-right whitespace-nowrap">Pieces</th>
                <th className="py-2 px-2 bg-[#0A1628] text-right whitespace-nowrap">Weight (g)</th>
                <th className="py-2 px-2 bg-[#0A1628] text-center whitespace-nowrap">Unit</th>
                <th className="py-2 px-2 bg-[#0A1628] text-right whitespace-nowrap">{isUr ? 'ٹوٹل (RMB / لاگت)' : 'Total (RMB / Cost)'}</th>
                <th className="py-2 px-2 bg-[#0A1628] text-right whitespace-nowrap">Paid</th>
                <th className="py-2 px-2 bg-[#0A1628] text-center whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-6 text-center text-slate-400">
                    No purchases match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredPurchases.map((p) => {
                  const unitLabel = normalizeUnitLabel(p.unit);
                  const displayPieces =
                    p.pieces !== undefined && p.pieces !== null
                      ? p.pieces
                      : unitLabel === 'Pcs'
                      ? p.qty
                      : null;
                  const displayWeight =
                    p.totalWeightGrams !== undefined && p.totalWeightGrams !== null
                      ? p.totalWeightGrams
                      : unitLabel === 'Gram'
                      ? p.qty
                      : null;
                  const fallbackAmountRmb =
                    unitLabel === 'Pcs'
                      ? (displayPieces ?? p.qty) * (p.centRmb || 0)
                      : (displayWeight ?? p.qty) * (p.centRmb || 0);
                  const rowAmountRmb =
                    p.amountRmb !== undefined && p.amountRmb !== null
                      ? p.amountRmb
                      : Number(fallbackAmountRmb.toFixed(4));
                  const isEditingThis = editingPurchase?.id === p.id;
                  return (
                    <tr
                      key={p.id}
                      className={`border-b border-[#243B61]/60 hover:bg-[#0A1628]/60 ${
                        isEditingThis ? 'bg-[#D4AF37]/10' : ''
                      }`}
                    >
                      <td className="py-1.5 px-2 font-mono-num whitespace-nowrap">{p.date}</td>
                      <td className="py-1.5 px-2 font-mono-num text-[#D4AF37] font-semibold whitespace-nowrap">{p.sku}</td>
                      <td className="py-1.5 px-2 text-white max-w-[260px] break-words">
                        <div>{p.name}</div>
                        {p.totalWeightGrams && p.pieces && p.totalWeightGrams > 0 && p.pieces > 0 ? (
                          <div className="text-[10px] font-mono-num text-[#D4AF37]">
                            1TP: {formatOneTpWeight(calcOneTpWeightGrams(p.totalWeightGrams, p.pieces))}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">
                        {formatCategoryWithSub(p.category, p.subCategory)}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className={unlinkedPurchaseIds.has(p.id) ? 'text-amber-300 font-semibold' : 'text-slate-100'}>
                            {p.supplier || '(Unlinked)'}
                          </span>
                          {unlinkedPurchaseIds.has(p.id) && (
                            <span className="rounded bg-amber-500/20 border border-amber-400/40 px-1 py-0.5 text-[9px] font-bold text-amber-200">
                              Unlinked
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono-num text-sky-300 whitespace-nowrap">
                        {displayPieces !== null ? displayPieces.toLocaleString('en-US') : '—'}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono-num text-amber-300 whitespace-nowrap">
                        {displayWeight !== null ? `${displayWeight.toLocaleString('en-US')} g` : '—'}
                      </td>
                      <td className="py-1.5 px-2 text-center whitespace-nowrap">
                        <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getUnitBadgeClasses(unitLabel)}`}>
                          {unitLabel}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono-num text-white whitespace-nowrap">
                        {p.currency === 'RMB' || rowAmountRmb > 0
                          ? formatRmbAmount(rowAmountRmb)
                          : p.costPerGramPkr
                          ? formatPKR(p.totalCostPkr)
                          : '—'}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono-num whitespace-nowrap">{formatPKR(p.paidAmount)}</td>
                      <td className="py-1.5 px-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canEdit && onUpdatePurchase ? (
                            <button
                              type="button"
                              aria-label={`Edit purchase ${p.sku}`}
                              onClick={() => handleStartEditPurchase(p)}
                              className="inline-flex items-center gap-1 rounded border border-[#D4AF37]/60 px-2 py-1 text-[10px] font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              Edit
                            </button>
                          ) : null}
                          {canDelete && onDeletePurchase ? (
                            <button
                              type="button"
                              aria-label={`Delete purchase ${p.sku}`}
                              onClick={() => setPendingDeletePurchase(p)}
                              className="inline-flex items-center gap-1 rounded border border-red-500/50 px-2 py-1 text-[10px] font-bold text-red-300 hover:bg-red-900/50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          ) : null}
                          {!((canEdit && onUpdatePurchase) || (canDelete && onDeletePurchase)) && (
                            <span className="text-slate-500">—</span>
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

      {/* Different Rate Confirmation Modal */}
      {pendingDiffRate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="diff-rate-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D4AF37]/60 bg-[#13233F] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-[#D4AF37] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 id="diff-rate-title" className="text-base font-bold text-white">
                  Ye item {pendingDiffRate.existingItem.sku} par pehle se hai, rate alag hai, naya code banaun?
                </h3>
                <p className="text-xs text-slate-300">
                  <strong>{pendingDiffRate.existingItem.name}</strong>
                  {pendingDiffRate.existingItem.batch ? ` • Batch: ${pendingDiffRate.existingItem.batch}` : ''}
                  {pendingDiffRate.existingItem.supplier ? ` • Vendor: ${pendingDiffRate.existingItem.supplier}` : ''}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono-num text-xs">
                  <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
                    <div className="text-[10px] text-slate-400">Purana Rate ({pendingDiffRate.existingItem.sku})</div>
                    <div className="font-bold text-white">{pendingDiffRate.existingItem.centRmb} RMB</div>
                  </div>
                  <div className="rounded-lg border border-[#D4AF37]/40 bg-[#0A1628] p-2">
                    <div className="text-[10px] text-slate-400">Naya Rate</div>
                    <div className="font-bold text-[#D4AF37]">{pendingDiffRate.newRate} RMB</div>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setPendingDiffRate(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
              >
                Nahi, Cancel Karo
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  const payload = pendingDiffRate;
                  setPendingDiffRate(null);
                  if (selectedVendor) {
                    void executeSave({
                      computedName: payload.computedName,
                      vendor: selectedVendor,
                      forceNewCode: true,
                    });
                  }
                }}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e]"
              >
                Haan, Naya Code Banao
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-Add Naya Vendor Modal (Unified db.parties list) */}
      {showNewVendorModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-vendor-title"
        >
          <form
            onSubmit={(e) => void handleCreateQuickVendor(e)}
            className="w-full max-w-md rounded-xl border border-[#D4AF37]/60 bg-[#13233F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id="quick-vendor-title" className="text-base font-bold text-white inline-flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#D4AF37]" />
                {isUr ? 'نیا Vendor بنائیں' : 'Naya Vendor Banayein'}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewVendorModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-slate-300">
              Ye vendor seedha unified Vendor / Supplier list me save hoga aur foran is purchase ke liye select ho jayega.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Vendor Name *</label>
                <input
                  type="text"
                  value={newVendorName}
                  onChange={(e) => setNewVendorName(e.target.value)}
                  placeholder="e.g. Rehman Gems Lahore"
                  autoFocus
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Phone</label>
                  <input
                    type="text"
                    value={newVendorPhone}
                    onChange={(e) => setNewVendorPhone(e.target.value)}
                    placeholder="03xx-xxxxxxx"
                    className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    value={newVendorCity}
                    onChange={(e) => setNewVendorCity(e.target.value)}
                    placeholder="e.g. Lahore"
                    className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Opening Balance (PKR)</label>
                <input
                  type="number"
                  value={newVendorOpening}
                  onChange={(e) => setNewVendorOpening(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
                />
              </div>
            </div>
            {newVendorError && (
              <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2">
                {newVendorError}
              </p>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={savingNewVendor}
                onClick={() => setShowNewVendorModal(false)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingNewVendor}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60"
              >
                {savingNewVendor ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Save &amp; Select Vendor
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Purchase Modal */}
      {pendingDeletePurchase && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/50 bg-[#13233F] p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">
              Purchase {pendingDeletePurchase.sku} delete karein?
            </h3>
            <p className="text-xs text-slate-300">
              <strong>{pendingDeletePurchase.name}</strong> ({pendingDeletePurchase.date}, Vendor:{' '}
              {pendingDeletePurchase.supplier || '—'}, {formatPKR(pendingDeletePurchase.totalCostPkr)})
              delete hone par vendor ke ledger se ye entry hat jayegi, balance wapas theek ho jayega, aur linked stock kam ho jayega.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(deletingPurchaseId)}
                onClick={() => setPendingDeletePurchase(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingPurchaseId)}
                onClick={() => void handleConfirmDeletePurchase()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {deletingPurchaseId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Delete Purchase
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Delete Confirmation for Duplicate Audit Entry */}
      {pendingDeleteDup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/50 bg-[#13233F] p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">
              Delete duplicate {pendingDeleteDup.entry.sku}?
            </h3>
            <p className="text-xs text-slate-300">
              <strong>{pendingDeleteDup.group.itemName}</strong> ({pendingDeleteDup.entry.date}, Qty{' '}
              {pendingDeleteDup.entry.qty}, Rate {pendingDeleteDup.entry.rateRmb} RMB) ko delete karna hai?
              Doosri entry safe rahegi.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(deletingDupId)}
                onClick={() => setPendingDeleteDup(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingDupId)}
                onClick={() => void handleConfirmDeleteDuplicate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {deletingDupId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
