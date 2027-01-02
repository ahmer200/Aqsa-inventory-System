import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ABMSDatabase,
  InventoryItem,
  MakingRateMode,
  PaymentMethod,
  ProductionOrder,
  ProductionStatus,
  UserAccount,
} from '../types/abms';
import { formatPKR } from '../utils/calculations';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import { getUnitBadgeClasses, normalizeUnitLabel } from '../utils/naGemsInventoryCleanup';
import {
  computeKarigarLedgers,
  computeProductionSummary,
  computeReceiveCostPreview,
  formatMakingRateLabel,
  getDefaultStockRatePkr,
  isDanaItem,
  PRODUCTION_MAZ_PRESETS,
  roundMoney,
  type CreateProductionOrderParams,
  type EditProductionOrderParams,
  type IssueMaterialInput,
  type ReceiveProductionParams,
} from '../utils/production';

interface ProductionScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onCreateOrder: (params: CreateProductionOrderParams) => Promise<void> | void;
  onReceiveOrder: (params: ReceiveProductionParams) => Promise<void> | void;
  onEditOrder: (params: EditProductionOrderParams) => Promise<void> | void;
  onDeleteOrder: (orderId: string) => Promise<void> | void;
  onAddLoss?: (params: {
    orderId: string;
    date?: string;
    kind: 'lost' | 'damage';
    pieces: number;
    weightGrams: number;
    lossAmountPkr?: number;
    reason: string;
  }) => Promise<void> | void;
  onDeleteLoss?: (orderId: string, lossId: string) => Promise<void> | void;
  onDeleteReceive?: (orderId: string, receiveId: string) => Promise<void> | void;
  onUpdateMakingRate?: (params: {
    orderId: string;
    rateMode: MakingRateMode;
    rateValue: number;
    date?: string;
    note?: string;
  }) => Promise<void> | void;
  onPayKarigar: (params: {
    karigarId: string;
    karigarName: string;
    amount: number;
    method: PaymentMethod;
    date?: string;
    note?: string;
  }) => Promise<void> | void;
}

interface DraftMaterialRow {
  rowId: string;
  itemId: string;
  issuedQty: string;
  ratePerUnit: string;
  isDana: boolean;
}

function makeDraftRow(rowId?: string): DraftMaterialRow {
  return {
    rowId: rowId || `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    itemId: '',
    issuedQty: '',
    ratePerUnit: '',
    isDana: false,
  };
}

export const ProductionScreen: React.FC<ProductionScreenProps> = ({
  db,
  currentUser,
  onCreateOrder,
  onReceiveOrder,
  onEditOrder,
  onDeleteOrder,
  onAddLoss,
  onDeleteLoss,
  onDeleteReceive,
  onUpdateMakingRate,
  onPayKarigar,
}) => {
  const isOwner = currentUser.role === 'Owner';
  const [activeTab, setActiveTab] = useState<'orders' | 'karigar'>('orders');
  const [statusFilter, setStatusFilter] = useState<'All' | ProductionStatus>('All');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modal states
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState<ProductionOrder | null>(null);
  const [receivingOrder, setReceivingOrder] = useState<ProductionOrder | null>(null);
  const [lossOrder, setLossOrder] = useState<ProductionOrder | null>(null);
  const [rateOrder, setRateOrder] = useState<ProductionOrder | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<ProductionOrder | null>(null);
  const [payingKarigar, setPayingKarigar] = useState<{ id: string; name: string; due: number } | null>(null);
  const [expandedKarigarId, setExpandedKarigarId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  // Busy locks
  const busyRef = useRef(false);
  const [isBusy, setIsBusy] = useState(false);

  // Issue / New Production form state
  const [issueDate, setIssueDate] = useState(formatDateDDMMYYYY());
  const [issueKarigarSelect, setIssueKarigarSelect] = useState('__NEW__');
  const [issueKarigarName, setIssueKarigarName] = useState('');
  const [issueKarigarPhone, setIssueKarigarPhone] = useState('');
  const [issueDesignName, setIssueDesignName] = useState('');
  const [issueBatch, setIssueBatch] = useState('');
  const [issuePieces, setIssuePieces] = useState('');
  const [issueWeightGrams, setIssueWeightGrams] = useState('');
  const [issueMakingMode, setIssueMakingMode] = useState<MakingRateMode>('per_piece');
  const [issueMakingRate, setIssueMakingRate] = useState('100');
  const [issueNotes, setIssueNotes] = useState('');
  const [issueRows, setIssueRows] = useState<DraftMaterialRow[]>([makeDraftRow('row_init')]);
  const [issueItemSearch, setIssueItemSearch] = useState('');
  const [issueErr, setIssueErr] = useState('');

  // Edit Production form state
  const [editDate, setEditDate] = useState('');
  const [editKarigarName, setEditKarigarName] = useState('');
  const [editDesignName, setEditDesignName] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState<ProductionStatus>('Pending');
  const [editLineQtys, setEditLineQtys] = useState<Record<string, string>>({});
  const [editErr, setEditErr] = useState('');

  // Receive Ring form state
  const [rcvDate, setRcvDate] = useState(formatDateDDMMYYYY());
  const [rcvRings, setRcvRings] = useState('');
  const [rcvWeightGrams, setRcvWeightGrams] = useState('');
  const [rcvMakingMode, setRcvMakingMode] = useState<MakingRateMode>('per_piece');
  const [rcvMazdori, setRcvMazdori] = useState('100');
  const [rcvDanaPerRing, setRcvDanaPerRing] = useState('1');
  const [rcvDanaRateOverride, setRcvDanaRateOverride] = useState('');
  const [rcvReturned, setRcvReturned] = useState<Record<string, string>>({});
  const [rcvWastage, setRcvWastage] = useState<Record<string, string>>({});
  const [rcvKeepPending, setRcvKeepPending] = useState(false);
  const [rcvNotes, setRcvNotes] = useState('');
  const [rcvErr, setRcvErr] = useState('');

  // Lost / Damage form state
  const [lossDate, setLossDate] = useState(formatDateDDMMYYYY());
  const [lossKind, setLossKind] = useState<'lost' | 'damage'>('lost');
  const [lossPieces, setLossPieces] = useState('');
  const [lossWeightGrams, setLossWeightGrams] = useState('');
  const [lossAmountPkr, setLossAmountPkr] = useState('0');
  const [lossReason, setLossReason] = useState('');
  const [lossErr, setLossErr] = useState('');

  // Making Rate Update form state
  const [rateModeInput, setRateModeInput] = useState<MakingRateMode>('per_piece');
  const [rateValueInput, setRateValueInput] = useState('');
  const [rateNoteInput, setRateNoteInput] = useState('');
  const [rateErr, setRateErr] = useState('');

  // Karigar payment form state
  const [payDate, setPayDate] = useState(formatDateDDMMYYYY());
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payNote, setPayNote] = useState('');
  const [payErr, setPayErr] = useState('');

  const orders = db.productionOrders || [];
  const karigars = db.karigars || [];
  const karigarPayments = db.karigarPayments || [];

  const karigarLedgers = useMemo(
    () => computeKarigarLedgers(karigars, orders, karigarPayments),
    [karigars, orders, karigarPayments],
  );

  const inventoryById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const it of db.inventory) map.set(it.id, it);
    return map;
  }, [db.inventory]);

  const sortedInventory = useMemo(
    () =>
      db.inventory
        .slice()
        .sort((a, b) => a.sku.localeCompare(b.sku, undefined, { numeric: true })),
    [db.inventory],
  );

  const filteredIssueInventory = useMemo(() => {
    const q = issueItemSearch.trim().toLowerCase();
    if (!q) return sortedInventory;
    return sortedInventory.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        (it.oldSku || '').toLowerCase().includes(q) ||
        (it.batch || '').toLowerCase().includes(q) ||
        (it.category || '').toLowerCase().includes(q) ||
        (it.colour || '').toLowerCase().includes(q),
    );
  }, [sortedInventory, issueItemSearch]);

  const counts = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'Pending').length;
    const completed = orders.filter((o) => o.status === 'Completed').length;
    return { all: orders.length, pending, completed };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.prodNo.toLowerCase().includes(q) ||
        o.karigarName.toLowerCase().includes(q) ||
        o.ringDesignName.toLowerCase().includes(q) ||
        o.outputBatch.toLowerCase().includes(q) ||
        o.materials.some((m) => m.name.toLowerCase().includes(q) || m.sku.toLowerCase().includes(q))
      );
    });
  }, [orders, statusFilter, search]);

  const filteredLedgers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return karigarLedgers;
    return karigarLedgers.filter(
      (l) =>
        l.karigar.name.toLowerCase().includes(q) ||
        (l.karigar.phone || '').toLowerCase().includes(q),
    );
  }, [karigarLedgers, search]);

  const openIssueModal = () => {
    setIssueErr('');
    setIssueDate(formatDateDDMMYYYY());
    if (karigars.length > 0) {
      setIssueKarigarSelect(karigars[0].id);
      setIssueKarigarName(karigars[0].name);
    } else {
      setIssueKarigarSelect('__NEW__');
      setIssueKarigarName('');
    }
    setIssueKarigarPhone('');
    setIssueDesignName('');
    setIssueBatch('');
    setIssuePieces('');
    setIssueWeightGrams('');
    setIssueMakingMode('per_piece');
    setIssueMakingRate('100');
    setIssueNotes('');
    setIssueItemSearch('');
    setIssueRows([makeDraftRow()]);
    setShowIssueModal(true);
  };

  const openReceiveModal = (order: ProductionOrder) => {
    setRcvErr('');
    setReceivingOrder(order);
    setRcvDate(formatDateDDMMYYYY());
    setRcvRings('');
    setRcvWeightGrams('');
    const mode = order.makingRateMode || 'per_piece';
    setRcvMakingMode(mode);
    setRcvMazdori(
      order.makingRateValue !== undefined && order.makingRateValue > 0
        ? String(order.makingRateValue)
        : order.lastMazdoriPerRing > 0
        ? String(order.lastMazdoriPerRing)
        : '100',
    );
    setRcvDanaPerRing('1');
    const danaLine = order.materials.find((m) => m.isDana);
    setRcvDanaRateOverride(danaLine ? String(danaLine.ratePerUnit) : '');
    const initRet: Record<string, string> = {};
    const initWst: Record<string, string> = {};
    for (const m of order.materials) {
      initRet[m.id] = '0';
      initWst[m.id] = '0';
    }
    setRcvReturned(initRet);
    setRcvWastage(initWst);
    setRcvKeepPending(false);
    setRcvNotes('');
  };

  const openLossModal = (order: ProductionOrder) => {
    setLossErr('');
    setLossOrder(order);
    setLossDate(formatDateDDMMYYYY());
    setLossKind('lost');
    setLossPieces('');
    setLossWeightGrams('');
    setLossAmountPkr('0');
    setLossReason('');
  };

  const openRateModal = (order: ProductionOrder) => {
    setRateErr('');
    setRateOrder(order);
    setRateModeInput(order.makingRateMode || 'per_piece');
    setRateValueInput(
      order.makingRateValue !== undefined && order.makingRateValue > 0
        ? String(order.makingRateValue)
        : order.lastMazdoriPerRing > 0
        ? String(order.lastMazdoriPerRing)
        : '100',
    );
    setRateNoteInput('');
  };

  const openEditModal = (order: ProductionOrder) => {
    setEditErr('');
    setEditingOrder(order);
    setEditDate(order.date);
    setEditKarigarName(order.karigarName);
    setEditDesignName(order.ringDesignName);
    setEditNotes(order.notes || '');
    setEditStatus(order.status);
    const qtys: Record<string, string> = {};
    for (const m of order.materials) {
      qtys[m.id] = String(m.issuedQty);
    }
    setEditLineQtys(qtys);
  };

  const openPayModal = (karigarId: string, karigarName: string, due: number) => {
    setPayErr('');
    setPayingKarigar({ id: karigarId, name: karigarName, due });
    setPayDate(formatDateDDMMYYYY());
    setPayAmount(due > 0 ? String(due) : '');
    setPayMethod('Cash');
    setPayNote('');
  };

  // Live Receive Cost Preview
  const rcvPreview = useMemo(() => {
    if (!receivingOrder) return null;
    const retNums: Record<string, number> = {};
    const wstNums: Record<string, number> = {};
    for (const m of receivingOrder.materials) {
      retNums[m.id] = Number(rcvReturned[m.id]) || 0;
      wstNums[m.id] = Number(rcvWastage[m.id]) || 0;
    }
    const overrideNum =
      rcvDanaRateOverride.trim() !== '' ? Math.max(0, Number(rcvDanaRateOverride) || 0) : undefined;
    return computeReceiveCostPreview(receivingOrder, {
      ringsProduced: Number(rcvRings) || 0,
      receivedWeightGrams: rcvWeightGrams.trim() !== '' ? Number(rcvWeightGrams) || 0 : undefined,
      mazdoriPerRing: Number(rcvMazdori) || 0,
      makingRateMode: rcvMakingMode,
      makingRateValue: Number(rcvMazdori) || 0,
      danaPerRing: Number(rcvDanaPerRing) || 0,
      danaRateOverride: overrideNum,
      returnedByLine: retNums,
      wastageByLine: wstNums,
    });
  }, [receivingOrder, rcvRings, rcvWeightGrams, rcvMakingMode, rcvMazdori, rcvDanaPerRing, rcvDanaRateOverride, rcvReturned, rcvWastage]);

  const handleSelectIssueItem = (rowId: string, itemId: string) => {
    const it = inventoryById.get(itemId);
    const defaultRate = it ? getDefaultStockRatePkr(it, db.settings.rmbRate) : 0;
    const dana = it ? isDanaItem(it) : false;
    setIssueRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              itemId,
              ratePerUnit: it ? String(defaultRate) : '',
              isDana: dana,
            }
          : r,
      ),
    );
  };

  const handleSubmitIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;
    setIssueErr('');

    const resolvedName =
      issueKarigarSelect === '__NEW__'
        ? issueKarigarName.trim()
        : karigars.find((k) => k.id === issueKarigarSelect)?.name || issueKarigarName.trim();

    const materials: IssueMaterialInput[] = issueRows
      .filter((r) => r.itemId)
      .map((r) => ({
        itemId: r.itemId,
        issuedQty: Number(r.issuedQty) || 0,
        ratePerUnit: Number(r.ratePerUnit) || 0,
        isDana: r.isDana,
      }));

    if (!resolvedName) {
      setIssueErr('Please select a Worker or add a new Worker.');
      return;
    }
    if (!issueDesignName.trim()) {
      setIssueErr('Ring ka naam / design likhein.');
      return;
    }
    if (materials.length === 0) {
      setIssueErr('Kam az kam ek maal (item) select karein.');
      return;
    }

    const issuedPcsNum = Number(issuePieces) || 0;
    const issuedWtNum = Number(issueWeightGrams) || 0;
    const makingValNum = Number(issueMakingRate) || 0;
    if (issuedPcsNum <= 0) {
      setIssueErr('Pieces likhna zaroori hai (0 se zyada).');
      return;
    }
    if (issuedWtNum <= 0) {
      setIssueErr('Total Weight (Gram) likhna zaroori hai (0 se zyada).');
      return;
    }
    if (makingValNum <= 0) {
      setIssueErr('Please enter Worker making rate.');
      return;
    }

    busyRef.current = true;
    setIsBusy(true);
    try {
      await onCreateOrder({
        date: issueDate.trim() || formatDateDDMMYYYY(),
        karigarId: issueKarigarSelect !== '__NEW__' ? issueKarigarSelect : undefined,
        karigarName: resolvedName,
        karigarPhone: issueKarigarSelect === '__NEW__' ? issueKarigarPhone.trim() : undefined,
        ringDesignName: issueDesignName.trim(),
        batch: issueBatch.trim() || undefined,
        issuedPieces: issuedPcsNum,
        issuedWeightGrams: issuedWtNum,
        makingRateMode: issueMakingMode,
        makingRateValue: makingValNum,
        materials,
        notes: issueNotes.trim(),
      });
      setShowIssueModal(false);
      setFeedback({
        type: 'ok',
        text: `Material Issue saved! ${issuedPcsNum} Pcs / ${issuedWtNum}g issued to Worker "${resolvedName}" (not recorded as sale).`,
      });
    } catch (err) {
      setIssueErr(err instanceof Error ? err.message : 'Production save nahi ho saki.');
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const handleSubmitReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivingOrder || busyRef.current) return;
    setRcvErr('');
    if (!rcvPreview || !rcvPreview.valid) {
      setRcvErr(rcvPreview?.error || 'Sahi details dalain.');
      return;
    }

    const retNums: Record<string, number> = {};
    const wstNums: Record<string, number> = {};
    for (const m of receivingOrder.materials) {
      retNums[m.id] = Number(rcvReturned[m.id]) || 0;
      wstNums[m.id] = Number(rcvWastage[m.id]) || 0;
    }
    const overrideNum =
      rcvDanaRateOverride.trim() !== '' ? Math.max(0, Number(rcvDanaRateOverride) || 0) : undefined;

    busyRef.current = true;
    setIsBusy(true);
    try {
      await onReceiveOrder({
        orderId: receivingOrder.id,
        date: rcvDate.trim() || formatDateDDMMYYYY(),
        ringsProduced: Number(rcvRings) || 0,
        receivedWeightGrams: rcvWeightGrams.trim() !== '' ? Number(rcvWeightGrams) || 0 : undefined,
        mazdoriPerRing: Number(rcvMazdori) || 0,
        makingRateMode: rcvMakingMode,
        makingRateValue: Number(rcvMazdori) || 0,
        danaPerRing: Number(rcvDanaPerRing) || 0,
        danaRateOverride: overrideNum,
        returnedByLine: retNums,
        wastageByLine: wstNums,
        keepPending: rcvKeepPending,
        notes: rcvNotes.trim(),
      });
      setFeedback({
        type: 'ok',
        text: `${rcvPreview.ringsProduced} Pcs${rcvWeightGrams ? ` / ${rcvWeightGrams}g` : ''} "${receivingOrder.ringDesignName}" inventory me add ho gayi! Ek ring cost: Rs ${rcvPreview.costPerRingPkr}. Making: Rs ${rcvPreview.mazdoriTotalPkr}.`,
      });
      setReceivingOrder(null);
    } catch (err) {
      setRcvErr(err instanceof Error ? err.message : 'Ring receive save nahi ho saki.');
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const handleSubmitLoss = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lossOrder || !onAddLoss || busyRef.current) return;
    setLossErr('');
    busyRef.current = true;
    setIsBusy(true);
    try {
      await onAddLoss({
        orderId: lossOrder.id,
        date: lossDate.trim() || formatDateDDMMYYYY(),
        kind: lossKind,
        pieces: Number(lossPieces) || 0,
        weightGrams: Number(lossWeightGrams) || 0,
        lossAmountPkr: Number(lossAmountPkr) || 0,
        reason: lossReason.trim(),
      });
      setFeedback({
        type: 'ok',
        text: `${lossKind === 'lost' ? 'Lost' : 'Damage'} entry save ho gayi. Stock me add nahi hui, cost recalculate ho gayi.`,
      });
      setLossOrder(null);
    } catch (err) {
      setLossErr(err instanceof Error ? err.message : 'Lost/Damage entry save nahi hui.');
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const handleSubmitRateUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rateOrder || !onUpdateMakingRate || busyRef.current) return;
    setRateErr('');
    busyRef.current = true;
    setIsBusy(true);
    try {
      await onUpdateMakingRate({
        orderId: rateOrder.id,
        rateMode: rateModeInput,
        rateValue: Number(rateValueInput) || 0,
        note: rateNoteInput.trim() || undefined,
      });
      setFeedback({
        type: 'ok',
        text: `${rateOrder.prodNo} making rate update ho gaya (purana rate history me mehfooz hai).`,
      });
      setRateOrder(null);
    } catch (err) {
      setRateErr(err instanceof Error ? err.message : 'Rate update nahi hua.');
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder || busyRef.current) return;
    setEditErr('');
    const updatedLineQtys: Record<string, number> = {};
    for (const m of editingOrder.materials) {
      updatedLineQtys[m.id] = Number(editLineQtys[m.id]) || 0;
    }
    busyRef.current = true;
    setIsBusy(true);
    try {
      await onEditOrder({
        orderId: editingOrder.id,
        date: editDate.trim() || editingOrder.date,
        karigarName: editKarigarName.trim() || editingOrder.karigarName,
        ringDesignName: editDesignName.trim() || editingOrder.ringDesignName,
        notes: editNotes.trim(),
        status: editStatus,
        updatedLineQtys,
      });
      setEditingOrder(null);
      setFeedback({ type: 'ok', text: `Production ${editingOrder.prodNo} update ho gayi.` });
    } catch (err) {
      setEditErr(err instanceof Error ? err.message : 'Update fail hua.');
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingOrder || busyRef.current) return;
    busyRef.current = true;
    setIsBusy(true);
    try {
      await onDeleteOrder(deletingOrder.id);
      setFeedback({
        type: 'ok',
        text: `Production ${deletingOrder.prodNo} deleted. Stock restored once and Worker Ledger updated.`,
      });
      setDeletingOrder(null);
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingKarigar || busyRef.current) return;
    setPayErr('');
    const amt = Number(payAmount) || 0;
    if (amt <= 0) {
      setPayErr('Raqam 0 se zyada honi chahiye.');
      return;
    }
    busyRef.current = true;
    setIsBusy(true);
    try {
      await onPayKarigar({
        karigarId: payingKarigar.id,
        karigarName: payingKarigar.name,
        amount: amt,
        method: payMethod,
        date: payDate.trim() || formatDateDDMMYYYY(),
        note: payNote.trim(),
      });
      setFeedback({
        type: 'ok',
        text: `${payingKarigar.name} ko Rs ${roundMoney(amt).toLocaleString('en-US')} mazdori payment darj ho gayi.`,
      });
      setPayingKarigar(null);
    } catch (err) {
      setPayErr(err instanceof Error ? err.message : 'Payment save nahi ho saki.');
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const totalPendingOrders = counts.pending;
  const totalKarigarPayable = roundMoney(
    karigarLedgers.reduce((sum, k) => sum + Math.max(0, k.balanceDue), 0),
  );
  const totalRingsBuilt = orders.reduce((sum, o) => sum + o.totalRingsProduced, 0);

  return (
    <div className="space-y-4">
      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-3">
          <div className="text-[11px] text-slate-400">Kul Productions</div>
          <div className="text-xl font-bold font-mono-num text-white">{counts.all}</div>
        </div>
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3">
          <div className="text-[11px] text-amber-300">Pending (Chal Rahi)</div>
          <div className="text-xl font-bold font-mono-num text-amber-200">{totalPendingOrders}</div>
        </div>
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-3">
          <div className="text-[11px] text-emerald-300">Rings Bani (Total)</div>
          <div className="text-xl font-bold font-mono-num text-emerald-200">{totalRingsBuilt} Pcs</div>
        </div>
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#0A1628] p-3">
          <div className="text-[11px] text-[#D4AF37]">Worker Payable</div>
          <div className="text-lg font-bold font-mono-num text-[#D4AF37]">{formatPKR(totalKarigarPayable)}</div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
              : 'border-red-500/40 bg-red-950/50 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sticky Header Bar (Fixed under AppShell h-14 header) */}
      <div className="sticky top-14 z-20 rounded-xl border border-[#243B61] bg-[#13233F] p-3 space-y-3 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold min-h-[38px] ${
                activeTab === 'orders'
                  ? 'bg-[#D4AF37] text-[#0A1628]'
                  : 'border border-[#243B61] bg-[#0A1628] text-slate-200'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              Production List ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('karigar')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold min-h-[38px] ${
                activeTab === 'karigar'
                  ? 'bg-[#D4AF37] text-[#0A1628]'
                  : 'border border-[#243B61] bg-[#0A1628] text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Worker Ledger ({karigarLedgers.length})
            </button>
          </div>
          <button
            type="button"
            onClick={openIssueModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            Material Issue
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === 'orders'
                  ? 'Search Worker, design, PRD #...'
                  : 'Search Worker name or phone...'
              }
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-xs text-white min-h-[38px]"
            />
          </div>
          {activeTab === 'orders' && (
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['All', `Sab (${counts.all})`],
                  ['Pending', `Pending (${counts.pending})`],
                  ['Completed', `Mukammal (${counts.completed})`],
                ] as ['All' | ProductionStatus, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap min-h-[36px] ${
                    statusFilter === key
                      ? key === 'Pending'
                        ? 'bg-amber-500 text-[#0A1628]'
                        : key === 'Completed'
                        ? 'bg-emerald-500 text-[#0A1628]'
                        : 'bg-[#D4AF37] text-[#0A1628]'
                      : 'border border-[#243B61] bg-[#0A1628] text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: PRODUCTION ORDERS */}
      {activeTab === 'orders' && (
        <>
          {filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-8 text-center space-y-2">
              <Wrench className="w-8 h-8 text-[#D4AF37] mx-auto opacity-75" />
              <div className="text-sm font-bold text-white">Abhi koi production order nahi hai</div>
              <p className="text-xs text-slate-400">
                Click <strong className="text-[#D4AF37]">Material Issue</strong> above to issue Production Material to a Worker.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Zero Side-Scroll Cards */}
              <div className="grid gap-3 md:hidden">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-xl border border-[#243B61] bg-[#13233F] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-xs font-bold text-[#D4AF37]">{order.prodNo}</span>
                          <span className="text-[11px] text-slate-400 font-mono-num">{order.date}</span>
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5 break-words">{order.ringDesignName}</div>
                        <div className="text-xs text-slate-300">Worker: <strong className="text-white">{order.karigarName}</strong></div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                          order.status === 'Pending'
                            ? 'bg-amber-950/80 border border-amber-500/50 text-amber-300'
                            : 'bg-emerald-950/80 border border-emerald-500/50 text-emerald-300'
                        }`}
                      >
                        {order.status === 'Pending' ? <Clock className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                        {order.status === 'Pending' ? 'Pending' : 'Completed'}
                      </span>
                    </div>

                    <div className="rounded-lg border border-[#243B61]/80 bg-[#0A1628] p-2 space-y-1 text-[11px]">
                      <div className="text-[10px] font-semibold text-slate-400">Production Material ({order.date}):</div>
                      {order.materials.map((m) => {
                        const held = Math.max(0, Number((m.issuedQty - m.returnedQty - m.wastageQty).toFixed(4)));
                        return (
                          <div key={m.id} className="flex items-center justify-between gap-2">
                            <span className="text-slate-200 break-words">
                              {m.name} {m.isDana && <span className="text-[#D4AF37]">(Dana)</span>}
                            </span>
                            <span className="font-mono-num whitespace-nowrap text-white">
                              {m.issuedQty}{' '}
                              <span className={`inline-block rounded px-1 py-0.5 text-[9px] font-bold ${getUnitBadgeClasses(m.unit)}`}>
                                {m.unit}
                              </span>
                              {order.status === 'Pending' && (m.returnedQty > 0 || m.wastageQty > 0) && (
                                <span className="text-[10px] text-amber-300 ml-1">(baqi {held})</span>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center font-mono-num text-[11px]">
                      <div className="rounded-lg bg-[#0A1628] border border-[#243B61] p-1.5">
                        <div className="text-[9px] text-slate-400">Ring Bani</div>
                        <div className="font-bold text-white">{order.totalRingsProduced} Pcs</div>
                      </div>
                      <div className="rounded-lg bg-[#0A1628] border border-[#243B61] p-1.5">
                        <div className="text-[9px] text-slate-400">Mazdori</div>
                        <div className="font-bold text-amber-300">
                          {order.makingRateValue
                            ? formatMakingRateLabel(order.makingRateMode || 'per_piece', order.makingRateValue)
                            : order.lastMazdoriPerRing > 0
                            ? `Rs ${order.lastMazdoriPerRing}`
                            : '—'}
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#0A1628] border border-[#243B61] p-1.5">
                        <div className="text-[9px] text-slate-400">Ek Ring Cost</div>
                        <div className="font-bold text-[#D4AF37]">
                          {(() => {
                            const s = computeProductionSummary(order);
                            const c = s.perRingCostPkr > 0 ? s.perRingCostPkr : order.lastCostPerRingPkr;
                            return c > 0 ? `Rs ${c}` : '—';
                          })()}
                        </div>
                      </div>
                    </div>

                    {(() => {
                      const sum = computeProductionSummary(order);
                      if (!sum.isTracked && (order.losses?.length || 0) === 0) return null;
                      return (
                        <div className="grid grid-cols-4 gap-1 text-center font-mono-num text-[10px]">
                          <div className="rounded bg-[#0A1628] border border-[#243B61] p-1">
                            <div className="text-slate-400">Diye</div>
                            <div className="text-white font-bold">{sum.issuedPieces}p / {sum.issuedWeightGrams}g</div>
                          </div>
                          <div className="rounded bg-emerald-950/30 border border-emerald-500/30 p-1">
                            <div className="text-emerald-300">Wapis</div>
                            <div className="text-emerald-200 font-bold">{sum.receivedPieces}p / {sum.receivedWeightGrams}g</div>
                          </div>
                          <div className="rounded bg-red-950/30 border border-red-500/30 p-1">
                            <div className="text-red-300">Lost/Dmg</div>
                            <div className="text-red-200 font-bold">{sum.totalLossPieces}p / {sum.totalLossWeightGrams}g</div>
                          </div>
                          <div className="rounded bg-amber-950/30 border border-amber-500/30 p-1">
                            <div className="text-amber-300">Baqi</div>
                            <div className="text-amber-200 font-bold">{sum.remainingPieces}p / {sum.remainingWeightGrams}g</div>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => openReceiveModal(order)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 min-h-[38px]"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        Ring Wapis
                      </button>
                      {onAddLoss && (
                        <button
                          type="button"
                          onClick={() => openLossModal(order)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/40 px-2.5 py-2 text-[11px] font-bold text-red-200 min-h-[38px]"
                        >
                          Lost/Dmg
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOrderId(expandedOrderId === order.id ? null : order.id)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 bg-[#0A1628] px-2.5 py-2 text-[11px] font-bold text-[#D4AF37] min-h-[38px]"
                      >
                        {expandedOrderId === order.id ? 'Chupao' : 'Detail'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(order)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-xs font-bold text-slate-200 min-h-[38px]"
                        aria-label={`Edit ${order.prodNo}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => setDeletingOrder(order)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/50 px-2.5 py-2 text-xs font-bold text-red-300 min-h-[38px]"
                          aria-label={`Delete ${order.prodNo}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {expandedOrderId === order.id && (() => {
                      const s = computeProductionSummary(order);
                      return (
                        <div className="rounded-lg border border-[#D4AF37]/40 bg-[#0A1628] p-2.5 space-y-2.5 text-[11px]">
                          <div className="space-y-1 font-mono-num">
                            <div className="font-bold text-[#D4AF37]">Cost Breakdown</div>
                            <div className="flex justify-between"><span className="text-slate-400">Material Cost:</span><span className="text-white">{formatPKR(s.baseMaterialOnlyPkr)}</span></div>
                            <div className="flex justify-between"><span className="text-slate-400">Dana Cost:</span><span className="text-white">{formatPKR(s.danaCostPkr)}</span></div>
                            <div className="flex justify-between"><span className="text-slate-400">Total Making:</span><span className="text-amber-300">{formatPKR(s.totalMakingPkr)}</span></div>
                            {s.extraLossPkr > 0 && <div className="flex justify-between"><span className="text-red-300">Extra Lost/Damage Loss:</span><span className="text-red-300">{formatPKR(s.extraLossPkr)}</span></div>}
                            <div className="flex justify-between border-t border-[#243B61] pt-1 font-bold"><span className="text-white">Total Cost:</span><span className="text-white">{formatPKR(s.totalCostPkr)}</span></div>
                            <div className="flex justify-between"><span className="text-slate-400">Good Received Pieces:</span><span className="text-emerald-300">{s.receivedPieces} Pcs</span></div>
                            <div className="flex justify-between font-bold text-[#D4AF37]"><span>Per Ring Cost:</span><span>{s.perRingCostPkr > 0 ? formatPKR(s.perRingCostPkr) : '—'}</span></div>
                            {s.lossImpactPerRingPkr > 0 && (
                              <div className="text-[10px] text-red-300">Lost/Damage ki wajah se per-ring cost +{formatPKR(s.lossImpactPerRingPkr)} barhi.</div>
                            )}
                            {s.pendingCostNote && (
                              <div className="text-[10px] text-amber-300">{s.pendingCostNote}</div>
                            )}
                          </div>

                          {onUpdateMakingRate && (
                            <div className="space-y-1 border-t border-[#243B61] pt-2">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-200">Making Rate History</span>
                                <button type="button" onClick={() => openRateModal(order)} className="text-[10px] font-bold text-[#D4AF37] underline">Rate Badlo</button>
                              </div>
                              {(order.makingRateHistory || []).map((h) => (
                                <div key={h.id} className="text-[10px] text-slate-300 font-mono-num">
                                  {h.changedAt}: <strong className="text-amber-300">{formatMakingRateLabel(h.rateMode, h.rateValue)}</strong>{h.note ? ` — ${h.note}` : ''}
                                </div>
                              ))}
                            </div>
                          )}

                          {order.receives.length > 0 && (
                            <div className="space-y-1 border-t border-[#243B61] pt-2">
                              <div className="font-bold text-emerald-300">Received Entries ({order.receives.length})</div>
                              {order.receives.map((r) => (
                                <div key={r.id} className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
                                  <span className="text-slate-200">
                                    {r.date}: {r.ringsProduced} Pcs{r.receivedWeightGrams ? ` / ${r.receivedWeightGrams}g` : ''} • Rs {r.mazdoriTotalPkr} making
                                  </span>
                                  {isOwner && onDeleteReceive && (
                                    <button type="button" onClick={() => void onDeleteReceive(order.id, r.id)} className="text-red-300 underline">Delete</button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {(order.losses || []).length > 0 && (
                            <div className="space-y-1 border-t border-[#243B61] pt-2">
                              <div className="font-bold text-red-300">Lost / Damage ({order.losses!.length})</div>
                              {order.losses!.map((l) => (
                                <div key={l.id} className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
                                  <span className="text-red-200">
                                    {l.date} [{l.kind === 'lost' ? 'Lost' : 'Damage'}]: {l.pieces}p / {l.weightGrams}g — {l.reason}
                                  </span>
                                  {isOwner && onDeleteLoss && (
                                    <button type="button" onClick={() => void onDeleteLoss(order.id, l.id)} className="text-red-300 underline">Delete</button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>

              {/* Desktop Table with Solid Sticky Header */}
              <div className="hidden md:block max-h-[65vh] overflow-auto rounded-xl border border-[#243B61] bg-[#13233F]">
                <table className="w-full text-[11px] text-left border-collapse min-w-[920px]">
                  <thead className="sticky top-0 z-10 bg-[#0A1628] shadow-md">
                    <tr className="border-b-2 border-[#D4AF37]/40 bg-[#0A1628] text-[#D4AF37]">
                      <th className="py-2.5 px-2.5 bg-[#0A1628] whitespace-nowrap">Date</th>
                      <th className="py-2.5 px-2.5 bg-[#0A1628] whitespace-nowrap">Code</th>
                      <th className="py-2.5 px-2.5 bg-[#0A1628] whitespace-nowrap">Worker</th>
                      <th className="py-2.5 px-2.5 bg-[#0A1628]">Ring ka Naam</th>
                      <th className="py-2.5 px-2.5 bg-[#0A1628]">Maal Kitna Gaya</th>
                      <th className="py-2.5 px-2.5 bg-[#0A1628] text-right whitespace-nowrap">Ring Bani</th>
                      <th className="py-2.5 px-2.5 bg-[#0A1628] text-right whitespace-nowrap">Mazdori / Ring</th>
                      <th className="py-2.5 px-2.5 bg-[#0A1628] text-right whitespace-nowrap">Ek Ring Cost</th>
                      <th className="py-2.5 px-2.5 bg-[#0A1628] whitespace-nowrap">Halat</th>
                      <th className="py-2.5 px-2.5 bg-[#0A1628] text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => {
                      const sum = computeProductionSummary(order);
                      const isExp = expandedOrderId === order.id;
                      return (
                        <React.Fragment key={order.id}>
                          <tr className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60 align-top">
                            <td className="py-2 px-2.5 font-mono-num whitespace-nowrap text-slate-300">{order.date}</td>
                            <td className="py-2 px-2.5 font-mono-num font-bold text-[#D4AF37] whitespace-nowrap">
                              {order.prodNo}
                              {order.outputBatch && order.outputBatch !== order.prodNo && (
                                <div className="text-[9px] text-slate-400 font-normal">Batch: {order.outputBatch}</div>
                              )}
                            </td>
                            <td className="py-2 px-2.5 font-semibold text-white whitespace-nowrap">{order.karigarName}</td>
                            <td className="py-2 px-2.5 text-white font-semibold max-w-[200px] break-words">
                              {order.ringDesignName}
                              {sum.isTracked && (
                                <div className="text-[10px] text-slate-300 font-mono-num font-normal mt-0.5">
                                  Diye: {sum.issuedPieces}p/{sum.issuedWeightGrams}g • Baqi: <strong className="text-amber-300">{sum.remainingPieces}p/{sum.remainingWeightGrams}g</strong>
                                </div>
                              )}
                              {sum.totalLossPieces > 0 && (
                                <div className="text-[10px] text-red-300 font-mono-num font-normal">
                                  Lost/Dmg: {sum.totalLossPieces}p/{sum.totalLossWeightGrams}g
                                </div>
                              )}
                              {order.receives.length > 0 && (
                                <div className="text-[10px] text-slate-400 font-normal mt-0.5">
                                  Stock Code: {order.receives.map((r) => r.createdRingSku).join(', ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2.5 space-y-1">
                              {order.materials.map((m) => (
                                <div key={m.id} className="flex items-center gap-1.5 whitespace-nowrap">
                                  <span className="text-slate-200">{m.name}:</span>
                                  <strong className="font-mono-num text-white">{m.issuedQty}</strong>
                                  <span className={`inline-block rounded px-1 py-0.5 text-[9px] font-bold ${getUnitBadgeClasses(m.unit)}`}>
                                    {m.unit}
                                  </span>
                                  {m.isDana && <span className="text-[9px] text-[#D4AF37] font-bold">Dana</span>}
                                </div>
                              ))}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono-num whitespace-nowrap text-white font-bold">
                              {order.totalRingsProduced} Pcs
                              {sum.receivedWeightGrams > 0 && (
                                <div className="text-[10px] text-slate-400 font-normal">{sum.receivedWeightGrams}g</div>
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono-num whitespace-nowrap text-amber-300">
                              {order.makingRateValue
                                ? formatMakingRateLabel(order.makingRateMode || 'per_piece', order.makingRateValue)
                                : order.lastMazdoriPerRing > 0
                                ? formatPKR(order.lastMazdoriPerRing)
                                : '—'}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono-num whitespace-nowrap font-bold text-[#D4AF37]">
                              {sum.perRingCostPkr > 0
                                ? formatPKR(sum.perRingCostPkr)
                                : order.lastCostPerRingPkr > 0
                                ? formatPKR(order.lastCostPerRingPkr)
                                : '—'}
                              {sum.pendingCostNote && (
                                <div className="text-[9px] text-amber-300 font-normal">Pending</div>
                              )}
                            </td>
                            <td className="py-2 px-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
                                  order.status === 'Pending'
                                    ? 'bg-amber-950/80 border border-amber-500/50 text-amber-300'
                                    : 'bg-emerald-950/80 border border-emerald-500/50 text-emerald-300'
                                }`}
                              >
                                {order.status === 'Pending' ? 'Pending' : 'Mukammal'}
                              </span>
                            </td>
                            <td className="py-2 px-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openReceiveModal(order)}
                                  className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-500"
                                >
                                  <ArrowDownLeft className="w-3 h-3" />
                                  Ring Wapis
                                </button>
                                {onAddLoss && (
                                  <button
                                    type="button"
                                    onClick={() => openLossModal(order)}
                                    className="rounded border border-red-500/40 bg-red-950/40 px-2 py-1.5 text-[10px] font-bold text-red-200 hover:bg-red-900/50"
                                  >
                                    Lost/Dmg
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setExpandedOrderId(isExp ? null : order.id)}
                                  className="rounded border border-[#D4AF37]/40 bg-[#0A1628] px-2 py-1.5 text-[10px] font-bold text-[#D4AF37]"
                                >
                                  {isExp ? 'Hide' : 'Detail'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(order)}
                                  className="rounded border border-[#243B61] bg-[#0A1628] p-1.5 text-slate-200 hover:text-white"
                                  aria-label={`Edit ${order.prodNo}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {isOwner && (
                                  <button
                                    type="button"
                                    onClick={() => setDeletingOrder(order)}
                                    className="rounded border border-red-500/40 bg-red-950/50 p-1.5 text-red-300 hover:bg-red-900/60"
                                    aria-label={`Delete ${order.prodNo}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExp && (
                            <tr className="bg-[#0A1628]/90 border-b border-[#243B61]">
                              <td colSpan={10} className="p-3">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
                                  <div className="rounded-lg border border-[#D4AF37]/30 bg-[#13233F] p-2.5 space-y-1 font-mono-num">
                                    <div className="font-bold text-[#D4AF37]">Auto Cost Breakdown</div>
                                    <div className="flex justify-between"><span className="text-slate-400">Material Cost:</span><span className="text-white">{formatPKR(sum.baseMaterialOnlyPkr)}</span></div>
                                    <div className="flex justify-between"><span className="text-slate-400">Dana Cost:</span><span className="text-white">{formatPKR(sum.danaCostPkr)}</span></div>
                                    <div className="flex justify-between"><span className="text-slate-400">Total Making:</span><span className="text-amber-300">{formatPKR(sum.totalMakingPkr)}</span></div>
                                    {sum.extraLossPkr > 0 && <div className="flex justify-between"><span className="text-red-300">Extra Lost/Damage:</span><span className="text-red-300">{formatPKR(sum.extraLossPkr)}</span></div>}
                                    <div className="flex justify-between border-t border-[#243B61] pt-1 font-bold"><span className="text-white">Total Cost:</span><span className="text-white">{formatPKR(sum.totalCostPkr)}</span></div>
                                    <div className="flex justify-between"><span className="text-slate-400">Good Received:</span><span className="text-emerald-300">{sum.receivedPieces} Pcs</span></div>
                                    <div className="flex justify-between font-bold text-[#D4AF37]"><span>Per Ring Cost:</span><span>{sum.perRingCostPkr > 0 ? formatPKR(sum.perRingCostPkr) : '—'}</span></div>
                                    {sum.lossImpactPerRingPkr > 0 && (
                                      <div className="text-[10px] text-red-300">Lost/Damage se +{formatPKR(sum.lossImpactPerRingPkr)} / ring cost barhi.</div>
                                    )}
                                    {sum.pendingCostNote && (
                                      <div className="text-[10px] text-amber-300">{sum.pendingCostNote}</div>
                                    )}
                                  </div>

                                  <div className="rounded-lg border border-[#243B61] bg-[#13233F] p-2.5 space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-emerald-300">Received Entries ({order.receives.length})</span>
                                      {onUpdateMakingRate && (
                                        <button type="button" onClick={() => openRateModal(order)} className="text-[10px] font-bold text-[#D4AF37] underline">Rate Badlo</button>
                                      )}
                                    </div>
                                    {order.receives.length === 0 ? (
                                      <div className="text-slate-400 text-[10px]">Abhi koi receive entry nahi.</div>
                                    ) : (
                                      order.receives.map((r) => (
                                        <div key={r.id} className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
                                          <span className="text-slate-200">{r.date}: {r.ringsProduced}p{r.receivedWeightGrams ? `/${r.receivedWeightGrams}g` : ''} • {formatPKR(r.mazdoriTotalPkr)}</span>
                                          {isOwner && onDeleteReceive && (
                                            <button type="button" onClick={() => void onDeleteReceive(order.id, r.id)} className="text-red-300 underline">Delete</button>
                                          )}
                                        </div>
                                      ))
                                    )}
                                    {(order.makingRateHistory || []).length > 0 && (
                                      <div className="border-t border-[#243B61] pt-1.5 space-y-0.5">
                                        <div className="text-[10px] font-bold text-amber-300">Making Rate History</div>
                                        {order.makingRateHistory!.map((h) => (
                                          <div key={h.id} className="text-[10px] text-slate-300 font-mono-num">
                                            {h.changedAt}: {formatMakingRateLabel(h.rateMode, h.rateValue)}{h.note ? ` (${h.note})` : ''}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  <div className="rounded-lg border border-red-500/30 bg-[#13233F] p-2.5 space-y-1.5">
                                    <div className="font-bold text-red-300">Lost / Damage ({(order.losses || []).length})</div>
                                    {(order.losses || []).length === 0 ? (
                                      <div className="text-slate-400 text-[10px]">Koi Lost/Damage entry nahi.</div>
                                    ) : (
                                      order.losses!.map((l) => (
                                        <div key={l.id} className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
                                          <span className="text-red-200">{l.date} [{l.kind === 'lost' ? 'Lost' : 'Damage'}]: {l.pieces}p/{l.weightGrams}g — {l.reason}</span>
                                          {isOwner && onDeleteLoss && (
                                            <button type="button" onClick={() => void onDeleteLoss(order.id, l.id)} className="text-red-300 underline">Delete</button>
                                          )}
                                        </div>
                                      ))
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      {/* TAB 2: KARIGAR KHAATA */}
      {activeTab === 'karigar' && (
        <div className="space-y-3">
          {filteredLedgers.length === 0 ? (
            <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-8 text-center text-xs text-slate-400">
              No Workers yet. A Worker Ledger will be created automatically on Material Issue.
            </div>
          ) : (
            filteredLedgers.map((l) => {
              const isOpen = expandedKarigarId === l.karigar.id;
              return (
                <div
                  key={l.karigar.id}
                  className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-base font-bold text-white">{l.karigar.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {l.karigar.phone ? `${l.karigar.phone} • ` : ''}
                        Orders: {l.ordersCount} (Pending: {l.pendingOrdersCount}) • Produced: {l.totalRingsProduced} Pcs
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openPayModal(l.karigar.id, l.karigar.name, l.balanceDue)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e]"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        Pay Worker
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedKarigarId(isOpen ? null : l.karigar.id)}
                        className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-1.5 text-xs font-semibold text-slate-200"
                      >
                        {isOpen ? 'Hide History' : `History (${l.history.length})`}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-num">
                    <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
                      <div className="text-[10px] text-slate-400">Material Issue / Return</div>
                      <div className="text-white font-bold mt-0.5">
                        {l.issuedGram}g / {l.returnedGram}g
                      </div>
                      {(l.issuedPcs > 0 || l.returnedPcs > 0) && (
                        <div className="text-[10px] text-sky-300">
                          {l.issuedPcs} Pcs / {l.returnedPcs} Pcs
                        </div>
                      )}
                    </div>
                    <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 p-2.5">
                      <div className="text-[10px] text-amber-300">With Worker</div>
                      <div className="text-amber-200 font-bold mt-0.5">
                        {l.heldGram}g • {l.heldPcs} Pcs
                      </div>
                      {(l.remainingOrderPieces > 0 || l.remainingOrderWeightGrams > 0) && (
                        <div className="text-[10px] text-amber-300">
                          Order Baqi: {l.remainingOrderPieces} Pcs / {l.remainingOrderWeightGrams}g
                        </div>
                      )}
                      {(l.lostPieces > 0 || l.lostWeightGrams > 0) && (
                        <div className="text-[10px] text-red-300">
                          Lost/Damage: {l.lostPieces} Pcs / {l.lostWeightGrams}g
                        </div>
                      )}
                      {(l.wastageGram > 0 || l.wastagePcs > 0) && (
                        <div className="text-[10px] text-red-300">
                          Wastage: {l.wastageGram}g • {l.wastagePcs} Pcs
                        </div>
                      )}
                    </div>
                    <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
                      <div className="text-[10px] text-slate-400">Mazdori Bani / De Di</div>
                      <div className="text-white font-bold mt-0.5">{formatPKR(l.totalMazdoriBani)}</div>
                      <div className="text-[10px] text-emerald-300">Paid: {formatPKR(l.totalPaid)}</div>
                    </div>
                    <div className="rounded-lg border border-[#D4AF37]/40 bg-[#0A1628] p-2.5">
                      <div className="text-[10px] text-[#D4AF37]">Deni Baqi Hai</div>
                      <div className={`font-bold mt-0.5 ${l.balanceDue > 0 ? 'text-[#D4AF37]' : 'text-emerald-300'}`}>
                        {formatPKR(l.balanceDue)}
                      </div>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5 space-y-1.5 max-h-[40vh] overflow-auto">
                      {l.history.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243B61]/50 last:border-b-0 pb-1.5 last:pb-0 text-[11px]"
                        >
                          <div className="space-y-0.5">
                            <span className="font-mono-num text-slate-400 mr-2">{h.date}</span>
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold mr-2 uppercase ${
                                h.type === 'issue'
                                  ? 'bg-sky-950 text-sky-300 border border-sky-500/40'
                                  : h.type === 'receive'
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                                  : h.type === 'loss'
                                  ? 'bg-red-950 text-red-300 border border-red-500/40'
                                  : 'bg-amber-950 text-amber-300 border border-amber-500/40'
                              }`}
                            >
                              {h.type === 'issue'
                                ? 'Maal Diya'
                                : h.type === 'receive'
                                ? 'Ring Aayi'
                                : h.type === 'loss'
                                ? 'Lost/Damage'
                                : 'Payment'}
                            </span>
                            <span className="text-slate-200">{h.summary}</span>
                          </div>
                          {h.amountPkr !== 0 && (
                            <span
                              className={`font-mono-num font-bold whitespace-nowrap ${
                                h.amountPkr > 0 ? 'text-amber-300' : 'text-emerald-300'
                              }`}
                            >
                              {h.amountPkr > 0 ? `+ ${formatPKR(h.amountPkr)}` : `- ${formatPKR(Math.abs(h.amountPkr))}`}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* MODAL 1: NAYI PRODUCTION / MAAL DO */}
      {showIssueModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitIssue}
            className="w-full max-w-2xl rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-5 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">New Production — Material Issue</h3>
              <button type="button" onClick={() => setShowIssueModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Select Worker *</label>
                <select
                  value={issueKarigarSelect}
                  onChange={(e) => {
                    setIssueKarigarSelect(e.target.value);
                    const found = karigars.find((k) => k.id === e.target.value);
                    if (found) setIssueKarigarName(found.name);
                  }}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
                >
                  <option value="__NEW__">+ Add Worker</option>
                  {karigars.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Date *</label>
                <input
                  type="text"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  placeholder="DD.MM.YYYY"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
                  required
                />
              </div>

              {issueKarigarSelect === '__NEW__' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">New Worker Name *</label>
                    <input
                      type="text"
                      value={issueKarigarName}
                      onChange={(e) => setIssueKarigarName(e.target.value)}
                      placeholder="e.g. Imran Ahmed"
                      className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Phone (Optional)</label>
                    <input
                      type="text"
                      value={issueKarigarPhone}
                      onChange={(e) => setIssueKarigarPhone(e.target.value)}
                      placeholder="03xx-xxxxxxx"
                      className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Konsi Ring Banwani Hai (Naam / Design) *</label>
                <input
                  type="text"
                  value={issueDesignName}
                  onChange={(e) => setIssueDesignName(e.target.value)}
                  placeholder="e.g. Aqeeq Oval Silver Ring Design #12"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-[#D4AF37] font-semibold mb-1">Issued Pieces (Lazmi) *</label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  value={issuePieces}
                  onChange={(e) => setIssuePieces(e.target.value)}
                  placeholder="e.g. 100"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-[#D4AF37] font-semibold mb-1">Issued Weight Gram (Lazmi) *</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={issueWeightGrams}
                  onChange={(e) => setIssueWeightGrams(e.target.value)}
                  placeholder="e.g. 500"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Making Rate Mode *</label>
                <select
                  value={issueMakingMode}
                  onChange={(e) => setIssueMakingMode(e.target.value as MakingRateMode)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
                >
                  <option value="per_piece">Per Piece (PKR)</option>
                  <option value="per_gram">Per Gram (PKR)</option>
                  <option value="total">Total Lump Sum (PKR)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Making Rate (PKR) *</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={issueMakingRate}
                  onChange={(e) => setIssueMakingRate(e.target.value)}
                  placeholder="e.g. 100"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Batch # (Optional)</label>
                <input
                  type="text"
                  value={issueBatch}
                  onChange={(e) => setIssueBatch(e.target.value)}
                  placeholder="Khali chhorein to PRD-XXX khud banega"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[38px]"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#D4AF37]">
                  Production Material ({sortedInventory.length} items available in inventory)
                </span>
                <button
                  type="button"
                  onClick={() => setIssueRows((prev) => [...prev, makeDraftRow()])}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/50 bg-[#0A1628] px-2.5 py-1 text-[11px] font-bold text-[#D4AF37]"
                >
                  <Plus className="w-3 h-3" />
                  Add Material Row
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={issueItemSearch}
                  onChange={(e) => setIssueItemSearch(e.target.value)}
                  placeholder="Search inventory items by name, SKU, batch, category, colour..."
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-8 pr-3 py-2 text-xs text-white min-h-[38px]"
                />
              </div>

              {sortedInventory.length === 0 ? (
                <p className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  No inventory items found in this company yet. Please add items in Inventory or Purchase first.
                </p>
              ) : filteredIssueInventory.length === 0 ? (
                <p className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-slate-300">
                  No inventory item matched &ldquo;{issueItemSearch}&rdquo;. Clear search to view all {sortedInventory.length} items.
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[#243B61] bg-[#0A1628] p-1.5 space-y-1">
                  {filteredIssueInventory.slice(0, 60).map((it) => {
                    const unit = normalizeUnitLabel(it.unit);
                    const alreadyAdded = issueRows.some((r) => r.itemId === it.id);
                    const outOfStock = (Number(it.inHand) || 0) <= 0;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => {
                          setIssueRows((prev) => {
                            const emptyIdx = prev.findIndex((r) => !r.itemId);
                            const nextRow: DraftMaterialRow = {
                              rowId: emptyIdx >= 0 ? prev[emptyIdx].rowId : `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                              itemId: it.id,
                              issuedQty: '',
                              ratePerUnit: String(getDefaultStockRatePkr(it, db.settings.rmbRate)),
                              isDana: isDanaItem(it),
                            };
                            if (emptyIdx >= 0) {
                              const copy = [...prev];
                              copy[emptyIdx] = nextRow;
                              return copy;
                            }
                            return [...prev, nextRow];
                          });
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                          alreadyAdded
                            ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/50 text-white'
                            : 'hover:bg-[#13233F] text-slate-200 border border-transparent'
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          <strong className="text-[#D4AF37] font-mono-num">{it.sku}</strong> · {it.name}
                          {it.batch ? <span className="text-slate-400"> · Batch: {it.batch}</span> : null}
                        </span>
                        <span
                          className={`shrink-0 font-mono-num font-bold ${
                            outOfStock ? 'text-red-400' : 'text-emerald-300'
                          }`}
                        >
                          Stock: {it.inHand} {unit} {alreadyAdded ? '✓' : '+'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {issueRows.map((row) => {
                const selItem = inventoryById.get(row.itemId);
                const unit = selItem ? normalizeUnitLabel(selItem.unit) : 'Gram';
                const qtyNum = Number(row.issuedQty) || 0;
                const overStock = selItem && qtyNum > selItem.inHand;
                const dropdownItems = selItem && !filteredIssueInventory.some((x) => x.id === selItem.id)
                  ? [selItem, ...filteredIssueInventory]
                  : filteredIssueInventory;
                return (
                  <div
                    key={row.rowId}
                    className={`rounded-lg border p-3 space-y-2 ${
                      overStock ? 'border-red-500 bg-red-950/30' : 'border-[#243B61] bg-[#0A1628]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <select
                        value={row.itemId}
                        onChange={(e) => handleSelectIssueItem(row.rowId, e.target.value)}
                        className="flex-1 rounded-lg border border-[#243B61] bg-[#13233F] px-2.5 py-2 text-xs text-white min-h-[38px]"
                        required
                      >
                        <option value="">-- Select Production Material from Inventory --</option>
                        {dropdownItems.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.sku} • {it.name}{it.batch ? ` [${it.batch}]` : ''} — Available: {it.inHand} {normalizeUnitLabel(it.unit)}
                          </option>
                        ))}
                      </select>
                      {issueRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setIssueRows((prev) => prev.filter((r) => r.rowId !== row.rowId))}
                          className="rounded-lg border border-red-500/40 p-2 text-red-300"
                          aria-label="Remove material row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Quantity ({selItem ? unit : '—'}) *
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0.001"
                          value={row.issuedQty}
                          onChange={(e) =>
                            setIssueRows((prev) =>
                              prev.map((r) => (r.rowId === row.rowId ? { ...r, issuedQty: e.target.value } : r)),
                            )
                          }
                          placeholder={selItem ? `Max ${selItem.inHand}` : 'Qty'}
                          className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-2.5 py-1.5 text-xs font-mono-num text-white min-h-[36px]"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Rate / {selItem ? unit : 'Unit'} (PKR)
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.ratePerUnit}
                          onChange={(e) =>
                            setIssueRows((prev) =>
                              prev.map((r) => (r.rowId === row.rowId ? { ...r, ratePerUnit: e.target.value } : r)),
                            )
                          }
                          placeholder="PKR rate"
                          className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-2.5 py-1.5 text-xs font-mono-num text-white min-h-[36px]"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-[#D4AF37] cursor-pointer pb-1.5">
                        <input
                          type="checkbox"
                          checked={row.isDana}
                          onChange={(e) =>
                            setIssueRows((prev) =>
                              prev.map((r) => (r.rowId === row.rowId ? { ...r, isDana: e.target.checked } : r)),
                            )
                          }
                          className="h-4 w-4 accent-[#D4AF37]"
                        />
                        Ye Dana hai
                      </label>
                    </div>

                    {overStock && selItem && (
                      <div className="text-[11px] text-red-300 font-semibold">
                        Stock kam hai! Sirf {selItem.inHand} {unit} mojood hai — minus me nahi ja sakta.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Notes (Optional)</label>
              <input
                type="text"
                value={issueNotes}
                onChange={(e) => setIssueNotes(e.target.value)}
                placeholder="Koi khaas hidayat..."
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[38px]"
              />
            </div>

            {issueErr && (
              <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2" role="alert">
                {issueErr}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setShowIssueModal(false)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60"
              >
                {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {isBusy ? 'Saving...' : 'Save Material Issue'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: RING WAPIS AAYI (RECEIVE + LIVE COST PREVIEW) */}
      {receivingOrder && rcvPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitReceive}
            className="w-full max-w-2xl rounded-xl border border-emerald-500/50 bg-[#13233F] p-5 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">Material Return &amp; Production Receive — {receivingOrder.prodNo}</h3>
                <p className="text-xs text-slate-300">
                  {receivingOrder.ringDesignName} • Worker: <strong className="text-[#D4AF37]">{receivingOrder.karigarName}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setReceivingOrder(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const s = computeProductionSummary(receivingOrder);
              if (!s.isTracked) return null;
              return (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[11px] font-mono-num text-amber-200">
                  Baqi Balance: <strong>{s.remainingPieces} Pieces</strong> / <strong>{s.remainingWeightGrams} Gram</strong> (Diye: {s.issuedPieces}p/{s.issuedWeightGrams}g • Received: {s.receivedPieces}p/{s.receivedWeightGrams}g • Lost/Dmg: {s.totalLossPieces}p/{s.totalLossWeightGrams}g)
                </div>
              );
            })()}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Date</label>
                <input
                  type="text"
                  value={rcvDate}
                  onChange={(e) => setRcvDate(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-xs font-mono-num text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Received Pieces *</label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  value={rcvRings}
                  onChange={(e) => setRcvRings(e.target.value)}
                  placeholder="e.g. 95"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-xs font-mono-num text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D4AF37] mb-1">Received Weight (Gram) *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={rcvWeightGrams}
                  onChange={(e) => setRcvWeightGrams(e.target.value)}
                  placeholder="e.g. 475"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-xs font-mono-num text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Making Mode</label>
                <select
                  value={rcvMakingMode}
                  onChange={(e) => setRcvMakingMode(e.target.value as MakingRateMode)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-xs text-white"
                >
                  <option value="per_piece">Per Piece</option>
                  <option value="per_gram">Per Gram</option>
                  <option value="total">Total</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  Making Rate ({rcvMakingMode === 'per_gram' ? '/g' : rcvMakingMode === 'total' ? 'Total' : '/Pc'}) *
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={rcvMazdori}
                  onChange={(e) => setRcvMazdori(e.target.value)}
                  placeholder="e.g. 100"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-xs font-mono-num text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Danay / Ring</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={rcvDanaPerRing}
                  onChange={(e) => setRcvDanaPerRing(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-xs font-mono-num text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 mr-1">Mazdori quick pick:</span>
              {PRODUCTION_MAZ_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRcvMazdori(String(preset))}
                  className={`rounded px-2.5 py-1 text-[11px] font-bold font-mono-num ${
                    Number(rcvMazdori) === preset
                      ? 'bg-[#D4AF37] text-[#0A1628]'
                      : 'border border-[#243B61] bg-[#0A1628] text-slate-200'
                  }`}
                >
                  Rs {preset}
                </button>
              ))}
              <div className="ml-auto flex items-center gap-1.5 text-[11px]">
                <span className="text-slate-400">Dana Rate (PKR):</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={rcvDanaRateOverride}
                  onChange={(e) => setRcvDanaRateOverride(e.target.value)}
                  placeholder="e.g. 40"
                  className="w-20 rounded border border-[#243B61] bg-[#0A1628] px-2 py-1 text-xs font-mono-num text-white"
                />
              </div>
            </div>

            {/* Per-material Return & Wastage inputs */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#D4AF37]">
                Material Return (restored to stock) &amp; Wastage (absorbed in cost)
              </div>
              {rcvPreview.lineBreakdown.map((bd) => {
                const avail = Math.max(0, Number((bd.issuedQty - bd.prevReturned - bd.prevWastage).toFixed(4)));
                return (
                  <div
                    key={bd.lineId}
                    className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5 space-y-1.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {bd.sku} • {bd.name} {bd.isDana && <span className="text-[#D4AF37]">(Dana)</span>}
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-300">
                        Remaining with Worker: <strong className="text-amber-300">{avail} {bd.unit}</strong>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-emerald-300 mb-0.5">
                          Material Return ({bd.unit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={rcvReturned[bd.lineId] ?? '0'}
                          onChange={(e) =>
                            setRcvReturned((prev) => ({ ...prev, [bd.lineId]: e.target.value }))
                          }
                          className="w-full rounded border border-[#243B61] bg-[#13233F] px-2 py-1 text-xs font-mono-num text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-red-300 mb-0.5">
                          Zaya / Wastage ({bd.unit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={rcvWastage[bd.lineId] ?? '0'}
                          onChange={(e) =>
                            setRcvWastage((prev) => ({ ...prev, [bd.lineId]: e.target.value }))
                          }
                          className="w-full rounded border border-[#243B61] bg-[#13233F] px-2 py-1 text-xs font-mono-num text-white"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* LIVE TRANSPARENT COST BREAKDOWN BOX */}
            <div className="rounded-xl border-2 border-[#D4AF37]/60 bg-[#0A1628] p-4 space-y-2">
              <div className="text-xs font-bold text-[#D4AF37]">
                Live Cost Hisaab (Save se pehle check karein)
              </div>
              <div className="space-y-1 text-xs font-mono-num">
                <div className="flex justify-between">
                  <span className="text-slate-300">Maal ki Qeemat (returned kam kar ke, wastage shamil):</span>
                  <strong className="text-white">{formatPKR(rcvPreview.materialCostPkr)}</strong>
                </div>
                {rcvPreview.returnedValuePkr > 0 && (
                  <div className="flex justify-between text-[11px] text-emerald-300">
                    <span>↳ Bacha maal wapis stock me (kam hua):</span>
                    <span>- {formatPKR(rcvPreview.returnedValuePkr)}</span>
                  </div>
                )}
                {rcvPreview.wastageCostPkr > 0 && (
                  <div className="flex justify-between text-[11px] text-red-300">
                    <span>↳ Wastage cost (cost ke andar shamil):</span>
                    <span>{formatPKR(rcvPreview.wastageCostPkr)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-300">
                    Danay ki Qeemat ({rcvPreview.totalDanaQtyUsed} × Rs {rcvPreview.danaRateUsed}):
                  </span>
                  <strong className="text-white">{formatPKR(rcvPreview.danaCostPkr)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">
                    Mazdori ({rcvPreview.ringsProduced} × Rs {rcvPreview.mazdoriPerRing}):
                  </span>
                  <strong className="text-amber-300">{formatPKR(rcvPreview.mazdoriTotalPkr)}</strong>
                </div>
                <div className="flex justify-between border-t border-[#243B61] pt-1.5 text-sm">
                  <span className="font-bold text-white">Total Kharcha:</span>
                  <strong className="text-white">{formatPKR(rcvPreview.totalCostPkr)}</strong>
                </div>
                <div className="flex justify-between text-base">
                  <span className="font-bold text-[#D4AF37]">Ek Ring ki Cost:</span>
                  <strong className="text-[#D4AF37]">
                    {rcvPreview.ringsProduced > 0 ? formatPKR(rcvPreview.costPerRingPkr) : '—'}
                  </strong>
                </div>
              </div>
              <p className="text-[10px] text-slate-400">
                Save karte hi ye ring Inventory me <strong>Ring</strong> category me add hogi (alag mazdori/cost ka alag code banega).
              </p>
            </div>

            <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
              <input
                type="checkbox"
                checked={rcvKeepPending}
                onChange={(e) => setRcvKeepPending(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37]"
              />
              Material still with Worker — keep Production Pending
            </label>

            <div>
              <input
                type="text"
                value={rcvNotes}
                onChange={(e) => setRcvNotes(e.target.value)}
                placeholder="Optional note..."
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
              />
            </div>

            {rcvErr && (
              <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2" role="alert">
                {rcvErr}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setReceivingOrder(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy || !rcvPreview.valid}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {isBusy ? 'Saving...' : 'Save & Ring Stock Me Add Karo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: EDIT PRODUCTION */}
      {editingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitEdit}
            className="w-full max-w-lg rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-3 shadow-2xl my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Edit Production — {editingOrder.prodNo}</h3>
              <button type="button" onClick={() => setEditingOrder(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Date</label>
                <input
                  type="text"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Halat</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ProductionStatus)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
                >
                  <option value="Pending">Pending</option>
                  <option value="Completed">Mukammal</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Karigar ka Naam</label>
                <input
                  type="text"
                  value={editKarigarName}
                  onChange={(e) => setEditKarigarName(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Ring ka Naam / Design</label>
                <input
                  type="text"
                  value={editDesignName}
                  onChange={(e) => setEditDesignName(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#D4AF37]">Issued Maal Quantities (Stock khud adjust hoga)</div>
              {editingOrder.materials.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-200 truncate">{m.sku} • {m.name}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="any"
                      min="0.001"
                      value={editLineQtys[m.id] ?? String(m.issuedQty)}
                      onChange={(e) => setEditLineQtys((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      className="w-24 rounded border border-[#243B61] bg-[#0A1628] px-2 py-1 text-xs font-mono-num text-white text-right"
                    />
                    <span className="text-[11px] text-slate-400 w-10">{m.unit}</span>
                  </div>
                </div>
              ))}
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Notes</label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
              />
            </div>
            {editErr && (
              <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2" role="alert">
                {editErr}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditingOrder(null)} className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200">
                Cancel
              </button>
              <button type="submit" disabled={isBusy} className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] disabled:opacity-60">
                {isBusy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: DELETE CONFIRMATION */}
      {deletingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/50 bg-[#13233F] p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Delete {deletingOrder.prodNo}?</h3>
            <p className="text-xs text-slate-300">
              <strong>{deletingOrder.ringDesignName}</strong> ({deletingOrder.karigarName}) delete karne se:
              <br />• Diya hua maal stock me wapis add ho jayega.
              <br />• Bani hui rings stock se minus ho jayengi.
              <br />• Karigar ke khaatay se is ki mazdori nikal jayegi.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={isBusy} onClick={() => setDeletingOrder(null)} className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200">
                Cancel
              </button>
              <button type="button" disabled={isBusy} onClick={() => void handleConfirmDelete()} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-60">
                {isBusy ? 'Deleting...' : 'Haan, Delete Karo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: KARIGAR MAZDORI PAYMENT */}
      {payingKarigar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitPayment}
            className="w-full max-w-sm rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-5 space-y-3 shadow-2xl"
          >
            <h3 className="text-base font-bold text-white">Mazdori Payment — {payingKarigar.name}</h3>
            <div className="text-xs text-[#D4AF37] font-mono-num">
              Deni Baqi: <strong>{formatPKR(payingKarigar.due)}</strong>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Date</label>
              <input
                type="text"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Amount (PKR) *</label>
              <input
                type="number"
                step="any"
                min="1"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
              >
                <option value="Cash">Cash</option>
                <option value="Bank">Bank</option>
                <option value="JazzCash">JazzCash</option>
                <option value="EasyPaisa">Easypaisa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Note (Optional)</label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
              />
            </div>
            {payErr && (
              <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2" role="alert">
                {payErr}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setPayingKarigar(null)} className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200">
                Cancel
              </button>
              <button type="submit" disabled={isBusy} className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] disabled:opacity-60">
                {isBusy ? 'Saving...' : 'Save Payment'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* MODAL 6: LOST / DAMAGE ENTRY */}
      {lossOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitLoss}
            className="w-full max-w-md rounded-xl border border-red-500/50 bg-[#13233F] p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Lost / Damage Entry — {lossOrder.prodNo}</h3>
                <p className="text-[11px] text-slate-300">Ye stock me add nahi hoga — sirf loss &amp; cost me shamil hoga.</p>
              </div>
              <button type="button" onClick={() => setLossOrder(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Type *</label>
                <select
                  value={lossKind}
                  onChange={(e) => setLossKind(e.target.value as 'lost' | 'damage')}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
                >
                  <option value="lost">Lost (Gum Hua)</option>
                  <option value="damage">Damage (Toot/Kharab)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Date</label>
                <input
                  type="text"
                  value={lossDate}
                  onChange={(e) => setLossDate(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-red-300 mb-1">Pieces</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={lossPieces}
                  onChange={(e) => setLossPieces(e.target.value)}
                  placeholder="e.g. 5"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-red-300 mb-1">Weight (Gram)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={lossWeightGrams}
                  onChange={(e) => setLossWeightGrams(e.target.value)}
                  placeholder="e.g. 25"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Extra Direct Loss PKR (Optional)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={lossAmountPkr}
                  onChange={(e) => setLossAmountPkr(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Wajah (Reason) *</label>
                <input
                  type="text"
                  value={lossReason}
                  onChange={(e) => setLossReason(e.target.value)}
                  placeholder="e.g. Casting toot gayi / stone gum hua"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
                  required
                />
              </div>
            </div>
            {lossErr && (
              <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2" role="alert">
                {lossErr}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setLossOrder(null)} className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200">
                Cancel
              </button>
              <button type="submit" disabled={isBusy} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-60">
                {isBusy ? 'Saving...' : 'Save Lost / Damage'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 7: MAKING RATE UPDATE (WITH HISTORY) */}
      {rateOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitRateUpdate}
            className="w-full max-w-sm rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-5 space-y-3 shadow-2xl"
          >
            <h3 className="text-base font-bold text-white">Making Rate Badlo — {rateOrder.prodNo}</h3>
            <p className="text-[11px] text-slate-300">Purana rate delete nahi hoga — history me dono rates nazar aayenge.</p>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Mode</label>
              <select
                value={rateModeInput}
                onChange={(e) => setRateModeInput(e.target.value as MakingRateMode)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
              >
                <option value="per_piece">Per Piece (PKR)</option>
                <option value="per_gram">Per Gram (PKR)</option>
                <option value="total">Total Lump Sum (PKR)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Naya Rate (PKR) *</label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={rateValueInput}
                onChange={(e) => setRateValueInput(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Note (Optional)</label>
              <input
                type="text"
                value={rateNoteInput}
                onChange={(e) => setRateNoteInput(e.target.value)}
                placeholder="Wajah likhein..."
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white"
              />
            </div>
            {rateErr && (
              <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2" role="alert">
                {rateErr}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setRateOrder(null)} className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200">
                Cancel
              </button>
              <button type="submit" disabled={isBusy} className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] disabled:opacity-60">
                {isBusy ? 'Saving...' : 'Save Rate'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
