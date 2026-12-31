import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  Truck,
} from 'lucide-react';
import type {
  ABMSDatabase,
  InventoryItem,
  PaymentMethod,
  SaleInvoice,
  SaleLineItem,
  UserAccount,
} from '../types/abms';
import {
  calculatePricedRate,
  canAddQuantityToCart,
  canUserDispatch,
  canUserViewSaleReturn,
  computeReservedStockByItem,
  formatPKR,
  generateNextInvoiceNo,
  getAvailableStockForItem,
  getInvoiceReturnSummary,
  getSaleBalanceDue,
  getSaleGrandTotal,
  resolveCheckoutShippingAddress,
} from '../utils/calculations';
import { formatDateDDMMYYYY, fromInputDateValue } from '../utils/dateUtils';
import { useUI } from '../utils/i18n';
import { getActiveSaleReturns } from '../utils/stockMovements';
import {
  ITEM_SORT_OPTIONS,
  groupItemsByCategory,
  sortItemList,
  sortPartiesAZ,
  sortRecordsByNumber,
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
  getUnitBadgeClasses,
  matchesInventorySearch,
  normalizeUnitLabel,
} from '../utils/naGemsInventoryCleanup';
import { ItemDetailModal } from './ItemDetailModal';

interface SaleScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onCompleteSale: (sale: SaleInvoice) => void;
  onOpenInvoice: (invoice: SaleInvoice) => void;
  onOpenSaleReturnSection?: (invoiceNo?: string) => void;
}

type PricingMode = '+10%' | '+15%' | '+20%' | 'custom%' | 'manual';

export const SaleScreen: React.FC<SaleScreenProps> = ({
  db,
  currentUser,
  onCompleteSale,
  onOpenInvoice,
  onOpenSaleReturnSection,
}) => {
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<SaleLineItem[]>([]);
  const [qtyInputs, setQtyInputs] = useState<Record<string, string>>({});
  const [priceMode, setPriceMode] = useState<Record<string, PricingMode>>({});
  const [customVal, setCustomVal] = useState<Record<string, string>>({});

  // Checkout fields
  const [invoiceNo, setInvoiceNo] = useState(() => generateNextInvoiceNo(db.sales));
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [city, setCity] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [consignmentNo, setConsignmentNo] = useState('');
  const [expectedDelivery, setExpectedDelivery] = useState('');
  const [courierCharges, setCourierCharges] = useState<string>(
    String(db.settings.defaultCourierCharges || 0),
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paidAmount, setPaidAmount] = useState<string>('0');
  const [dispatched, setDispatched] = useState(false);
  const [dispatchFilter, setDispatchFilter] = useState<'all' | 'dispatched' | 'not_dispatched'>('all');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [ownerOverrideDup, setOwnerOverrideDup] = useState(false);

  const { language } = useUI();
  const isUr = language === 'ur';
  const [sortMode, setSortMode] = useState<ItemSortMode>('category');
  const [columnSort, setColumnSort] = useState<{ key: ColumnSortKey; dir: SortDirection } | null>(null);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [detailItem, setDetailItem] = useState<InventoryItem | null>(null);

  const isOwner = currentUser.role === 'Owner';
  const canDispatch = canUserDispatch(currentUser);
  const canViewReturn = canUserViewSaleReturn(currentUser);
  const reservedByItem = useMemo(() => computeReservedStockByItem(db.sales), [db.sales]);
  const saleReturns = getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds);

  const orderSuggestionByItemId = useMemo(() => {
    const map = new Map<string, OrderSuggestionRow>();
    computeOrderSuggestions(db).forEach((row) => map.set(row.itemId, row));
    return map;
  }, [db]);

  const filteredPastSales = useMemo(() => {
    const base =
      dispatchFilter === 'dispatched'
        ? db.sales.filter((s) => s.dispatched)
        : dispatchFilter === 'not_dispatched'
        ? db.sales.filter((s) => !s.dispatched)
        : db.sales;
    return sortRecordsByNumber(base, (s) => s.invoiceNo);
  }, [db.sales, dispatchFilter]);

  const filteredInventory = useMemo(() => {
    const matched = db.inventory.filter((it) => matchesInventorySearch(it, search));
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
  }, [db.inventory, search, sortMode, columnSort, orderSuggestionByItemId]);

  const showCategoryGroups = sortMode === 'category' && !columnSort;
  const groupedInventory = useMemo(
    () => groupItemsByCategory(filteredInventory, (it) => it.category),
    [filteredInventory],
  );

  const toggleColumnSort = (key: ColumnSortKey) => {
    setColumnSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: key === 'stock' || key === 'sale' ? 'desc' : 'asc' };
    });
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

  const customersList = useMemo(
    () => sortPartiesAZ(db.parties.filter((p) => p.type === 'customer')),
    [db.parties],
  );

  const selectedCustomer = useMemo(() => {
    if (selectedCustomerId) {
      const byId = customersList.find((c) => c.id === selectedCustomerId);
      if (byId) return byId;
    }
    const clean = customerName.trim().toLowerCase();
    if (!clean) return null;
    return customersList.find((c) => c.name.trim().toLowerCase() === clean) || null;
  }, [customersList, selectedCustomerId, customerName]);

  const applySelectedCustomer = (customerId: string) => {
    setSelectedCustomerId(customerId);
    const matched = customersList.find((c) => c.id === customerId);
    if (!matched) {
      setCustomerName('');
      setCity('');
      setShippingAddress('');
      return;
    }
    setCustomerName(matched.name);
    setCity(matched.city || '');
    setShippingAddress(matched.billingAddress || '');
  };

  const getCartQtyForItem = (itemId: string) =>
    cart.filter((c) => c.itemId === itemId).reduce((sum, c) => sum + c.qty, 0);

  const handleAddToCart = (item: InventoryItem) => {
    setErrorMsg('');
    setSuccessMsg('');
    const rawQty = Number(qtyInputs[item.id] ?? '1');
    const alreadyInCart = getCartQtyForItem(item.id);
    const availableStock = getAvailableStockForItem(item, db.sales);
    const guard = canAddQuantityToCart(availableStock, alreadyInCart, rawQty);
    if (!guard.ok) {
      const reserved = reservedByItem[item.id] || 0;
      setErrorMsg(
        reserved > 0
          ? `${guard.reason} (In Hand: ${item.inHand}, Reserved: ${reserved})`
          : guard.reason || 'Invalid quantity.',
      );
      return;
    }

    const mode = priceMode[item.id] || 'manual';
    const customNumeric =
      mode === 'manual' && customVal[item.id] === undefined
        ? item.salePricePkr
        : Number(customVal[item.id] || 0);
    const finalRate =
      mode === 'manual' && customVal[item.id] === undefined
        ? item.salePricePkr
        : calculatePricedRate(item.salePricePkr, mode, customNumeric);

    const costPkrAtSale = item.costPerGramPkr || 0;
    const amountPkr = Math.round(rawQty * finalRate);

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.itemId === item.id && c.ratePkr === finalRate,
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        const newQty = Number((copy[existingIdx].qty + rawQty).toFixed(3));
        copy[existingIdx] = {
          ...copy[existingIdx],
          qty: newQty,
          amountPkr: Math.round(newQty * finalRate),
        };
        return copy;
      }
      return [
        ...prev,
        {
          itemId: item.id,
          sku: item.sku,
          detail: item.name,
          qty: rawQty,
          unit: item.unit,
          basePricePkr: item.salePricePkr,
          ratePkr: finalRate,
          amountPkr,
          costPkrAtSale,
        },
      ];
    });
  };

  const handleUpdateCartPricing = (
    idx: number,
    mode: PricingMode,
    val: number,
  ) => {
    setCart((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const ratePkr = calculatePricedRate(line.basePricePkr, mode, val);
        return {
          ...line,
          ratePkr,
          amountPkr: Math.round(line.qty * ratePkr),
        };
      }),
    );
  };

  const subtotal = cart.reduce((sum, l) => sum + l.amountPkr, 0);
  const courierNum = Math.max(0, Number(courierCharges) || 0);
  const grandTotal = subtotal + courierNum;

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (cart.length === 0) {
      setErrorMsg('Cart is empty. Add at least one item before checkout.');
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg('Customer name is required.');
      return;
    }
    const cleanInvNo = invoiceNo.trim() || generateNextInvoiceNo(db.sales);
    const dupExists = db.sales.some(
      (s) => s.invoiceNo.toLowerCase() === cleanInvNo.toLowerCase(),
    );
    if (dupExists && (!isOwner || !ownerOverrideDup)) {
      setErrorMsg(
        isOwner
          ? `Duplicate Invoice No "${cleanInvNo}" detected. Enable Owner Override below or use a new number.`
          : `Duplicate Invoice No "${cleanInvNo}" is blocked for Staff.`,
      );
      return;
    }

    // Double-check available (In Hand - Reserved) stock lock right before committing
    for (const line of cart) {
      const stockItem = db.inventory.find((i) => i.id === line.itemId);
      if (!stockItem) {
        setErrorMsg(`Item ${line.sku} not found in inventory.`);
        return;
      }
      const available = getAvailableStockForItem(stockItem, db.sales);
      if (line.qty > available) {
        setErrorMsg(
          `Insufficient available stock for ${line.sku}. Available: ${available} (In Hand: ${stockItem.inHand}, Reserved: ${reservedByItem[stockItem.id] || 0}).`,
        );
        return;
      }
    }

    const paidNum = Math.max(0, Number(paidAmount) || 0);
    const effectiveShipping = resolveCheckoutShippingAddress(
      shippingAddress,
      selectedCustomer?.billingAddress,
    );
    const formattedDelivery = expectedDelivery ? fromInputDateValue(expectedDelivery) : '';
    const effectiveDispatched = dispatched && canDispatch;

    const newSale: SaleInvoice = {
      id: `sale_${Date.now()}`,
      invoiceNo: cleanInvNo,
      date: formatDateDDMMYYYY(),
      customerName: customerName.trim(),
      customerPhone: selectedCustomer?.phone || '',
      billingAddress: selectedCustomer?.billingAddress || '',
      city: city.trim(),
      shippingAddress: effectiveShipping,
      consignmentNo: consignmentNo.trim(),
      expectedDelivery: formattedDelivery,
      items: cart,
      subtotal,
      courierCharges: courierNum,
      grandTotal,
      paidAmount: paidNum,
      paymentMethod,
      dispatched: effectiveDispatched,
      stockDeducted: effectiveDispatched,
      returned: false,
      createdBy: currentUser.name,
      updatedAt: formatDateDDMMYYYY(),
    };

    onCompleteSale(newSale);
    setCart([]);
    setSelectedCustomerId('');
    setCustomerName('');
    setCity('');
    setShippingAddress('');
    setConsignmentNo('');
    setExpectedDelivery('');
    setPaidAmount('0');
    setDispatched(false);
    setOwnerOverrideDup(false);
    setInvoiceNo(generateNextInvoiceNo([...db.sales, newSale]));
    setSuccessMsg(
      effectiveDispatched
        ? `Invoice ${newSale.invoiceNo} saved as Dispatched and stock deducted.`
        : `Invoice ${newSale.invoiceNo} saved as Not Dispatched (stock reserved).`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Search & Stock Selection */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">New Sale &amp; Stock Search</h2>
            <p className="text-xs text-slate-400">
              In Hand stock is locked — over-selling is strictly blocked. Click item Code/Name for full detail &amp; photo.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search sale inventory"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search NA-003, ABMS-003, Name, Batch..."
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none min-h-[38px]"
              />
            </div>
            <select
              aria-label="Sort sale inventory"
              value={sortMode}
              onChange={(e) => {
                setSortMode(e.target.value as ItemSortMode);
                setColumnSort(null);
              }}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none min-h-[38px]"
            >
              {ITEM_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isUr ? opt.labelUr : opt.labelEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="max-h-[60vh] overflow-auto rounded-lg border border-[#243B61]/70">
          <table className="w-full text-[11px] text-left border-collapse min-w-[1080px]">
            <thead className="sticky top-0 z-10 bg-[#0A1628] shadow-md">
              <tr className="border-b-2 border-[#D4AF37]/40 text-[#D4AF37] bg-[#0A1628]">
                <th
                  onClick={() => toggleColumnSort('sku')}
                  className="py-1.5 px-2 whitespace-nowrap cursor-pointer select-none hover:text-white"
                >
                  Code/SKU {renderSortArrow('sku')}
                </th>
                <th
                  onClick={() => toggleColumnSort('category')}
                  className="py-1.5 px-2 whitespace-nowrap cursor-pointer select-none hover:text-white"
                >
                  Category {renderSortArrow('category')}
                </th>
                <th
                  onClick={() => toggleColumnSort('subCategory')}
                  className="py-1.5 px-2 whitespace-nowrap cursor-pointer select-none hover:text-white"
                >
                  Sub-Category {renderSortArrow('subCategory')}
                </th>
                <th
                  onClick={() => toggleColumnSort('shape')}
                  className="py-1.5 px-2 whitespace-nowrap cursor-pointer select-none hover:text-white"
                >
                  Shape {renderSortArrow('shape')}
                </th>
                <th
                  onClick={() => toggleColumnSort('size')}
                  className="py-1.5 px-2 whitespace-nowrap cursor-pointer select-none hover:text-white"
                >
                  Size {renderSortArrow('size')}
                </th>
                <th
                  onClick={() => toggleColumnSort('colour')}
                  className="py-1.5 px-2 whitespace-nowrap cursor-pointer select-none hover:text-white"
                >
                  Colour {renderSortArrow('colour')}
                </th>
                <th
                  onClick={() => toggleColumnSort('name')}
                  className="py-1.5 px-2 whitespace-nowrap cursor-pointer select-none hover:text-white max-w-[200px]"
                >
                  Item Name {renderSortArrow('name')}
                </th>
                <th
                  onClick={() => toggleColumnSort('stock')}
                  className="py-1.5 px-2 text-right whitespace-nowrap cursor-pointer select-none hover:text-white"
                >
                  Stock {renderSortArrow('stock')}
                </th>
                <th
                  onClick={() => toggleColumnSort('sale')}
                  className="py-1.5 px-2 text-right whitespace-nowrap cursor-pointer select-none hover:text-white"
                >
                  Last 30d Sale {renderSortArrow('sale')}
                </th>
                <th className="py-1.5 px-2 whitespace-nowrap">Status</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap">Price</th>
                <th className="py-1.5 px-2 whitespace-nowrap">Qty &amp; Pricing</th>
                <th className="py-1.5 px-2 sticky right-0 bg-[#0A1628] text-center whitespace-nowrap shadow-[-4px_0_8px_rgba(0,0,0,0.25)]">
                  Add
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredInventory.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-6 text-center text-slate-400">
                    No matching items found in inventory.
                  </td>
                </tr>
              ) : (
                (showCategoryGroups
                  ? groupedInventory
                  : [{ key: '__ALL__', label: '', items: filteredInventory }]
                ).map((grp) => {
                  const isCollapsed = showCategoryGroups && Boolean(collapsedCats[grp.key]);
                  return (
                    <React.Fragment key={grp.key}>
                      {showCategoryGroups && (
                        <tr
                          onClick={() =>
                            setCollapsedCats((prev) => ({ ...prev, [grp.key]: !prev[grp.key] }))
                          }
                          className="bg-[#0D1E38] border-y border-[#D4AF37]/30 cursor-pointer hover:bg-[#162C4E]"
                        >
                          <td colSpan={13} className="py-1 px-2 text-[11px] font-bold text-[#D4AF37] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                              --- {grp.label} ({grp.items.length}) ---
                            </span>
                          </td>
                        </tr>
                      )}
                      {!isCollapsed &&
                        grp.items.map((item) => {
                          const mode = priceMode[item.id] || 'manual';
                          const reserved = reservedByItem[item.id] || 0;
                          const available = Math.max(0, Number((item.inHand - reserved).toFixed(3)));
                          const sug = orderSuggestionByItemId.get(item.id);
                          const last30 = sug?.last30DaysSaleQty ?? 0;
                          const badge = getStatusBadge(sug?.status ?? 'no_sale');
                          return (
                            <tr
                              key={item.id}
                              className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/70"
                            >
                              <td
                                onClick={() => setDetailItem(item)}
                                className="py-1.5 px-2 font-mono-num font-semibold text-[#D4AF37] whitespace-nowrap cursor-pointer hover:underline"
                                title="Click for item details & photo"
                              >
                                {item.sku}
                              </td>
                              <td className="py-1.5 px-2 whitespace-nowrap text-slate-200">
                                {item.category || '—'}
                              </td>
                              <td className="py-1.5 px-2 whitespace-nowrap text-slate-300">
                                {item.subCategory || '—'}
                              </td>
                              <td className="py-1.5 px-2 whitespace-nowrap text-slate-300">
                                {item.shape || '—'}
                              </td>
                              <td className="py-1.5 px-2 whitespace-nowrap font-mono-num text-slate-200">
                                {item.size || '—'}
                              </td>
                              <td className="py-1.5 px-2 whitespace-nowrap text-slate-300">
                                {item.colour || '—'}
                              </td>
                              <td
                                onClick={() => setDetailItem(item)}
                                className="py-1.5 px-2 font-medium text-white whitespace-nowrap max-w-[200px] truncate cursor-pointer hover:text-[#D4AF37]"
                                title={item.name}
                              >
                                {item.name}
                              </td>
                              <td
                                className="py-1.5 px-2 text-right font-mono-num font-bold whitespace-nowrap"
                                title={`In Hand: ${item.inHand} | Reserved: ${reserved} | Available: ${available}`}
                              >
                                <span className={available > 0 ? 'text-emerald-300' : 'text-red-300'}>
                                  {item.inHand}{' '}
                                  <span className={`inline-block rounded px-1 py-0.5 text-[9px] font-bold ${getUnitBadgeClasses(item.unit)}`}>
                                    {normalizeUnitLabel(item.unit)}
                                  </span>
                                </span>
                                {reserved > 0 && (
                                  <span className="ms-1 text-[10px] font-semibold text-amber-300">
                                    (Av:{available})
                                  </span>
                                )}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono-num whitespace-nowrap text-slate-200">
                                {last30 > 0 ? `${last30}` : 'No Sale'}
                              </td>
                              <td className="py-1.5 px-2 whitespace-nowrap">
                                <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono-num text-white whitespace-nowrap">
                                {formatPKR(item.salePricePkr)}
                              </td>
                              <td className="py-1.5 px-2 whitespace-nowrap">
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    step="any"
                                    min="0.01"
                                    max={available}
                                    aria-label={`Quantity for ${item.sku}`}
                                    value={qtyInputs[item.id] ?? '1'}
                                    onChange={(e) =>
                                      setQtyInputs((p) => ({ ...p, [item.id]: e.target.value }))
                                    }
                                    className="w-12 rounded border border-[#243B61] bg-[#0A1628] px-1 py-0.5 text-[11px] font-mono-num text-white"
                                  />
                                  <select
                                    aria-label={`Pricing mode for ${item.sku}`}
                                    value={mode}
                                    onChange={(e) =>
                                      setPriceMode((p) => ({
                                        ...p,
                                        [item.id]: e.target.value as PricingMode,
                                      }))
                                    }
                                    className="rounded border border-[#243B61] bg-[#0A1628] px-1 py-0.5 text-[11px] text-white"
                                  >
                                    <option value="manual">Manual</option>
                                    <option value="+10%">+10%</option>
                                    <option value="+15%">+15%</option>
                                    <option value="+20%">+20%</option>
                                    <option value="custom%">Custom %</option>
                                  </select>
                                  {(mode === 'custom%' || mode === 'manual') && (
                                    <input
                                      type="number"
                                      aria-label={`Custom rate or percent for ${item.sku}`}
                                      placeholder={mode === 'custom%' ? '%' : String(item.salePricePkr)}
                                      value={customVal[item.id] ?? ''}
                                      onChange={(e) =>
                                        setCustomVal((p) => ({ ...p, [item.id]: e.target.value }))
                                      }
                                      className="w-14 rounded border border-[#243B61] bg-[#0A1628] px-1 py-0.5 text-[11px] font-mono-num text-white"
                                    />
                                  )}
                                </div>
                              </td>
                              <td className="py-1.5 px-2 sticky right-0 bg-[#13233F] shadow-[-4px_0_8px_rgba(0,0,0,0.25)] whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={available <= 0}
                                  onClick={() => handleAddToCart(item)}
                                  className="inline-flex items-center gap-0.5 rounded bg-[#D4AF37] px-2 py-1 text-[11px] font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-40 whitespace-nowrap"
                                >
                                  <Plus className="w-3 h-3" />
                                  Add
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cart & Checkout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl border border-[#243B61] bg-[#13233F] p-5">
          <h3 className="text-base font-bold text-white flex items-center gap-2 mb-3">
            <ShoppingCart className="w-4 h-4 text-[#D4AF37]" />
            Sale Cart ({cart.length})
          </h3>
          {cart.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              Cart is empty. Select an item above and click Add.
            </p>
          ) : (
            <div className="space-y-3">
              {cart.map((line, idx) => (
                <div
                  key={`${line.itemId}_${idx}`}
                  className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      <span className="font-mono-num text-[#D4AF37] mr-2">{line.sku}</span>
                      {line.detail}
                    </p>
                    <p className="text-xs text-slate-400 font-mono-num mt-0.5">
                      Qty: {line.qty} {line.unit} × {formatPKR(line.ratePkr)} ={' '}
                      <strong className="text-white">{formatPKR(line.amountPkr)}</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['+10%', '+15%', '+20%'] as const).map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleUpdateCartPricing(idx, pct, 0)}
                        className="rounded border border-[#243B61] bg-[#13233F] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#D4AF37]"
                      >
                        {pct}
                      </button>
                    ))}
                    <input
                      type="number"
                      aria-label={`Manual PKR rate for ${line.sku}`}
                      value={line.ratePkr}
                      onChange={(e) =>
                        handleUpdateCartPricing(idx, 'manual', Number(e.target.value) || 0)
                      }
                      className="w-24 rounded border border-[#243B61] bg-[#13233F] px-2 py-1 text-xs font-mono-num text-white"
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${line.sku} from cart`}
                      onClick={() => setCart((p) => p.filter((_, i) => i !== idx))}
                      className="p-1.5 text-slate-400 hover:text-red-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              <div className="border-t border-[#243B61] pt-3 flex justify-between text-sm font-bold text-white font-mono-num">
                <span>Items Subtotal:</span>
                <span>{formatPKR(subtotal)}</span>
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleCheckout}
          className="lg:col-span-5 rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-3"
        >
          <h3 className="text-base font-bold text-white">Checkout &amp; Invoice</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Invoice No</label>
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                readOnly={!isOwner}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
              />
            </div>
            <div>
              <label htmlFor="sale-customer-select" className="block text-xs text-slate-300 mb-1">
                Saved Customer
              </label>
              <select
                id="sale-customer-select"
                value={selectedCustomer?.id || ''}
                onChange={(e) => applySelectedCustomer(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
              >
                <option value="">-- Select Customer --</option>
                {customersList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.city ? `(${c.city})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sale-customer-input" className="block text-xs text-slate-300 mb-1">
                Customer Name *
              </label>
              <input
                id="sale-customer-input"
                type="text"
                list="abms-customer-options"
                value={customerName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomerName(val);
                  const matched = customersList.find(
                    (c) => c.name.trim().toLowerCase() === val.trim().toLowerCase(),
                  );
                  if (matched) {
                    if (matched.id !== selectedCustomerId) {
                      setSelectedCustomerId(matched.id);
                      setCity(matched.city || '');
                      setShippingAddress(matched.billingAddress || '');
                    }
                  } else {
                    setSelectedCustomerId('');
                  }
                }}
                placeholder="Select or type customer name"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
                required
              />
              <datalist id="abms-customer-options">
                {customersList.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="sale-city-input" className="block text-xs text-slate-300 mb-1">
                City
              </label>
              <input
                id="sale-city-input"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Bahawalpur"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
              />
            </div>
            <div>
              <label htmlFor="sale-courier-input" className="block text-xs text-slate-300 mb-1">
                Courier Charges (PKR)
              </label>
              <input
                id="sale-courier-input"
                type="number"
                min="0"
                value={courierCharges}
                onChange={(e) => setCourierCharges(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
              />
              <p className="mt-1 text-[10px] text-slate-400">
                {isUr
                  ? 'صرف کل رقم (Grand Total) میں جمع ہوگا — ادائیگی (Paid) میں نہیں۔'
                  : 'Added to Grand Total only — never counted as Paid.'}
              </p>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="sale-shipping-address" className="block text-xs text-slate-300">
                  Shipping Address (This invoice only)
                </label>
                {selectedCustomer?.billingAddress &&
                  shippingAddress.trim() !== selectedCustomer.billingAddress.trim() && (
                    <button
                      type="button"
                      onClick={() => setShippingAddress(selectedCustomer.billingAddress || '')}
                      className="text-[11px] font-semibold text-[#D4AF37] hover:underline"
                    >
                      Reset to Billing Address
                    </button>
                  )}
              </div>
              <textarea
                id="sale-shipping-address"
                rows={3}
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="Auto-filled from Billing Address (leave empty to use Billing Address)"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
              {selectedCustomer?.billingAddress && (
                <p className="text-[11px] text-slate-400 whitespace-pre-line">
                  Saved Billing Address: {selectedCustomer.billingAddress}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Consignment #</label>
              <input
                type="text"
                value={consignmentNo}
                onChange={(e) => setConsignmentNo(e.target.value)}
                placeholder="Leopards tracking #"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
              />
            </div>
            <div>
              <label htmlFor="sale-delivery-date" className="block text-xs text-slate-300 mb-1">
                Delivery Date
              </label>
              <input
                id="sale-delivery-date"
                type="date"
                value={expectedDelivery}
                onChange={(e) => setExpectedDelivery(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
              >
                <option value="Cash">Cash</option>
                <option value="Bank">Bank</option>
                <option value="JazzCash">JazzCash</option>
                <option value="EasyPaisa">Easypaisa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Paid Amount (PKR)</label>
              <input
                type="number"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
              />
              <p className="mt-1 text-[10px] text-slate-400">
                {isUr
                  ? 'صرف کسٹمر سے موصول شدہ رقم درج کریں (کورئیر چارجز نہیں)۔'
                  : 'Enter only payment received from customer (keep 0 if unpaid).'}
              </p>
              {courierNum > 0 && Math.round(Number(paidAmount) || 0) === Math.round(courierNum) && (
                <p className="mt-1 text-[10px] font-semibold text-amber-300">
                  {isUr
                    ? 'احتیاط: Paid رقم Courier Charges کے برابر ہے۔ اگر ادائیگی نہیں ملی تو Paid 0 رکھیں۔'
                    : 'Note: Paid equals Courier Charges. Courier Charges are NOT Paid — keep Paid at 0 if customer has not paid.'}
                </p>
              )}
            </div>
          </div>

          {canDispatch ? (
            <label className="flex items-center gap-2 text-xs text-slate-200 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={dispatched}
                onChange={(e) => setDispatched(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37]"
              />
              Mark as Dispatched now (deducts stock once, locked permanently)
            </label>
          ) : (
            <p className="text-[11px] text-amber-200/90 rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-2">
              New invoices will be saved as <strong>Not Dispatched</strong> (stock reserved). Only users with &quot;Can Dispatch Invoices&quot; permission can dispatch.
            </p>
          )}

          {isOwner && (
            <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
              <input
                type="checkbox"
                checked={ownerOverrideDup}
                onChange={(e) => setOwnerOverrideDup(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37]"
              />
              Owner Duplicate Invoice Override
            </label>
          )}

          <div className="rounded-lg bg-[#0A1628] border border-[#243B61] p-3 space-y-1.5 text-xs font-mono-num">
            <div className="flex items-center justify-between text-slate-300">
              <span>{isUr ? 'آئٹمز ٹوٹل:' : 'Total (Items):'}</span>
              <span>{formatPKR(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>{isUr ? 'کورئیر چارجز (+):' : 'Courier Charges (+):'}</span>
              <span>{formatPKR(courierNum)}</span>
            </div>
            <div className="flex items-center justify-between text-sm font-bold border-t border-[#243B61] pt-1.5">
              <span className="text-slate-200">Grand Total:</span>
              <span className="text-[#D4AF37]">{formatPKR(grandTotal)}</span>
            </div>
            <div className="flex items-center justify-between text-emerald-300">
              <span>{isUr ? 'ادا شدہ (Paid):' : 'Paid:'}</span>
              <span>{formatPKR(Math.max(0, Number(paidAmount) || 0))}</span>
            </div>
            <div className="flex items-center justify-between font-bold text-red-300">
              <span>{isUr ? 'باقی رقم (Balance Due):' : 'Balance Due:'}</span>
              <span>
                {formatPKR(Math.max(0, grandTotal - Math.max(0, Number(paidAmount) || 0)))}
              </span>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2" role="alert">
              {errorMsg}
            </p>
          )}
          {successMsg && (
            <p className="text-xs text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 rounded-lg px-3 py-2">
              {successMsg}
            </p>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-3 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[46px]"
          >
            <Check className="w-4 h-4" />
            Checkout &amp; Open Invoice
          </button>
        </form>
      </div>

      {/* Past Invoices */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Sale Invoices ({filteredPastSales.length})</h3>
            <p className="text-xs text-slate-400">
              Dispatched invoices are locked. Use the separate Sale Return section for returned goods.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter invoices by dispatch status"
              value={dispatchFilter}
              onChange={(e) =>
                setDispatchFilter(e.target.value as 'all' | 'dispatched' | 'not_dispatched')
              }
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[38px]"
            >
              <option value="all">All Statuses</option>
              <option value="dispatched">Dispatched</option>
              <option value="not_dispatched">Not Dispatched</option>
            </select>
            {canViewReturn && onOpenSaleReturnSection && (
              <button
                type="button"
                onClick={() => onOpenSaleReturnSection()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3 py-2 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/15 min-h-[38px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Open Sale Return
              </button>
            )}
          </div>
        </div>
        <div className="max-h-[60vh] overflow-auto rounded-lg border border-[#243B61]/70">
          <table className="w-full text-[11px] text-left border-collapse min-w-[920px]">
            <thead className="sticky top-0 z-10 bg-[#0A1628] shadow-md">
              <tr className="border-b-2 border-[#D4AF37]/40 bg-[#0A1628] text-[#D4AF37]">
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Invoice No</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Date</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Delivery Date</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Customer</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">City</th>
                <th className="py-2 px-2 bg-[#0A1628] text-right whitespace-nowrap">Grand Total</th>
                <th className="py-2 px-2 bg-[#0A1628] text-right whitespace-nowrap">Paid</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Dispatch &amp; Due</th>
                <th className="py-2 px-2 bg-[#0A1628] whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPastSales.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-400">
                    No invoices match this dispatch status filter.
                  </td>
                </tr>
              ) : (
                filteredPastSales.map((sale) => {
                  const retSummary = getInvoiceReturnSummary(sale, saleReturns);
                  const saleGrandTotal = getSaleGrandTotal(sale);
                  const due = getSaleBalanceDue(sale, retSummary.totalReturnedAmount);
                  return (
                    <tr key={sale.id} className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60">
                      <td className="py-1.5 px-2 font-mono-num font-bold text-[#D4AF37] whitespace-nowrap">
                        {sale.invoiceNo}
                      </td>
                      <td className="py-1.5 px-2 font-mono-num whitespace-nowrap">{sale.date}</td>
                      <td className="py-1.5 px-2 font-mono-num text-slate-200 whitespace-nowrap">
                        {sale.expectedDelivery || '—'}
                      </td>
                      <td
                        className="py-1.5 px-2 text-white font-medium whitespace-nowrap max-w-[180px] truncate"
                        title={sale.customerName}
                      >
                        {sale.customerName}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap">{sale.city || '—'}</td>
                      <td className="py-1.5 px-2 text-right font-mono-num font-semibold text-white whitespace-nowrap">
                        {formatPKR(saleGrandTotal)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono-num whitespace-nowrap">
                        {formatPKR(sale.paidAmount)}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {sale.dispatched ? (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                              <Lock className="w-2.5 h-2.5" /> Dispatched
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                              <Truck className="w-2.5 h-2.5" /> Not Dispatched
                            </span>
                          )}
                          <span className={`text-[10px] ${due > 0 ? 'text-red-300' : 'text-emerald-300'}`}>
                            {sale.paymentMethod} · Due: {formatPKR(due)}
                          </span>
                          {retSummary.isFullyReturned && (
                            <span className="text-[10px] font-semibold text-sky-300">
                              Full Ret.
                            </span>
                          )}
                          {retSummary.isPartiallyReturned && (
                            <span className="text-[10px] font-semibold text-sky-300">
                              Part Ret. (-{formatPKR(retSummary.totalReturnedAmount)})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(sale)}
                          className="inline-flex items-center gap-1 rounded bg-[#D4AF37] px-2.5 py-1 text-[11px] font-bold text-[#0A1628] hover:bg-[#c5a02e]"
                        >
                          <FileText className="w-3 h-3" />
                          Open
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ItemDetailModal
        item={detailItem}
        reservedQty={detailItem ? reservedByItem[detailItem.id] || 0 : 0}
        suggestion={detailItem ? orderSuggestionByItemId.get(detailItem.id) || null : null}
        isUr={isUr}
        onClose={() => setDetailItem(null)}
      />
    </div>
  );
};
