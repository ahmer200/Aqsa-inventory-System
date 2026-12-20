import React, { useMemo, useRef, useState } from 'react';
import { Download, Edit3, QrCode, Search, Trash2, Upload, X } from 'lucide-react';
import {
  downloadSampleInventoryExcel,
  exportInventoryExcel,
  parseBulkInventoryFile,
} from '../services/excelExportService';
import type { ABMSDatabase, FreightMode, InventoryItem, UserAccount } from '../types/abms';
import {
  calcCostPkr,
  calcRmbTotal,
  computeReservedStockByItem,
  formatCategoryWithSub,
  formatPKR,
  getSubCategoriesForCategory,
} from '../utils/calculations';
import { formatDateDDMMYYYY } from '../utils/dateUtils';

interface InventoryScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onUpdateRmbRate: (rate: number) => void;
  onImportBulkItems: (items: InventoryItem[], skipped: string[]) => void;
  onUpdateItem: (item: InventoryItem) => void;
  onDeleteItem: (itemId: string) => void;
  onOpenSticker: (item: InventoryItem) => void;
}

export const InventoryScreen: React.FC<InventoryScreenProps> = ({
  db,
  currentUser,
  onUpdateRmbRate,
  onImportBulkItems,
  onUpdateItem,
  onDeleteItem,
  onOpenSticker,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [subCategoryFilter, setSubCategoryFilter] = useState('All');
  const [rmbInput, setRmbInput] = useState(String(db.settings.rmbRate));
  const [importSummary, setImportSummary] = useState('');
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const canEdit = currentUser.role === 'Owner' || currentUser.permissions.canEdit;
  const canDelete = currentUser.role === 'Owner' || currentUser.permissions.canDelete;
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.inventory.filter((it) => {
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
      if (!q) return true;
      return [
        it.sku,
        it.name,
        it.category,
        it.subCategory,
        it.colour,
        it.size,
        it.batch,
        it.supplier,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [db.inventory, search, categoryFilter, subCategoryFilter]);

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

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const existing = new Set(db.inventory.map((i) => i.sku.toUpperCase()));
    const { added, skipped } = await parseBulkInventoryFile(file, existing);
    onImportBulkItems(added, skipped);
    setImportSummary(
      `Import complete: Added ${added.length} item(s), Skipped ${skipped.length} duplicate SKU(s)${
        skipped.length > 0 ? ` (${skipped.join(', ')})` : ''
      }.`,
    );
    e.target.value = '';
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim()) return;
    onUpdateItem({
      ...editingItem,
      name: editingItem.name.trim(),
      subCategory: (editingItem.subCategory || '').trim(),
      batch: editingItem.batch.trim(),
      remarks: editingItem.remarks.trim(),
      updatedAt: formatDateDDMMYYYY(),
    });
    setEditingItem(null);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Inventory ({db.inventory.length} SKUs)</h2>
            <p className="text-xs text-slate-400">
              Cost PKR = (Cent + Freight) × RMB Rate. Low stock highlighted at &le; {db.settings.lowStockLimit}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadSampleInventoryExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
              Download Sample Excel
            </button>

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/15 px-3 py-2 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/25 min-h-[40px]"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Bulk Excel/CSV
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileImport}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => exportInventoryExcel(db)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              Export Inventory Excel
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search inventory"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, Name, Batch, Colour..."
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>

            <select
              aria-label="Filter stock by Category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setSubCategoryFilter('All');
              }}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[42px]"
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
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[42px]"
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

          <div className="flex items-center gap-2">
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
              className="w-24 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
            />
            <button
              type="button"
              onClick={handleRmbSave}
              className="rounded-lg border border-[#D4AF37] px-3 py-2 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/15 min-h-[40px]"
            >
              Apply
            </button>
          </div>
        </div>

        {importSummary && (
          <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">
            {importSummary}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse min-w-[980px]">
          <thead>
            <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
              <th className="py-2.5 px-3">SKU</th>
              <th className="py-2.5 px-3">Name</th>
              <th className="py-2.5 px-3">Category / Sub-Category</th>
              <th className="py-2.5 px-3 text-right">In Hand</th>
              <th className="py-2.5 px-3 text-right">Reserved</th>
              <th className="py-2.5 px-3 text-right">Available</th>
              <th className="py-2.5 px-3 text-right">Cent</th>
              <th className="py-2.5 px-3 text-right">RMB Total</th>
              <th className="py-2.5 px-3">Freight</th>
              <th className="py-2.5 px-3 text-right">Cost PKR</th>
              <th className="py-2.5 px-3">Batch</th>
              <th className="py-2.5 px-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-6 text-center text-slate-400">
                  No inventory records match your search or category filters.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const reserved = reservedByItem[item.id] || 0;
                const available = Math.max(0, Number((item.inHand - reserved).toFixed(3)));
                const isLow = item.inHand <= db.settings.lowStockLimit;
                const rmbTotal = calcRmbTotal(item.inHand, item.centRmb);
                const costPkr = calcCostPkr(item.centRmb, item.freight, db.settings.rmbRate);
                return (
                  <tr key={item.id} className="border-b border-[#243B61]/70">
                    <td className="py-2.5 px-3 font-mono-num font-bold text-[#D4AF37]">
                      {item.sku}
                    </td>
                    <td className="py-2.5 px-3 text-white font-medium">{item.name}</td>
                    <td className="py-2.5 px-3 text-slate-200">
                      {formatCategoryWithSub(item.category, item.subCategory)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono-num font-bold ${
                        isLow ? 'text-red-400' : 'text-emerald-300'
                      }`}
                    >
                      {item.inHand} {item.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-amber-300">
                      {reserved > 0 ? `${reserved} ${item.unit}` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-sky-300">
                      {available} {item.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{item.centRmb}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {rmbTotal.toLocaleString('en-PK')}
                    </td>
                    <td className="py-2.5 px-3">
                      Freight {item.freight} {item.freightMode}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-white font-semibold">
                      {formatPKR(costPkr)}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num">{item.batch || '—'}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`QR Sticker for ${item.sku}`}
                          onClick={() => onOpenSticker(item)}
                          className="p-1.5 rounded border border-[#243B61] text-[#D4AF37] hover:border-[#D4AF37]"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            aria-label={`Edit ${item.sku}`}
                            onClick={() => setEditingItem({ ...item })}
                            className="p-1.5 rounded border border-[#243B61] text-slate-200 hover:border-[#D4AF37]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            aria-label={`Delete ${item.sku}`}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Delete inventory item ${item.sku} (${item.name})?`,
                                )
                              ) {
                                onDeleteItem(item.id);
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
                  Select Category first; Sub-Category options automatically filter to that Category.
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

              <div>
                <label htmlFor="edit-item-colour" className="block text-xs text-slate-300 mb-1">
                  Colour
                </label>
                <select
                  id="edit-item-colour"
                  value={editingItem.colour}
                  onChange={(e) => setEditingItem({ ...editingItem, colour: e.target.value })}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {db.masterData.colours.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-item-size" className="block text-xs text-slate-300 mb-1">
                  Size
                </label>
                <select
                  id="edit-item-size"
                  value={editingItem.size}
                  onChange={(e) => setEditingItem({ ...editingItem, size: e.target.value })}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {db.masterData.sizes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-item-shape" className="block text-xs text-slate-300 mb-1">
                  Shape
                </label>
                <select
                  id="edit-item-shape"
                  value={editingItem.shape}
                  onChange={(e) => setEditingItem({ ...editingItem, shape: e.target.value })}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {db.masterData.shapes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-item-unit" className="block text-xs text-slate-300 mb-1">
                  Unit
                </label>
                <select
                  id="edit-item-unit"
                  value={editingItem.unit}
                  onChange={(e) => setEditingItem({ ...editingItem, unit: e.target.value })}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                >
                  {db.masterData.units.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-item-inhand" className="block text-xs text-slate-300 mb-1">
                  In Hand Qty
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
    </div>
  );
};

