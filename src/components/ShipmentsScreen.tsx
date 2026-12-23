import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ABMSDatabase, FreightMode, ShipmentRecord, UserAccount } from '../types/abms';
import { formatPKR, getShipmentStatus } from '../utils/calculations';
import { formatDateDDMMYYYY, fromInputDateValue, toInputDateValue } from '../utils/dateUtils';
import { usePopupBackGuard, useUI } from '../utils/i18n';

interface ShipmentsScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onAddShipment: (sh: ShipmentRecord) => void;
  onUpdateShipment: (sh: ShipmentRecord) => void;
  onUpdateShipmentPaid: (id: string, paid: number) => void;
  onDeleteShipment: (id: string) => void;
}

export const ShipmentsScreen: React.FC<ShipmentsScreenProps> = ({
  db,
  currentUser,
  onAddShipment,
  onUpdateShipment,
  onUpdateShipmentPaid,
  onDeleteShipment,
}) => {
  const { language } = useUI();
  const isUr = language === 'ur';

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

  // Edit Shipment modal state
  const [editingShipment, setEditingShipment] = useState<ShipmentRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editMode, setEditMode] = useState<FreightMode>('By Sea');
  const [editBox, setEditBox] = useState('0');
  const [editWeight, setEditWeight] = useState('0');
  const [editDays, setEditDays] = useState('0');
  const [editDetail, setEditDetail] = useState('');
  const [editSupplier, setEditSupplier] = useState('');
  const [editRate, setEditRate] = useState('0');
  const [editAmount, setEditAmount] = useState('0');
  const [editPaid, setEditPaid] = useState('0');

  usePopupBackGuard('shipment_edit_modal', Boolean(editingShipment), () => setEditingShipment(null));

  const canDelete = currentUser.role === 'Owner' || currentUser.permissions.canDelete;
  const canEdit = currentUser.role === 'Owner' || currentUser.permissions.canEdit;

  const filtered = useMemo(() => {
    if (filterMode === 'All') return db.shipments;
    return db.shipments.filter((s) => s.mode === filterMode);
  }, [db.shipments, filterMode]);

  const editSupplierOptions = useMemo(() => {
    const base = [...(db.masterData.suppliers || [])];
    if (editSupplier && !base.includes(editSupplier)) {
      base.unshift(editSupplier);
    }
    return base;
  }, [db.masterData.suppliers, editSupplier]);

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

  const openEditModal = (sh: ShipmentRecord) => {
    setEditingShipment(sh);
    setEditDate(sh.date);
    setEditMode(sh.mode);
    setEditBox(String(sh.box ?? 0));
    setEditWeight(String(sh.weight ?? 0));
    setEditDays(String(sh.days ?? 0));
    setEditDetail(sh.detail || '');
    setEditSupplier(sh.supplier || '');
    setEditRate(String(sh.rate ?? 0));
    setEditAmount(String(sh.amount ?? 0));
    setEditPaid(String(sh.paid ?? 0));
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShipment || !editDetail.trim()) return;
    onUpdateShipment({
      ...editingShipment,
      date: editDate || editingShipment.date,
      mode: editMode,
      box: Math.max(0, Number(editBox) || 0),
      weight: Math.max(0, Number(editWeight) || 0),
      days: Math.max(0, Number(editDays) || 0),
      detail: editDetail.trim(),
      supplier: editSupplier.trim(),
      rate: Math.max(0, Number(editRate) || 0),
      amount: Math.max(0, Number(editAmount) || 0),
      paid: Math.max(0, Number(editPaid) || 0),
    });
    setEditingShipment(null);
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4"
      >
        <h2 className="text-lg font-bold text-white">
          {isUr ? 'شپمنٹ شامل کریں' : 'Add Shipment'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'تاریخ' : 'Date'}
            </label>
            <input
              type="date"
              value={toInputDateValue(date)}
              onChange={(e) => setDate(fromInputDateValue(e.target.value))}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'ذریعہ' : 'Mode'}
            </label>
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
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'دن' : 'Days'}
            </label>
            <input
              type="number"
              min="0"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'تفصیل *' : 'Detail *'}
            </label>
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
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'سپلائر' : 'Supplier'}
            </label>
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
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'ریٹ' : 'Rate'}
            </label>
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
          {isUr ? 'شپمنٹ محفوظ کریں' : 'Save Shipment'}
        </button>
      </form>

      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">
            {isUr ? 'شپمنٹس' : 'Shipments'} ({filtered.length})
          </h3>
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
          <table className="w-full text-xs text-start border-collapse min-w-[940px]">
            <thead>
              <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                <th className="py-2.5 px-3 text-start">{isUr ? 'تاریخ' : 'Date'}</th>
                <th className="py-2.5 px-3 text-start">{isUr ? 'ذریعہ' : 'Mode'}</th>
                <th className="py-2.5 px-3 text-end">Box</th>
                <th className="py-2.5 px-3 text-end">Weight</th>
                <th className="py-2.5 px-3 text-end">{isUr ? 'دن' : 'Days'}</th>
                <th className="py-2.5 px-3 text-start min-w-[200px]">{isUr ? 'تفصیل' : 'Detail'}</th>
                <th className="py-2.5 px-3 text-start">{isUr ? 'سپلائر' : 'Supplier'}</th>
                <th className="py-2.5 px-3 text-end">{isUr ? 'ریٹ' : 'Rate'}</th>
                <th className="py-2.5 px-3 text-end">Amount</th>
                <th className="py-2.5 px-3 text-end">Paid</th>
                <th className="py-2.5 px-3 text-start">Status</th>
                <th className="py-2.5 px-3 text-end">Actions</th>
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
                      <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">{sh.date}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{sh.mode}</td>
                      <td className="py-2.5 px-3 text-end font-mono-num">{sh.box}</td>
                      <td className="py-2.5 px-3 text-end font-mono-num">{sh.weight}</td>
                      <td className="py-2.5 px-3 text-end font-mono-num">{sh.days}</td>
                      <td className="py-2.5 px-3 text-white font-medium whitespace-pre-wrap break-words max-w-[300px]">
                        {sh.detail}
                      </td>
                      <td className="py-2.5 px-3">{sh.supplier}</td>
                      <td className="py-2.5 px-3 text-end font-mono-num">{formatPKR(sh.rate)}</td>
                      <td className="py-2.5 px-3 text-end font-mono-num text-white">{formatPKR(sh.amount)}</td>
                      <td className="py-2.5 px-3 text-end font-mono-num">
                        {canEdit ? (
                          <input
                            type="number"
                            min="0"
                            aria-label={`Paid amount for shipment ${sh.detail}`}
                            value={sh.paid}
                            onChange={(e) =>
                              onUpdateShipmentPaid(sh.id, Math.max(0, Number(e.target.value) || 0))
                            }
                            className="w-24 rounded border border-[#243B61] bg-[#0A1628] px-2 py-1 text-end font-mono-num text-white"
                          />
                        ) : (
                          formatPKR(sh.paid)
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-bold whitespace-nowrap ${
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
                        <div className="flex items-center justify-end gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              aria-label={`Edit shipment ${sh.detail}`}
                              title={isUr ? 'شپمنٹ ترمیم کریں' : 'Edit Shipment'}
                              onClick={() => openEditModal(sh)}
                              className="p-1.5 rounded border border-sky-500/40 text-sky-300 hover:bg-sky-950/60"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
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

      {/* Edit Shipment Modal */}
      {editingShipment && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-xl rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4 shadow-2xl my-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#D4AF37]">
                {isUr ? 'شپمنٹ ترمیم کریں' : 'Edit Shipment'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingShipment(null)}
                className="rounded-lg p-1 text-slate-300 hover:text-white hover:bg-[#0A1628]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'تاریخ' : 'Date'}
                </label>
                <input
                  type="date"
                  value={toInputDateValue(editDate)}
                  onChange={(e) => setEditDate(fromInputDateValue(e.target.value))}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'ذریعہ' : 'Mode'}
                </label>
                <select
                  value={editMode}
                  onChange={(e) => setEditMode(e.target.value as FreightMode)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  <option value="By Sea">By Sea</option>
                  <option value="By Air">By Air</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'سپلائر' : 'Supplier'}
                </label>
                <select
                  value={editSupplier}
                  onChange={(e) => setEditSupplier(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {editSupplierOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Box</label>
                <input
                  type="number"
                  min="0"
                  value={editBox}
                  onChange={(e) => setEditBox(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Weight (kg)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={editWeight}
                  onChange={(e) => setEditWeight(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'دن' : 'Days'}
                </label>
                <input
                  type="number"
                  min="0"
                  value={editDays}
                  onChange={(e) => setEditDays(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'تفصیل *' : 'Detail *'}
                </label>
                <textarea
                  rows={3}
                  value={editDetail}
                  onChange={(e) => setEditDetail(e.target.value)}
                  placeholder="Cargo description"
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white whitespace-pre-wrap break-words"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'ریٹ' : 'Rate'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Amount (PKR)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Paid (PKR)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={editPaid}
                  onChange={(e) => setEditPaid(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-300">
              {isUr
                ? 'منسلک کیری انوائسز اس شپمنٹ کی اپڈیٹ شدہ تفصیل خود بخود دکھائیں گی۔'
                : 'Any Carry Invoice linked to this Shipment will update automatically.'}
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingShipment(null)}
                className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#0A1628]"
              >
                {isUr ? 'منسوخ کریں' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e]"
              >
                {isUr ? 'تبدیلیاں محفوظ کریں' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
