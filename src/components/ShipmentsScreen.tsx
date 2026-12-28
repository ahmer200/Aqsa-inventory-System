import React, { useMemo, useState } from 'react';
import {
  Eye,
  FileText,
  Minus,
  Pencil,
  Plane,
  Plus,
  Search,
  Ship,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ABMSDatabase,
  CarryInvoice,
  FreightMode,
  ShipmentPartyEntry,
  ShipmentPartyItem,
  ShipmentRecord,
  UserAccount,
} from '../types/abms';
import {
  buildShipmentDetailSummary,
  computeShipmentPartyBoxWeight,
  computeShipmentTotalBoxWeight,
  formatPKR,
  generateNextShipmentNumber,
  getShipmentCode,
  getShipmentStatus,
  isStandardShipmentNumber,
  resolveShipmentPartyItemBoxWeight,
} from '../utils/calculations';
import { sortPartiesAZ } from '../utils/itemSort';
import { formatDateDDMMYYYY, fromInputDateValue, toInputDateValue } from '../utils/dateUtils';
import { usePopupBackGuard, useUI } from '../utils/i18n';

interface ShipmentsScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onAddShipment: (sh: ShipmentRecord) => void;
  onUpdateShipment: (sh: ShipmentRecord) => void;
  onUpdateShipmentPaid: (id: string, paid: number) => void;
  onDeleteShipment: (id: string) => void;
  onOpenCarryInvoice?: (invoiceNo: string) => void;
}

function makeEmptyItem(): ShipmentPartyItem {
  return {
    id: `spi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    detail: '',
    box: 0,
    weightKg: 0,
    qty: 0,
    rate: 0,
    amount: 0,
    remarks: '',
  };
}

function makeEmptyParty(partyName = ''): ShipmentPartyEntry {
  return {
    id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    partyName,
    items: [makeEmptyItem()],
    totalBox: 0,
    totalWeightKg: 0,
    totalAmount: 0,
  };
}

function cloneParties(parties: ShipmentPartyEntry[]): ShipmentPartyEntry[] {
  return parties.map((p) => {
    const items = (p.items || []).map((i) => {
      const bw = resolveShipmentPartyItemBoxWeight(i);
      return {
        ...i,
        box: bw.box,
        weightKg: bw.weightKg,
        qty: bw.weightKg,
      };
    });
    const totals = computeShipmentPartyBoxWeight({ items });
    return {
      ...p,
      items,
      totalBox: totals.totalBox,
      totalWeightKg: totals.totalWeightKg,
    };
  });
}

interface PartyBuilderProps {
  parties: ShipmentPartyEntry[];
  onChange: (next: ShipmentPartyEntry[]) => void;
  customerOptions: { id: string; name: string }[];
  inventoryOptions: { id: string; sku: string; name: string; unit: string; salePricePkr: number }[];
  isUr: boolean;
  datalistId: string;
}

const MultiPartyConsignmentBuilder: React.FC<PartyBuilderProps> = ({
  parties,
  onChange,
  customerOptions,
  inventoryOptions,
  isUr,
  datalistId,
}) => {
  const { totalBox: grandTotalBox, totalWeightKg: grandTotalWeightKg } =
    computeShipmentTotalBoxWeight(parties);

  const addPartyAfter = (index: number) => {
    const next = [...parties];
    next.splice(index + 1, 0, makeEmptyParty());
    onChange(next);
  };

  const removePartyAt = (index: number) => {
    if (parties.length <= 1) {
      onChange([makeEmptyParty()]);
      return;
    }
    onChange(parties.filter((_, i) => i !== index));
  };

  const updatePartyName = (index: number, name: string) => {
    const matched = customerOptions.find(
      (c) => c.name.trim().toLowerCase() === name.trim().toLowerCase(),
    );
    const next = parties.map((p, i) =>
      i === index
        ? {
            ...p,
            partyName: name,
            partyId: matched?.id,
          }
        : p,
    );
    onChange(next);
  };

  const addItemToParty = (partyIdx: number) => {
    const next = parties.map((p, i) =>
      i === partyIdx
        ? {
            ...p,
            items: [...p.items, makeEmptyItem()],
          }
        : p,
    );
    onChange(next);
  };

  const removeItemFromParty = (partyIdx: number, itemIdx: number) => {
    const next = parties.map((p, i) => {
      if (i !== partyIdx) return p;
      const items =
        p.items.length <= 1 ? [makeEmptyItem()] : p.items.filter((_, idx) => idx !== itemIdx);
      const totals = computeShipmentPartyBoxWeight({ items });
      return {
        ...p,
        items,
        totalBox: totals.totalBox,
        totalWeightKg: totals.totalWeightKg,
      };
    });
    onChange(next);
  };

  const updatePartyItem = (
    partyIdx: number,
    itemIdx: number,
    patch: Partial<ShipmentPartyItem>,
  ) => {
    const next = parties.map((p, i) => {
      if (i !== partyIdx) return p;
      const items = p.items.map((it, idx) => {
        if (idx !== itemIdx) return it;
        const merged = { ...it, ...patch };
        if (patch.weightKg !== undefined) {
          merged.qty = Math.max(0, Number(merged.weightKg) || 0);
        }
        return merged;
      });
      const totals = computeShipmentPartyBoxWeight({ items });
      return {
        ...p,
        items,
        totalBox: totals.totalBox,
        totalWeightKg: totals.totalWeightKg,
      };
    });
    onChange(next);
  };

  const handlePickInventoryItem = (partyIdx: number, itemIdx: number, invId: string) => {
    if (!invId) {
      updatePartyItem(partyIdx, itemIdx, { itemId: undefined, sku: undefined });
      return;
    }
    const found = inventoryOptions.find((x) => x.id === invId);
    if (!found) return;
    const current = parties[partyIdx]?.items[itemIdx];
    updatePartyItem(partyIdx, itemIdx, {
      itemId: found.id,
      sku: found.sku,
      detail: current?.detail?.trim() ? current.detail : `${found.sku} — ${found.name}`,
    });
  };

  return (
    <div className="space-y-3">
      <datalist id={datalistId}>
        {customerOptions.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>

      {parties.map((party, pIdx) => {
        const partyTotals = computeShipmentPartyBoxWeight(party);
        return (
          <div
            key={party.id}
            className="rounded-xl border border-[#2C4A78] bg-[#0A1628]/80 p-3 space-y-2.5"
          >
            {/* Party Header row with compact + and - buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center justify-center rounded-md bg-[#13233F] border border-[#D4AF37]/50 px-2 py-1 text-[11px] font-bold text-[#D4AF37] whitespace-nowrap shrink-0">
                {isUr ? `پارٹی ${pIdx + 1}` : `Party ${pIdx + 1}`}
              </span>
              <input
                type="text"
                list={datalistId}
                value={party.partyName}
                onChange={(e) => updatePartyName(pIdx, e.target.value)}
                placeholder={isUr ? 'پارٹی / کسٹمر کا نام لکھیں یا منتخب کریں...' : 'Type or select Party / Customer name...'}
                aria-label={`Party ${pIdx + 1} name`}
                className="flex-1 min-w-[200px] rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-1.5 text-sm text-white placeholder-slate-400 focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addPartyAfter(pIdx)}
                title={isUr ? 'نئی پارٹی شامل کریں' : 'Add Party'}
                aria-label={`Add party after Party ${pIdx + 1}`}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A1628] transition-colors shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => removePartyAt(pIdx)}
                title={isUr ? 'یہ پارٹی ہٹائیں' : 'Remove Party'}
                aria-label={`Remove Party ${pIdx + 1}`}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-red-500/40 bg-red-950/30 text-red-300 hover:bg-red-900/60 transition-colors shrink-0"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>

            {/* Party Detail Rows: Separate Box & Weight (KG) fields (Party Rate is entered ONLY in Carry Invoice) */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-[#243B61] text-[10px] uppercase tracking-wide text-slate-400">
                    <th className="py-1.5 px-1.5 text-start w-[32%]">
                      {isUr ? 'آئٹم / تفصیل' : 'Item / Detail'}
                    </th>
                    <th className="py-1.5 px-1.5 text-start w-[20%]">
                      {isUr ? 'اسٹاک لنک (اختیاری)' : 'Inventory Link (Opt)'}
                    </th>
                    <th className="py-1.5 px-1.5 text-end w-[12%]">
                      {isUr ? 'باکس (Box)' : 'Box'}
                    </th>
                    <th className="py-1.5 px-1.5 text-end w-[14%]">
                      {isUr ? 'وزن (KG)' : 'Weight (KG)'}
                    </th>
                    <th className="py-1.5 px-1.5 text-start w-[17%]">
                      {isUr ? 'ریمارکس' : 'Remarks'}
                    </th>
                    <th className="py-1.5 px-1 text-center w-[5%]">
                      <button
                        type="button"
                        onClick={() => addItemToParty(pIdx)}
                        title={isUr ? 'اس پارٹی میں آئٹم شامل کریں' : `Add item to Party ${pIdx + 1}`}
                        aria-label={`Add item row to Party ${pIdx + 1}`}
                        className="inline-flex items-center justify-center w-6 h-6 rounded border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A1628]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {party.items.map((item, iIdx) => (
                    <tr key={item.id} className="border-b border-[#243B61]/40">
                      <td className="py-1 px-1">
                        <input
                          type="text"
                          value={item.detail}
                          onChange={(e) => updatePartyItem(pIdx, iIdx, { detail: e.target.value })}
                          placeholder={isUr ? 'مثال: CZ White' : 'e.g. CZ White'}
                          aria-label={`Party ${pIdx + 1} item ${iIdx + 1} detail`}
                          className="w-full rounded border border-[#243B61] bg-[#13233F] px-2 py-1 text-xs text-white placeholder-slate-500"
                        />
                      </td>
                      <td className="py-1 px-1">
                        <select
                          value={item.itemId || ''}
                          onChange={(e) => handlePickInventoryItem(pIdx, iIdx, e.target.value)}
                          aria-label={`Party ${pIdx + 1} item ${iIdx + 1} inventory link`}
                          className="w-full rounded border border-[#243B61] bg-[#13233F] px-1.5 py-1 text-[11px] text-slate-200"
                        >
                          <option value="">{isUr ? '— کوئی نہیں —' : '— Optional —'}</option>
                          {inventoryOptions.map((inv) => (
                            <option key={inv.id} value={inv.id}>
                              {inv.sku} · {inv.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1 px-1">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={item.box ?? ''}
                          onChange={(e) =>
                            updatePartyItem(pIdx, iIdx, {
                              box: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          placeholder="0"
                          aria-label={`Party ${pIdx + 1} item ${iIdx + 1} box`}
                          className="w-full rounded border border-[#243B61] bg-[#13233F] px-2 py-1 text-end font-mono-num text-xs text-white"
                        />
                      </td>
                      <td className="py-1 px-1">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={item.weightKg ?? ''}
                          onChange={(e) =>
                            updatePartyItem(pIdx, iIdx, {
                              weightKg: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          placeholder="0"
                          aria-label={`Party ${pIdx + 1} item ${iIdx + 1} weight kg`}
                          className="w-full rounded border border-[#243B61] bg-[#13233F] px-2 py-1 text-end font-mono-num text-xs text-white"
                        />
                      </td>
                      <td className="py-1 px-1">
                        <input
                          type="text"
                          value={item.remarks || ''}
                          onChange={(e) => updatePartyItem(pIdx, iIdx, { remarks: e.target.value })}
                          placeholder={isUr ? 'نوٹ' : 'Remarks'}
                          aria-label={`Party ${pIdx + 1} item ${iIdx + 1} remarks`}
                          className="w-full rounded border border-[#243B61] bg-[#13233F] px-2 py-1 text-xs text-slate-200 placeholder-slate-500"
                        />
                      </td>
                      <td className="py-1 px-1 text-center">
                        <button
                          type="button"
                          onClick={() => removeItemFromParty(pIdx, iIdx)}
                          title={isUr ? 'یہ آئٹم ہٹائیں' : 'Remove item'}
                          aria-label={`Remove Party ${pIdx + 1} item ${iIdx + 1}`}
                          className="inline-flex items-center justify-center w-6 h-6 rounded border border-red-500/40 text-red-300 hover:bg-red-950/60"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Party Footer: Add item small + & Party Total Box / Weight */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#243B61]/50">
              <button
                type="button"
                onClick={() => addItemToParty(pIdx)}
                className="inline-flex items-center gap-1 rounded-md border border-[#243B61] bg-[#13233F] px-2 py-1 text-[11px] font-semibold text-[#D4AF37] hover:border-[#D4AF37]"
              >
                <Plus className="w-3 h-3" />
                {isUr ? 'مزید آئٹم' : 'Add Item'}
              </button>
              <div className="text-xs font-bold text-white font-mono-num">
                {isUr ? `پارٹی ${pIdx + 1} ٹوٹل:` : `Party ${pIdx + 1} Total:`}{' '}
                <span className="text-[#D4AF37]">
                  {partyTotals.totalBox} Box · {partyTotals.totalWeightKg} KG
                </span>
              </div>
            </div>
          </div>
        );
      })}

      {/* Auto Grand Total Box & Weight Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D4AF37]/50 bg-[#0A1628] px-4 py-2.5">
        <span className="text-xs font-semibold text-slate-300">
          {isUr ? `کل پارٹیز: ${parties.length}` : `Total Parties: ${parties.length}`}
        </span>
        <div className="flex flex-wrap items-center gap-4 text-sm font-extrabold font-mono-num">
          <span className="text-white">
            {isUr ? 'ٹوٹل باکس:' : 'Total Box:'}{' '}
            <span className="text-[#D4AF37]">{grandTotalBox}</span>
          </span>
          <span className="text-white">
            {isUr ? 'ٹوٹل وزن:' : 'Total Weight:'}{' '}
            <span className="text-[#D4AF37]">{grandTotalWeightKg} KG</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export const ShipmentsScreen: React.FC<ShipmentsScreenProps> = ({
  db,
  currentUser,
  onAddShipment,
  onUpdateShipment,
  onUpdateShipmentPaid,
  onDeleteShipment,
  onOpenCarryInvoice,
}) => {
  const { language } = useUI();
  const isUr = language === 'ur';

  const [filterMode, setFilterMode] = useState<'All' | FreightMode>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Create Consignment state — Mode MUST start unselected so user chooses By Sea (BS) or By Air (BA)
  const [date, setDate] = useState(formatDateDDMMYYYY());
  const [mode, setMode] = useState<FreightMode | null>(null);
  const [formError, setFormError] = useState<string>('');
  const [days, setDays] = useState('0');
  const [supplier, setSupplier] = useState(db.masterData.suppliers[0] || '');
  const [rate, setRate] = useState('0');
  const [paid, setPaid] = useState('0');
  const [parties, setParties] = useState<ShipmentPartyEntry[]>(() => [makeEmptyParty()]);

  // Auto-calculated Total Box & Total Weight from ALL parties (never manual mismatch!)
  const createTotals = useMemo(() => computeShipmentTotalBoxWeight(parties), [parties]);
  const carrierRateNum = Math.max(0, Number(rate) || 0);
  const carrierPayable = useMemo(
    () => Math.round(createTotals.totalWeightKg * carrierRateNum * 100) / 100,
    [createTotals.totalWeightKg, carrierRateNum],
  );
  const carrierPaidNum = Math.max(0, Number(paid) || 0);
  const carrierDue = Math.max(0, Math.round((carrierPayable - carrierPaidNum) * 100) / 100);

  // Edit Shipment modal state
  const [editingShipment, setEditingShipment] = useState<ShipmentRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editMode, setEditMode] = useState<FreightMode>('By Sea');
  const [editDays, setEditDays] = useState('0');
  const [editDetail, setEditDetail] = useState('');
  const [editSupplier, setEditSupplier] = useState('');
  const [editRate, setEditRate] = useState('0');
  const [editPaid, setEditPaid] = useState('0');
  const [editParties, setEditParties] = useState<ShipmentPartyEntry[]>([]);

  const editTotals = useMemo(() => computeShipmentTotalBoxWeight(editParties), [editParties]);
  const editCarrierRateNum = Math.max(0, Number(editRate) || 0);
  const editCarrierPayable = useMemo(
    () => Math.round(editTotals.totalWeightKg * editCarrierRateNum * 100) / 100,
    [editTotals.totalWeightKg, editCarrierRateNum],
  );
  const editCarrierDue = Math.max(
    0,
    Math.round((editCarrierPayable - Math.max(0, Number(editPaid) || 0)) * 100) / 100,
  );

  // Detail / Linked Invoices modal
  const [viewingShipmentId, setViewingShipmentId] = useState<string | null>(null);

  usePopupBackGuard('shipment_edit_modal', Boolean(editingShipment), () => setEditingShipment(null));
  usePopupBackGuard('shipment_view_modal', Boolean(viewingShipmentId), () => setViewingShipmentId(null));

  const canDelete = currentUser.role === 'Owner' || currentUser.permissions.canDelete;
  const canEdit = currentUser.role === 'Owner' || currentUser.permissions.canEdit;

  const customerOptions = useMemo(
    () => sortPartiesAZ(db.parties.filter((p) => p.type === 'customer')).map((c) => ({ id: c.id, name: c.name })),
    [db.parties],
  );

  const inventoryOptions = useMemo(
    () =>
      (db.inventory || []).map((it) => ({
        id: it.id,
        sku: it.sku,
        name: it.name,
        unit: it.unit,
        salePricePkr: it.salePricePkr,
      })),
    [db.inventory],
  );

  // Live preview of auto-generated Shipment Number (BS-DD-MM-YYYY-001 / BA-DD-MM-YYYY-001)
  const liveShipmentNumber = useMemo(() => {
    if (!mode) return '';
    return generateNextShipmentNumber(db.shipments, mode, date);
  }, [db.shipments, mode, date]);

  const viewingShipment = useMemo(
    () => (viewingShipmentId ? db.shipments.find((s) => s.id === viewingShipmentId) || null : null),
    [db.shipments, viewingShipmentId],
  );

  const getLinkedCarryInvoices = (sh: ShipmentRecord): CarryInvoice[] => {
    const code = getShipmentCode(sh).toUpperCase();
    return (db.carryInvoices || []).filter((ci) => {
      const ciNo = (ci.shipmentNumber || '').trim().toUpperCase();
      return (ci.linkedShipmentId && ci.linkedShipmentId === sh.id) || (code && ciNo === code);
    });
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.shipments.filter((s) => {
      if (filterMode !== 'All' && s.mode !== filterMode) return false;
      if (!q) return true;
      const shipCode = getShipmentCode(s).toLowerCase();
      const dashDate = (s.date || '').replace(/\./g, '-').toLowerCase();
      const partyText = (s.parties || [])
        .map((p) => `${p.partyName} ${(p.items || []).map((i) => i.detail).join(' ')}`)
        .join(' ')
        .toLowerCase();
      const hay = `${shipCode} ${s.shipmentNumber || ''} ${s.date} ${dashDate} ${s.mode} ${s.detail || ''} ${s.supplier || ''} ${partyText}`.toLowerCase();
      return hay.includes(q);
    });
  }, [db.shipments, filterMode, searchQuery]);

  const editSupplierOptions = useMemo(() => {
    const base = [...(db.masterData.suppliers || [])];
    if (editSupplier && !base.includes(editSupplier)) {
      base.unshift(editSupplier);
    }
    return base;
  }, [db.masterData.suppliers, editSupplier]);

  const editPreviewShipmentNumber = useMemo(() => {
    if (!editingShipment) return '';
    const existingNo = (editingShipment.shipmentNumber || '').trim().toUpperCase();
    const expectedPrefix = `${editMode === 'By Air' ? 'BA' : 'BS'}-${dateToDash(editDate || editingShipment.date)}-`;
    if (isStandardShipmentNumber(existingNo) && existingNo.startsWith(expectedPrefix)) {
      return existingNo;
    }
    return generateNextShipmentNumber(
      db.shipments,
      editMode,
      editDate || editingShipment.date,
      editingShipment.id,
    );
  }, [editingShipment, editMode, editDate, db.shipments]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode) {
      setFormError('By Sea ya By Air Select Karo!');
      return;
    }
    const cleanParties = parties
      .map((p) => {
        const cleanItems = (p.items || [])
          .filter(
            (i) =>
              i.detail.trim() ||
              (Number(i.box) || 0) > 0 ||
              (Number(i.weightKg) || 0) > 0,
          )
          .map((i) => {
            const bw = resolveShipmentPartyItemBoxWeight(i);
            return {
              ...i,
              box: bw.box,
              weightKg: bw.weightKg,
              qty: bw.weightKg,
              rate: 0,
              amount: 0,
            };
          });
        const totals = computeShipmentPartyBoxWeight({ items: cleanItems });
        return {
          ...p,
          partyName: p.partyName.trim(),
          items: cleanItems,
          totalBox: totals.totalBox,
          totalWeightKg: totals.totalWeightKg,
          totalAmount: 0,
        };
      })
      .filter((p) => p.partyName || p.items.length > 0);

    if (cleanParties.length === 0) {
      setFormError(
        isUr
          ? 'کم از کم ایک پارٹی اور آئٹم تفصیل درج کریں!'
          : 'Please enter at least one Party and Item detail!',
      );
      return;
    }
    setFormError('');

    const generatedNo = generateNextShipmentNumber(db.shipments, mode, date);
    const { totalBox, totalWeightKg } = computeShipmentTotalBoxWeight(cleanParties);
    const summaryDetail = buildShipmentDetailSummary(cleanParties);
    const cRate = Math.max(0, Number(rate) || 0);
    const cPayable = Math.round(totalWeightKg * cRate * 100) / 100;

    const sh: ShipmentRecord = {
      id: `ship_${Date.now()}`,
      shipmentNumber: generatedNo,
      date,
      mode,
      box: totalBox,
      weight: totalWeightKg,
      days: Math.max(0, Number(days) || 0),
      detail: summaryDetail || cleanParties.map((p) => p.partyName).join(', '),
      supplier: supplier.trim(),
      rate: cRate,
      amount: cPayable,
      paid: Math.max(0, Number(paid) || 0),
      parties: cleanParties,
      totalAmount: 0,
    };

    onAddShipment(sh);
    setMode(null);
    setParties([makeEmptyParty()]);
    setDays('0');
    setRate('0');
    setPaid('0');
    setFormError('');
  };

  const openEditModal = (sh: ShipmentRecord) => {
    setEditingShipment(sh);
    setEditDate(sh.date);
    setEditMode(sh.mode);
    setEditDays(String(sh.days ?? 0));
    setEditDetail(sh.detail || '');
    setEditSupplier(sh.supplier || '');
    setEditRate(String(sh.rate ?? 0));
    setEditPaid(String(sh.paid ?? 0));
    if (sh.parties && sh.parties.length > 0) {
      setEditParties(cloneParties(sh.parties));
    } else {
      const bw = resolveShipmentPartyItemBoxWeight({
        detail: sh.detail || '',
        box: Number(sh.box) || 0,
        weightKg: Number(sh.weight) || 0,
        qty: Number(sh.weight) || 0,
      });
      setEditParties([
        {
          id: `sp_${sh.id}_1`,
          partyName: '',
          items: [
            {
              id: `spi_${sh.id}_1`,
              detail: sh.detail || '',
              box: bw.box,
              weightKg: bw.weightKg,
              qty: bw.weightKg,
              rate: 0,
              amount: 0,
            },
          ],
          totalBox: bw.box,
          totalWeightKg: bw.weightKg,
          totalAmount: 0,
        },
      ]);
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShipment) return;
    const cleanParties = editParties
      .map((p) => {
        const cleanItems = (p.items || [])
          .filter(
            (i) =>
              i.detail.trim() ||
              (Number(i.box) || 0) > 0 ||
              (Number(i.weightKg) || 0) > 0,
          )
          .map((i) => {
            const bw = resolveShipmentPartyItemBoxWeight(i);
            return {
              ...i,
              box: bw.box,
              weightKg: bw.weightKg,
              qty: bw.weightKg,
              rate: 0,
              amount: 0,
            };
          });
        const totals = computeShipmentPartyBoxWeight({ items: cleanItems });
        return {
          ...p,
          partyName: p.partyName.trim(),
          items: cleanItems,
          totalBox: totals.totalBox,
          totalWeightKg: totals.totalWeightKg,
          totalAmount: 0,
        };
      })
      .filter((p) => p.partyName || p.items.length > 0);

    const { totalBox, totalWeightKg } = computeShipmentTotalBoxWeight(cleanParties);
    const summaryDetail = buildShipmentDetailSummary(cleanParties);
    const finalDetail = summaryDetail || editDetail.trim() || editingShipment.detail;
    const nextShipmentNumber = editPreviewShipmentNumber || editingShipment.shipmentNumber;
    const cRate = Math.max(0, Number(editRate) || 0);
    const cPayable = Math.round(totalWeightKg * cRate * 100) / 100;

    onUpdateShipment({
      ...editingShipment,
      shipmentNumber: nextShipmentNumber,
      date: editDate || editingShipment.date,
      mode: editMode,
      box: totalBox,
      weight: totalWeightKg,
      days: Math.max(0, Number(editDays) || 0),
      detail: finalDetail,
      supplier: editSupplier.trim(),
      rate: cRate,
      amount: cPayable,
      paid: Math.max(0, Number(editPaid) || 0),
      parties: cleanParties.length > 0 ? cleanParties : editingShipment.parties,
      totalAmount: 0,
    });
    setEditingShipment(null);
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4"
      >
        {/* Top Row: Heading + Live Shipment Number Preview */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-white">
            {isUr ? 'نئی کنسائنمنٹ / شپمنٹ بنائیں' : 'Create Consignment / Shipment'}
          </h2>
          {liveShipmentNumber ? (
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37] bg-[#0A1628] px-3.5 py-1.5 shadow">
              <span className="text-[11px] font-semibold text-slate-300">
                {isUr ? 'شپمنٹ نمبر:' : 'Shipment No:'}
              </span>
              <span className="font-mono-num text-sm font-extrabold tracking-wider text-[#D4AF37]">
                {liveShipmentNumber}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-200">
              {isUr ? 'By Sea ya By Air Select Karo!' : 'By Sea ya By Air Select Karo!'}
            </div>
          )}
        </div>

        {/* Mode Selection Buttons: By Sea (BS) | By Air (BA) */}
        <div className="grid grid-cols-2 gap-3 max-w-md">
          <button
            type="button"
            onClick={() => {
              setMode('By Sea');
              setFormError('');
            }}
            className={`flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-bold transition-all ${
              mode === 'By Sea'
                ? 'border-[#D4AF37] bg-[#1D4ED8] text-white shadow-lg shadow-blue-950/60'
                : 'border-[#243B61] bg-[#0A1628] text-slate-200 hover:border-[#D4AF37]/60'
            }`}
          >
            <Ship className="w-4 h-4" />
            <span>By Sea (BS)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('By Air');
              setFormError('');
            }}
            className={`flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-bold transition-all ${
              mode === 'By Air'
                ? 'border-[#D4AF37] bg-[#0284C7] text-white shadow-lg shadow-sky-950/60'
                : 'border-[#243B61] bg-[#0A1628] text-slate-200 hover:border-[#D4AF37]/60'
            }`}
          >
            <Plane className="w-4 h-4" />
            <span>By Air (BA)</span>
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/60 bg-red-950/60 px-3.5 py-2.5 text-sm font-bold text-red-200"
          >
            {formError}
          </div>
        )}

        {/* Shipment Header Metadata: Auto Total Box/Weight + Separate Carrier Rate/Payable */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'تاریخ' : 'Date'}
            </label>
            <input
              type="date"
              value={toInputDateValue(date)}
              onChange={(e) => setDate(fromInputDateValue(e.target.value))}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'سپلائر (اندرونی)' : 'Supplier (Internal)'}
            </label>
            <select
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-2 text-sm text-white min-h-[40px]"
            >
              {(db.masterData.suppliers || []).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#D4AF37] mb-1">
              {isUr ? 'ٹوٹل باکس (آٹو)' : 'Total Box (Auto)'}
            </label>
            <div className="w-full rounded-lg border border-[#D4AF37]/40 bg-[#0A1628]/80 px-3 py-2 text-sm font-mono-num font-bold text-[#D4AF37] min-h-[40px] flex items-center justify-end">
              {createTotals.totalBox}
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#D4AF37] mb-1">
              {isUr ? 'ٹوٹل وزن KG (آٹو)' : 'Total Weight KG (Auto)'}
            </label>
            <div className="w-full rounded-lg border border-[#D4AF37]/40 bg-[#0A1628]/80 px-3 py-2 text-sm font-mono-num font-bold text-[#D4AF37] min-h-[40px] flex items-center justify-end">
              {createTotals.totalWeightKg}
            </div>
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
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
            />
          </div>
          <div>
            <label className="block text-xs text-sky-300 mb-1">
              {isUr ? 'کیریئر ریٹ / KG' : 'Carrier Rate / KG'}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              placeholder="0"
              className="w-full rounded-lg border border-sky-500/40 bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
            />
          </div>
          <div>
            <label className="block text-xs text-emerald-300 mb-1">
              {isUr ? 'کیریئر ادا شدہ' : 'Carrier Paid'}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={paid}
              onChange={(e) => setPaid(e.target.value)}
              placeholder="0"
              className="w-full rounded-lg border border-emerald-500/40 bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
            />
          </div>
        </div>

        {/* Multi-Party Consignment Section */}
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#D4AF37]">
              {isUr
                ? 'کنسائنمنٹ پارٹیز (باکس اور وزن KG الگ الگ)'
                : 'Consignment Parties (Box & Weight KG)'}
            </h3>
            <span className="text-[11px] text-slate-400">
              {isUr
                ? 'پارٹی ریٹ صرف کیری انوائس میں درج ہوگا · کیریئر ریٹ الگ ہے'
                : 'Party Rate is entered ONLY in Carry Invoice · Separate from Carrier Rate'}
            </span>
          </div>
          <MultiPartyConsignmentBuilder
            parties={parties}
            onChange={setParties}
            customerOptions={customerOptions}
            inventoryOptions={inventoryOptions}
            isUr={isUr}
            datalistId="shipment-party-customers-add"
          />
        </div>

        {/* Carrier Payable Summary + Save */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#243B61]/60">
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono-num">
            <span className="text-slate-300">
              {isUr ? 'کیریئر بل (آٹو):' : 'Carrier Payable (Auto):'}{' '}
              <strong className="text-sky-300">{formatPKR(carrierPayable)}</strong>
              <span className="text-slate-500 ms-1">
                ({createTotals.totalWeightKg} KG × {formatPKR(carrierRateNum)})
              </span>
            </span>
            <span className="text-emerald-300">
              {isUr ? 'ادا شدہ:' : 'Paid:'} <strong>{formatPKR(carrierPaidNum)}</strong>
            </span>
            <span className={carrierDue > 0 ? 'text-red-300' : 'text-slate-400'}>
              {isUr ? 'باقی:' : 'Due:'} <strong>{formatPKR(carrierDue)}</strong>
            </span>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            {isUr ? 'شپمنٹ محفوظ کریں' : 'Save Shipment'}
          </button>
        </div>
      </form>

      {/* Shipments List */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">
            {isUr ? 'شپمنٹس' : 'Shipments'} ({filtered.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isUr
                    ? 'BS/BA نمبر، تاریخ یا پارٹی تلاش کریں...'
                    : 'Search BS/BA number, date, party...'
                }
                aria-label="Search shipments"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-1.5 text-xs text-white min-h-[36px]"
              />
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-[#0A1628] p-1 border border-[#243B61]">
              {(['All', 'By Sea', 'By Air'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFilterMode(m)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    filterMode === m ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start border-collapse min-w-[1060px]">
            <thead>
              <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                <th className="py-2.5 px-3 text-start whitespace-nowrap">
                  {isUr ? 'شپمنٹ نمبر' : 'Shipment Number'}
                </th>
                <th className="py-2.5 px-3 text-start whitespace-nowrap">{isUr ? 'تاریخ' : 'Date'}</th>
                <th className="py-2.5 px-3 text-start whitespace-nowrap">{isUr ? 'ذریعہ' : 'Mode'}</th>
                <th className="py-2.5 px-3 text-start whitespace-nowrap">{isUr ? 'پارٹیز' : 'Parties'}</th>
                <th className="py-2.5 px-3 text-start min-w-[210px]">{isUr ? 'تفصیل' : 'Detail'}</th>
                <th className="py-2.5 px-3 text-start whitespace-nowrap">{isUr ? 'سپلائر' : 'Supplier'}</th>
                <th className="py-2.5 px-3 text-end whitespace-nowrap">Box</th>
                <th className="py-2.5 px-3 text-end whitespace-nowrap">Weight (KG)</th>
                <th className="py-2.5 px-3 text-end whitespace-nowrap">{isUr ? 'کیریئر ریٹ' : 'Carrier Rate'}</th>
                <th className="py-2.5 px-3 text-end whitespace-nowrap">{isUr ? 'کیریئر بل' : 'Carrier Amount'}</th>
                <th className="py-2.5 px-3 text-end whitespace-nowrap">{isUr ? 'کیریئر ادا' : 'Carrier Paid'}</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">
                  {isUr ? 'انوائسز' : 'Invoices'}
                </th>
                <th className="py-2.5 px-3 text-start whitespace-nowrap">Status</th>
                <th className="py-2.5 px-3 text-end whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-6 text-center text-slate-400">
                    {isUr ? 'کوئی شپمنٹ موجود نہیں۔' : 'No shipments recorded.'}
                  </td>
                </tr>
              ) : (
                filtered.map((sh) => {
                  const status = getShipmentStatus(sh.amount, sh.paid);
                  const shipNo = getShipmentCode(sh);
                  const linkedInvoices = getLinkedCarryInvoices(sh);
                  const partyNames = (sh.parties || [])
                    .map((p) => p.partyName)
                    .filter(Boolean);
                  return (
                    <tr key={sh.id} className="border-b border-[#243B61]/70 hover:bg-[#0A1628]/40">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setViewingShipmentId(sh.id)}
                          className="font-mono-num font-bold text-[#D4AF37] hover:underline"
                        >
                          {shipNo}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">{sh.date}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
                            sh.mode === 'By Air'
                              ? 'bg-sky-900/60 text-sky-200 border border-sky-500/40'
                              : 'bg-blue-900/60 text-blue-200 border border-blue-500/40'
                          }`}
                        >
                          {sh.mode === 'By Air' ? 'BA' : 'BS'} · {sh.mode}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-200 max-w-[160px] truncate" title={partyNames.join(', ')}>
                        {partyNames.length > 0 ? partyNames.join(', ') : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-white font-medium whitespace-pre-wrap break-words max-w-[260px]">
                        {sh.detail}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-300">
                        {sh.supplier || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-num">{sh.box}</td>
                      <td className="py-2.5 px-3 text-end font-mono-num">{sh.weight}</td>
                      <td className="py-2.5 px-3 text-end font-mono-num text-sky-300 whitespace-nowrap">
                        {formatPKR(sh.rate)}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-num text-white whitespace-nowrap">
                        {formatPKR(sh.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-num">
                        {canEdit ? (
                          <input
                            type="number"
                            min="0"
                            aria-label={`Paid amount for shipment ${shipNo}`}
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
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setViewingShipmentId(sh.id)}
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold border ${
                            linkedInvoices.length > 0
                              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                              : 'border-[#243B61] bg-[#0A1628] text-slate-400'
                          }`}
                        >
                          <FileText className="w-3 h-3" />
                          {linkedInvoices.length}
                        </button>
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
                          <button
                            type="button"
                            aria-label={`View shipment ${shipNo}`}
                            title={isUr ? 'تفصیل اور لنکڈ انوائسز' : 'View Detail & Linked Invoices'}
                            onClick={() => setViewingShipmentId(sh.id)}
                            className="p-1.5 rounded border border-[#243B61] text-slate-200 hover:border-[#D4AF37]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              aria-label={`Edit shipment ${shipNo}`}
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
                              aria-label={`Delete shipment ${shipNo}`}
                              onClick={() => {
                                if (window.confirm(`Delete shipment "${shipNo}"?`)) {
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

      {/* Shipment Detail & Linked Carry Invoices Modal (Owner/Admin internal view) */}
      {viewingShipment && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
        >
          <div className="w-full max-w-3xl rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4 shadow-2xl my-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#D4AF37] font-mono-num">
                  {getShipmentCode(viewingShipment)} — {viewingShipment.mode}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {viewingShipment.date} · Supplier (Internal):{' '}
                  <strong className="text-white">{viewingShipment.supplier || '—'}</strong> · Box:{' '}
                  {viewingShipment.box} · Weight: {viewingShipment.weight} kg
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingShipmentId(null)}
                className="rounded-lg p-1 text-slate-300 hover:text-white hover:bg-[#0A1628]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Carrier Payable Bar (strictly separate from Party Carry Invoices) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg border border-sky-500/30 bg-[#0A1628] p-3 text-xs font-mono-num">
              <div>
                <div className="text-[10px] text-slate-400 font-sans">
                  {isUr ? 'کیریئر ریٹ / KG' : 'Carrier Rate / KG'}
                </div>
                <div className="font-bold text-sky-300">{formatPKR(viewingShipment.rate)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-sans">
                  {isUr ? 'کیریئر بل' : 'Carrier Payable'}
                </div>
                <div className="font-bold text-white">{formatPKR(viewingShipment.amount)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-sans">
                  {isUr ? 'کیریئر ادا شدہ' : 'Carrier Paid'}
                </div>
                <div className="font-bold text-emerald-300">{formatPKR(viewingShipment.paid)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-sans">
                  {isUr ? 'کیریئر باقی' : 'Carrier Due'}
                </div>
                <div
                  className={`font-bold ${
                    Math.max(0, (viewingShipment.amount || 0) - (viewingShipment.paid || 0)) > 0
                      ? 'text-red-300'
                      : 'text-slate-400'
                  }`}
                >
                  {formatPKR(Math.max(0, (viewingShipment.amount || 0) - (viewingShipment.paid || 0)))}
                </div>
              </div>
            </div>

            {/* Consignment Parties Breakdown (Box & Weight KG only — Party Rate lives in Carry Invoice) */}
            {viewingShipment.parties && viewingShipment.parties.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wide">
                  {isUr ? 'کنسائنمنٹ پارٹیز' : 'Consignment Parties'}
                </h4>
                <div className="grid grid-cols-1 gap-2">
                  {viewingShipment.parties.map((p, idx) => {
                    const pTotals = computeShipmentPartyBoxWeight(p);
                    return (
                      <div
                        key={p.id}
                        className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white">
                            Party {idx + 1}: {p.partyName || '—'}
                          </span>
                          <span className="font-mono-num font-bold text-[#D4AF37]">
                            {pTotals.totalBox} Box · {pTotals.totalWeightKg} KG
                          </span>
                        </div>
                        <ul className="space-y-0.5 text-slate-300">
                          {(p.items || []).map((it) => {
                            const bw = resolveShipmentPartyItemBoxWeight(it);
                            return (
                              <li key={it.id} className="flex items-center justify-between gap-2">
                                <span>
                                  {it.detail} {it.remarks ? `(${it.remarks})` : ''}
                                </span>
                                <span className="font-mono-num whitespace-nowrap text-slate-200">
                                  {bw.box} Box · {bw.weightKg} KG
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Linked Carry Invoices */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wide">
                {isUr ? 'منسلک کیری انوائسز (پارٹی حساب الگ)' : 'Linked Carry Invoices (Party Receivable)'}
              </h4>
              {(() => {
                const linked = getLinkedCarryInvoices(viewingShipment);
                if (linked.length === 0) {
                  return (
                    <p className="text-xs text-slate-400 rounded-lg border border-[#243B61] bg-[#0A1628] p-3">
                      {isUr
                        ? 'اس شپمنٹ سے ابھی کوئی کیری انوائس نہیں بنی۔'
                        : 'No Carry Invoices created for this Shipment yet.'}
                    </p>
                  );
                }
                return (
                  <div className="overflow-x-auto rounded-lg border border-[#243B61]">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#0A1628] text-[#D4AF37] border-b border-[#243B61]">
                          <th className="py-2 px-3 text-start">Invoice No</th>
                          <th className="py-2 px-3 text-start">Party</th>
                          <th className="py-2 px-3 text-end">Box / KG</th>
                          <th className="py-2 px-3 text-end">Amount</th>
                          <th className="py-2 px-3 text-end">Paid / Due</th>
                        </tr>
                      </thead>
                      <tbody>
                        {linked.map((ci) => {
                          const paidAmt = Number(ci.paidAmount) || 0;
                          const dueAmt = Math.max(0, (Number(ci.amount) || 0) - paidAmt);
                          return (
                            <tr
                              key={ci.id}
                              onClick={() => {
                                if (onOpenCarryInvoice) {
                                  setViewingShipmentId(null);
                                  onOpenCarryInvoice(ci.invoiceNo);
                                }
                              }}
                              className={`border-b border-[#243B61]/60 bg-[#0A1628]/40 ${
                                onOpenCarryInvoice ? 'cursor-pointer hover:bg-[#1A2F52]' : ''
                              }`}
                            >
                              <td className="py-2 px-3 font-mono-num font-bold text-[#D4AF37] underline-offset-2 hover:underline">
                                {ci.invoiceNo}
                              </td>
                              <td className="py-2 px-3 text-slate-200">
                                {ci.linkedShipmentPartyName || ci.customerName}
                              </td>
                              <td className="py-2 px-3 text-end font-mono-num text-slate-200 whitespace-nowrap">
                                {ci.boxCount} Box · {ci.totalWeightKg} KG
                              </td>
                              <td className="py-2 px-3 text-end font-mono-num text-white whitespace-nowrap">
                                {formatPKR(ci.amount)}
                              </td>
                              <td className="py-2 px-3 text-end font-mono-num whitespace-nowrap">
                                <span className="text-emerald-300">{formatPKR(paidAmt)}</span>
                                <span className="text-slate-500"> / </span>
                                <span className={dueAmt > 0 ? 'text-red-300 font-bold' : 'text-slate-400'}>
                                  {formatPKR(dueAmt)}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Edit Shipment Modal */}
      {editingShipment && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-4xl rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-bold text-[#D4AF37]">
                  {isUr ? 'شپمنٹ ترمیم کریں' : 'Edit Shipment'}
                </h3>
                <span className="font-mono-num text-xs font-bold rounded border border-[#D4AF37]/60 bg-[#0A1628] px-2.5 py-1 text-[#D4AF37]">
                  {editPreviewShipmentNumber}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingShipment(null)}
                className="rounded-lg p-1 text-slate-300 hover:text-white hover:bg-[#0A1628]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'تاریخ' : 'Date'}
                </label>
                <input
                  type="date"
                  value={toInputDateValue(editDate)}
                  onChange={(e) => setEditDate(fromInputDateValue(e.target.value))}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'ذریعہ' : 'Mode'}
                </label>
                <select
                  value={editMode}
                  onChange={(e) => setEditMode(e.target.value as FreightMode)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
                >
                  <option value="By Sea">By Sea (BS)</option>
                  <option value="By Air">By Air (BA)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'سپلائر (اندرونی)' : 'Supplier (Internal)'}
                </label>
                <select
                  value={editSupplier}
                  onChange={(e) => setEditSupplier(e.target.value)}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
                >
                  {editSupplierOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#D4AF37] mb-1">
                  {isUr ? 'ٹوٹل باکس (آٹو)' : 'Total Box (Auto)'}
                </label>
                <div className="w-full rounded-lg border border-[#D4AF37]/40 bg-[#0A1628]/80 px-3 py-2 text-sm font-mono-num font-bold text-[#D4AF37] min-h-[40px] flex items-center justify-end">
                  {editTotals.totalBox}
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#D4AF37] mb-1">
                  {isUr ? 'ٹوٹل وزن KG (آٹو)' : 'Total Weight KG (Auto)'}
                </label>
                <div className="w-full rounded-lg border border-[#D4AF37]/40 bg-[#0A1628]/80 px-3 py-2 text-sm font-mono-num font-bold text-[#D4AF37] min-h-[40px] flex items-center justify-end">
                  {editTotals.totalWeightKg}
                </div>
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
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-xs text-sky-300 mb-1">
                  {isUr ? 'کیریئر ریٹ / KG' : 'Carrier Rate / KG'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                  className="w-full rounded-lg border border-sky-500/40 bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-xs text-emerald-300 mb-1">
                  {isUr ? 'کیریئر ادا شدہ' : 'Carrier Paid'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={editPaid}
                  onChange={(e) => setEditPaid(e.target.value)}
                  className="w-full rounded-lg border border-emerald-500/40 bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#D4AF37]">
                {isUr ? 'کنسائنمنٹ پارٹیز (باکس اور وزن KG)' : 'Consignment Parties (Box & Weight KG)'}
              </h4>
              <MultiPartyConsignmentBuilder
                parties={editParties}
                onChange={setEditParties}
                customerOptions={customerOptions}
                inventoryOptions={inventoryOptions}
                isUr={isUr}
                datalistId="shipment-party-customers-edit"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#243B61]/60">
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
                <span className="text-slate-300">
                  {isUr ? 'کیریئر بل (آٹو):' : 'Carrier Payable:'}{' '}
                  <strong className="text-sky-300">{formatPKR(editCarrierPayable)}</strong>
                </span>
                <span className={editCarrierDue > 0 ? 'text-red-300' : 'text-slate-400'}>
                  {isUr ? 'باقی:' : 'Due:'} <strong>{formatPKR(editCarrierDue)}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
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
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

function dateToDash(dateDDMMYYYY: string): string {
  return (dateDDMMYYYY || '').trim().replace(/[./]/g, '-');
}
