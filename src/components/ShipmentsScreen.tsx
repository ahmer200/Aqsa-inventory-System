import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ABMSDatabase, FreightMode, ShipmentRecord, UserAccount } from '../types/abms';
import { formatPKR, getShipmentStatus } from '../utils/calculations';
import { formatDateDDMMYYYY, fromInputDateValue, toInputDateValue } from '../utils/dateUtils';

interface ShipmentsScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onAddShipment: (sh: ShipmentRecord) => void;
  onUpdateShipmentPaid: (id: string, paid: number) => void;
  onDeleteShipment: (id: string) => void;
}

export const ShipmentsScreen: React.FC<ShipmentsScreenProps> = ({
  db,
  currentUser,
  onAddShipment,
  onUpdateShipmentPaid,
  onDeleteShipment,
}) => {
  const [filterMode, setFilterMode] = useState<'All' | FreightMode>('All');
  const [date, setDate] = useState(formatDateDDMMYYYY());
  const [mode, setMode] = useState<FreightMode>('By Sea');
  const [box, setBox] = useState('1');
  const [weight, setWeight] = useState('0');
  const [days, setDays] = useState('0');
  const [detail, setDetail] = useState('');
  const [supplier, setSupplier] = useState(db.masterData.suppliers[0] || '');
  const [rate, setRate] = useState('0');
  const [amount, setAmount] = useState('0');
  const [paid, setPaid] = useState('0');

  const canDelete = currentUser.role === 'Owner' || currentUser.permissions.canDelete;
  const canEdit = currentUser.role === 'Owner' || currentUser.permissions.canEdit;

  const filtered = useMemo(() => {
    if (filterMode === 'All') return db.shipments;
    return db.shipments.filter((s) => s.mode === filterMode);
  }, [db.shipments, filterMode]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail.trim()) return;
    const sh: ShipmentRecord = {
      id: `ship_${Date.now()}`,
      date,
      mode,
      box: Math.max(0, Number(box) || 0),
      weight: Math.max(0, Number(weight) || 0),
      days: Math.max(0, Number(days) || 0),
      detail: detail.trim(),
      supplier: supplier.trim(),
      rate: Math.max(0, Number(rate) || 0),
      amount: Math.max(0, Number(amount) || 0),
      paid: Math.max(0, Number(paid) || 0),
    };
    onAddShipment(sh);
    setDetail('');
    setAmount('0');
    setPaid('0');
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4"
      >
        <h2 className="text-lg font-bold text-white">Add Shipment</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Date</label>
            <input
              type="date"
              value={toInputDateValue(date)}
              onChange={(e) => setDate(fromInputDateValue(e.target.value))}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as FreightMode)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            >
              <option value="By Sea">By Sea</option>
              <option value="By Air">By Air</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Box</label>
            <input
              type="number"
              min="0"
              value={box}
              onChange={(e) => setBox(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Weight (kg)</label>
            <input
              type="number"
              step="any"
              min="0"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Days</label>
            <input
              type="number"
              min="0"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">Detail *</label>
            <input
              type="text"
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Cargo description"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              required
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
            <label className="block text-xs text-slate-300 mb-1">Rate</label>
            <input
              type="number"
              min="0"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Amount (PKR)</label>
            <input
              type="number"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Paid (PKR)</label>
            <input
              type="number"
              min="0"
              value={paid}
              onChange={(e) => setPaid(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          Save Shipment
        </button>
      </form>

      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">Shipments ({filtered.length})</h3>
          <div className="flex items-center gap-1 rounded-lg bg-[#0A1628] p-1 border border-[#243B61]">
            {(['All', 'By Sea', 'By Air'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMode(m)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  filterMode === m ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Mode</th>
                <th className="py-2.5 px-3 text-right">Box</th>
                <th className="py-2.5 px-3 text-right">Weight</th>
                <th className="py-2.5 px-3 text-right">Days</th>
                <th className="py-2.5 px-3">Detail</th>
                <th className="py-2.5 px-3">Supplier</th>
                <th className="py-2.5 px-3 text-right">Rate</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3 text-right">Paid</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-6 text-center text-slate-400">
                    No shipments recorded.
                  </td>
                </tr>
              ) : (
                filtered.map((sh) => {
                  const status = getShipmentStatus(sh.amount, sh.paid);
                  return (
                    <tr key={sh.id} className="border-b border-[#243B61]/70">
                      <td className="py-2.5 px-3 font-mono-num">{sh.date}</td>
                      <td className="py-2.5 px-3">{sh.mode}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{sh.box}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{sh.weight}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{sh.days}</td>
                      <td className="py-2.5 px-3 text-white font-medium">{sh.detail}</td>
                      <td className="py-2.5 px-3">{sh.supplier}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatPKR(sh.rate)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-white">{formatPKR(sh.amount)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {canEdit ? (
                          <input
                            type="number"
                            min="0"
                            aria-label={`Paid amount for shipment ${sh.detail}`}
                            value={sh.paid}
                            onChange={(e) =>
                              onUpdateShipmentPaid(sh.id, Math.max(0, Number(e.target.value) || 0))
                            }
                            className="w-24 rounded border border-[#243B61] bg-[#0A1628] px-2 py-1 text-right font-mono-num text-white"
                          />
                        ) : (
                          formatPKR(sh.paid)
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-bold ${
                          status === 'Paid'
                            ? 'text-emerald-300'
                            : status === 'Partial'
                            ? 'text-amber-300'
                            : 'text-red-400'
                        }`}
                      >
                        {status}
                      </td>
                      <td className="py-2.5 px-3">
                        {canDelete && (
                          <button
                            type="button"
                            aria-label={`Delete shipment ${sh.detail}`}
                            onClick={() => {
                              if (window.confirm(`Delete shipment "${sh.detail}"?`)) {
                                onDeleteShipment(sh.id);
                              }
                            }}
                            className="p-1.5 rounded border border-red-500/40 text-red-300 hover:bg-red-950/60"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
