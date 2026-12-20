import React, { useMemo, useRef, useState } from 'react';
import { FileText, Plus, Trash2, Upload } from 'lucide-react';
import { parseYuplifyOrdersFile } from '../services/excelExportService';
import type {
  ABMSDatabase,
  OnlineOrder,
  OnlineOrderStatus,
  OnlinePlatformId,
  UserAccount,
} from '../types/abms';
import { formatPKR } from '../utils/calculations';
import { formatDateDDMMYYYY } from '../utils/dateUtils';

interface OnlineOrdersScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onAddOrder: (order: OnlineOrder) => void;
  onImportYuplifyOrders: (orders: OnlineOrder[]) => void;
  onUpdateOrderStatus: (id: string, status: OnlineOrderStatus) => void;
  onCreateInvoiceFromOrder: (order: OnlineOrder) => void;
  onDeleteOrder: (id: string) => void;
}

const PLATFORMS: { id: 'all' | OnlinePlatformId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'daraz', label: 'Daraz' },
  { id: 'ebay', label: 'eBay' },
  { id: 'shopify', label: 'Shopify' },
  { id: 'yuplify', label: 'Yuplify' },
  { id: 'alibaba', label: 'Alibaba' },
];

export const OnlineOrdersScreen: React.FC<OnlineOrdersScreenProps> = ({
  db,
  currentUser,
  onAddOrder,
  onImportYuplifyOrders,
  onUpdateOrderStatus,
  onCreateInvoiceFromOrder,
  onDeleteOrder,
}) => {
  const [filter, setFilter] = useState<'all' | OnlinePlatformId>('all');
  const [platform, setPlatform] = useState<OnlinePlatformId>('daraz');
  const [orderId, setOrderId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [city, setCity] = useState('');
  const [itemDetail, setItemDetail] = useState('');
  const [amount, setAmount] = useState('');
  const [importNote, setImportNote] = useState('');
  const yuplifyRef = useRef<HTMLInputElement | null>(null);

  const canDelete = currentUser.role === 'Owner' || currentUser.permissions.canDelete;

  const filtered = useMemo(() => {
    if (filter === 'all') return db.onlineState.orders;
    return db.onlineState.orders.filter((o) => o.platform === filter);
  }, [db.onlineState.orders, filter]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, Number(amount) || 0);
    if (!orderId.trim() || !customerName.trim() || !itemDetail.trim() || amt <= 0) return;
    onAddOrder({
      id: `ord_${Date.now()}`,
      platform,
      orderId: orderId.trim(),
      date: formatDateDDMMYYYY(),
      customerName: customerName.trim(),
      city: city.trim(),
      itemDetail: itemDetail.trim(),
      amount: amt,
      status: 'Pending',
    });
    setOrderId('');
    setCustomerName('');
    setCity('');
    setItemDetail('');
    setAmount('');
  };

  const handleYuplifyFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const imported = await parseYuplifyOrdersFile(file);
    onImportYuplifyOrders(imported);
    setImportNote(`Imported ${imported.length} Yuplify order(s).`);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Online Orders</h2>
            <p className="text-xs text-slate-400">
              Manage Daraz, eBay, Shopify, Yuplify, and Alibaba orders and convert any order into an N.A GEM&apos;S invoice.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={() => yuplifyRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/15 px-3.5 py-2 text-xs font-semibold text-[#D4AF37] min-h-[40px]"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Yuplify Excel/CSV
            </button>
            <input
              ref={yuplifyRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleYuplifyFile}
              className="hidden"
            />
          </div>
        </div>

        {importNote && (
          <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">
            {importNote}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as OnlinePlatformId)}
            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
          >
            <option value="daraz">Daraz</option>
            <option value="ebay">eBay</option>
            <option value="shopify">Shopify</option>
            <option value="yuplify">Yuplify</option>
            <option value="alibaba">Alibaba</option>
          </select>
          <input
            type="text"
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            placeholder="Order ID *"
            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            required
          />
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Customer *"
            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            required
          />
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City"
            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
          />
          <input
            type="text"
            value={itemDetail}
            onChange={(e) => setItemDetail(e.target.value)}
            placeholder="Item *"
            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            required
          />
          <input
            type="number"
            min="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount PKR *"
            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            required
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[42px]"
        >
          <Plus className="w-4 h-4" />
          Add Online Order
        </button>
      </form>

      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">Order List ({filtered.length})</h3>
          <div className="flex flex-wrap gap-1 rounded-lg bg-[#0A1628] p-1 border border-[#243B61]">
            {PLATFORMS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setFilter(p.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                  filter === p.id ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                <th className="py-2.5 px-3">Platform</th>
                <th className="py-2.5 px-3">Order ID</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">City</th>
                <th className="py-2.5 px-3">Item</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-400">
                    No online orders yet. Add manually or import Yuplify spreadsheet.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => (
                  <tr key={ord.id} className="border-b border-[#243B61]/70">
                    <td className="py-2.5 px-3 uppercase font-semibold text-[#D4AF37]">
                      {ord.platform}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num">{ord.orderId}</td>
                    <td className="py-2.5 px-3 font-mono-num">{ord.date}</td>
                    <td className="py-2.5 px-3 text-white font-medium">{ord.customerName}</td>
                    <td className="py-2.5 px-3">{ord.city || '—'}</td>
                    <td className="py-2.5 px-3">{ord.itemDetail}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-white">
                      {formatPKR(ord.amount)}
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        aria-label={`Status for order ${ord.orderId}`}
                        value={ord.status}
                        onChange={(e) =>
                          onUpdateOrderStatus(ord.id, e.target.value as OnlineOrderStatus)
                        }
                        className="rounded border border-[#243B61] bg-[#0A1628] px-2 py-1 text-xs text-white"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Packed">Packed</option>
                        <option value="Shipped">Shipped</option>
                        <option value="Delivered">Delivered</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onCreateInvoiceFromOrder(ord)}
                          className="inline-flex items-center gap-1 rounded bg-[#D4AF37] px-2.5 py-1.5 text-[11px] font-bold text-[#0A1628]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {ord.linkedInvoiceNo ? `Open ${ord.linkedInvoiceNo}` : 'Invoice Banao'}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            aria-label={`Delete order ${ord.orderId}`}
                            onClick={() => {
                              if (window.confirm(`Delete online order ${ord.orderId}?`)) {
                                onDeleteOrder(ord.id);
                              }
                            }}
                            className="p-1.5 rounded border border-red-500/40 text-red-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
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
