import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type {
  ABMSDatabase,
  ExcelImportBatchRecord,
  ExcelImportMode,
  UserAccount,
} from '../types/abms';
import {
  EXCEL_IMPORT_HEADERS,
  buildExcelImportTemplateBuffer,
  parseExcelImportWorkbook,
  type ApplyExcelImportResult,
  type ExcelImportParseResult,
} from '../utils/excelImport';
import { useUI } from '../utils/i18n';

const PREVIEW_PAGE_SIZE = 50;

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  db: ABMSDatabase;
  currentUser: UserAccount;
  onCommitImport: (params: {
    parsed: ExcelImportParseResult;
    mode: ExcelImportMode;
    mergeExisting: boolean;
  }) => Promise<ApplyExcelImportResult>;
  onUndoImportBatch: (batchId: string) => Promise<{ ok: boolean; error?: string }>;
}

function downloadTemplateFile() {
  const bytes = buildExcelImportTemplateBuffer();
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Aqsa_Inventory_Import_Template.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  isOpen,
  onClose,
  db,
  onCommitImport,
  onUndoImportBatch,
}) => {
  const { language } = useUI();
  const isUr = language === 'ur';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<'import' | 'history'>('import');
  const [mode, setMode] = useState<ExcelImportMode>('opening_stock');
  const [rawFileInfo, setRawFileInfo] = useState<{
    bytes: Uint8Array;
    fileName: string;
    fileSize: number;
  } | null>(null);
  const [parsed, setParsed] = useState<ExcelImportParseResult | null>(null);
  const [parseError, setParseError] = useState('');
  const [previewFilter, setPreviewFilter] = useState<'all' | 'valid' | 'invalid'>('all');
  const [page, setPage] = useState(0);
  const [mergeExisting, setMergeExisting] = useState<boolean | null>(null);
  const [allowDuplicateFile, setAllowDuplicateFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summaryMsg, setSummaryMsg] = useState<string>('');
  const [confirmUndoBatch, setConfirmUndoBatch] = useState<ExcelImportBatchRecord | null>(null);

  const duplicatePreviousBatch = useMemo(() => {
    if (!parsed) return undefined;
    return (db.excelImportBatches || []).find(
      (b) => !b.undone && b.fileFingerprint === parsed.fingerprint,
    );
  }, [db.excelImportBatches, parsed]);

  const mergeMatches = useMemo(() => {
    if (!parsed) return [];
    return parsed.rows.filter((r) => r.valid && r.action === 'merge_existing');
  }, [parsed]);

  const newBatchDiffRateMatches = useMemo(() => {
    if (!parsed) return [];
    return parsed.rows.filter((r) => r.valid && r.action === 'new_batch_diff_rate');
  }, [parsed]);

  const filteredPreviewRows = useMemo(() => {
    if (!parsed) return [];
    if (previewFilter === 'valid') return parsed.rows.filter((r) => r.valid);
    if (previewFilter === 'invalid') return parsed.rows.filter((r) => !r.valid);
    return parsed.rows;
  }, [parsed, previewFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredPreviewRows.length / PREVIEW_PAGE_SIZE));
  const pagedRows = useMemo(() => {
    const start = page * PREVIEW_PAGE_SIZE;
    return filteredPreviewRows.slice(start, start + PREVIEW_PAGE_SIZE);
  }, [filteredPreviewRows, page]);

  if (!isOpen) return null;

  const runParse = (
    info: { bytes: Uint8Array; fileName: string; fileSize: number },
    targetMode: ExcelImportMode,
  ) => {
    const result = parseExcelImportWorkbook({
      bytes: info.bytes,
      fileName: info.fileName,
      fileSize: info.fileSize,
      existingInventory: db.inventory,
      mode: targetMode,
    });
    setPage(0);
    setPreviewFilter('all');
    setSummaryMsg('');
    setAllowDuplicateFile(false);
    setMergeExisting(null);
    if (!result.ok) {
      setParsed(null);
      setParseError(result.error || 'Excel file validate nahi ho saki.');
      return;
    }
    setParseError('');
    setParsed(result);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const info = {
        bytes: new Uint8Array(buf),
        fileName: file.name,
        fileSize: file.size,
      };
      setRawFileInfo(info);
      runParse(info, mode);
    } catch {
      setParseError('File read nahi ho saki.');
      setParsed(null);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleModeChange = (nextMode: ExcelImportMode) => {
    setMode(nextMode);
    if (rawFileInfo) {
      runParse(rawFileInfo, nextMode);
    }
  };

  const handleCancelReset = () => {
    setRawFileInfo(null);
    setParsed(null);
    setParseError('');
    setSummaryMsg('');
    setMergeExisting(null);
    setAllowDuplicateFile(false);
    onClose();
  };

  const handleConfirm = async () => {
    if (!parsed || parsed.validCount === 0 || busy) return;
    if (duplicatePreviousBatch && !allowDuplicateFile) {
      setParseError('Ye file pehle import ho chuki hai. Dobara import karne ke liye checkbox tick karein.');
      return;
    }
    if (mergeMatches.length > 0 && mergeExisting === null) {
      setParseError(
        `Kuch items (${mergeMatches.length}) pehle se inventory me hain. Pehle upar faisla chunein ke quantity add karni hai ya nayi batch banani hai.`,
      );
      return;
    }

    setBusy(true);
    setParseError('');
    try {
      const res = await onCommitImport({
        parsed,
        mode,
        mergeExisting: mergeExisting ?? false,
      });
      if (!res.ok) {
        setParseError(res.error || 'Import fail ho gaya.');
        return;
      }
      const s = res.summary;
      setSummaryMsg(
        `Import mukammal! Add hue: ${s.importedCount} | Naye item bane: ${s.newItemsCount} | Existing me merge: ${s.mergedItemsCount} | Nayi Batch (alag rate): ${s.newBatchCount} | Ghalat (skip hue): ${s.skippedInvalidCount} | Kul Qty: ${s.totalQty.toLocaleString('en-PK')} | Kul Raqam: ${s.totalAmount.toLocaleString('en-PK')}`,
      );
      setParsed(null);
      setRawFileInfo(null);
      setMergeExisting(null);
      setAllowDuplicateFile(false);
    } finally {
      setBusy(false);
    }
  };

  const handleUndoConfirm = async () => {
    if (!confirmUndoBatch || busy) return;
    setBusy(true);
    setParseError('');
    try {
      const res = await onUndoImportBatch(confirmUndoBatch.id);
      if (!res.ok) {
        setParseError(res.error || 'Undo fail ho gaya.');
      } else {
        setSummaryMsg(`Undo mukammal: "${confirmUndoBatch.fileName}" batch wapas revert ho gaya.`);
      }
      setConfirmUndoBatch(null);
    } finally {
      setBusy(false);
    }
  };

  const batches = db.excelImportBatches || [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import Inventory Excel"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4"
      onClick={handleCancelReset}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-[#243B61] bg-[#13233F] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#243B61] bg-[#0A1628] px-4 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                {isUr ? 'ایکسل سے اسٹاک امپورٹ کریں' : 'Import Excel (Bulk Stock Upload)'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Columns: {EXCEL_IMPORT_HEADERS.join(' | ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancelReset}
            aria-label="Close Import Modal"
            className="p-1.5 rounded-lg text-slate-300 hover:bg-[#13233F] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243B61] bg-[#0A1628]/60 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                activeTab === 'import'
                  ? 'bg-[#D4AF37] text-[#0A1628]'
                  : 'border border-[#243B61] bg-[#0A1628] text-slate-200 hover:border-[#D4AF37]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Import Excel
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                activeTab === 'history'
                  ? 'bg-[#D4AF37] text-[#0A1628]'
                  : 'border border-[#243B61] bg-[#0A1628] text-slate-200 hover:border-[#D4AF37]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Import History ({batches.length})
            </button>
          </div>

          <button
            type="button"
            onClick={downloadTemplateFile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/20 min-h-[36px]"
          >
            <Download className="w-3.5 h-3.5" />
            Format Download Karo
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {summaryMsg && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-300" />
              <span>{summaryMsg}</span>
            </div>
          )}

          {parseError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/50 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-300" />
              <span>{parseError}</span>
            </div>
          )}

          {activeTab === 'history' ? (
            <div className="space-y-2.5">
              {batches.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">
                  Abhi tak koi Excel import nahi hua.
                </p>
              ) : (
                batches.map((b) => (
                  <div
                    key={b.id}
                    className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                      b.undone
                        ? 'border-[#243B61] bg-[#0A1628]/40 opacity-70'
                        : 'border-[#243B61] bg-[#0A1628]'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-white truncate">{b.fileName}</span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            b.mode === 'opening_stock'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {b.mode === 'opening_stock' ? 'Purana Stock' : 'Purchase'}
                        </span>
                        {b.undone && (
                          <span className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-300">
                            UNDO HO CHUKA
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-300 font-mono-num">
                        {b.importedAt} • By: {b.importedBy} • Added: {b.importedCount} • Naye: {b.newItemsCount} • Merge: {b.mergedItemsCount} • Ghalat Skip: {b.invalidCount}
                      </p>
                      <p className="text-[11px] text-[#D4AF37] font-mono-num">
                        Kul Qty: {b.totalQty.toLocaleString('en-PK')} • Kul Raqam: {b.totalAmount.toLocaleString('en-PK')}
                      </p>
                    </div>
                    {!b.undone && (
                      <button
                        type="button"
                        onClick={() => setConfirmUndoBatch(b)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-900/60 shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Undo Batch
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              {/* Mode selector: Default = Purana Stock (Opening Stock) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleModeChange('opening_stock')}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    mode === 'opening_stock'
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                      : 'border-[#243B61] bg-[#0A1628] hover:border-[#D4AF37]/50'
                  }`}
                >
                  <div className="text-xs font-bold text-white">
                    Purana Stock (Opening Stock) — Default
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Sirf Inventory me add hoga. Koi Purchase ya Supplier udhaar nahi banega. Supplier aur Bill No optional hain.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('purchase')}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    mode === 'purchase'
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                      : 'border-[#243B61] bg-[#0A1628] hover:border-[#D4AF37]/50'
                  }`}
                >
                  <div className="text-xs font-bold text-white">Purchase</div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Bill No ke hisaab se Purchase record aur Supplier udhaar bhi banega. Supplier likhna zaroori hai.
                  </div>
                </button>
              </div>

              {/* File Upload */}
              <div className="rounded-xl border border-dashed border-[#D4AF37]/50 bg-[#0A1628] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-white">
                    {rawFileInfo ? rawFileInfo.fileName : 'Apni Excel file (.xlsx) select karein'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Unit sirf <strong className="text-slate-200">Pcs</strong> ya{' '}
                    <strong className="text-slate-200">Gram</strong> (KG mana hai). 500+ rows support.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[40px]"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {rawFileInfo ? 'Doosri File Chunein' : 'Excel File Upload Karo'}
                  </button>
                </div>
              </div>

              {/* Duplicate File Fingerprint Warning */}
              {parsed && duplicatePreviousBatch && (
                <div className="rounded-xl border border-amber-500/60 bg-amber-950/60 p-3.5 space-y-2">
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                    <div>
                      <strong>Double Import Warning:</strong> Ye file pehle import ho chuki hai (
                      {duplicatePreviousBatch.importedAt} — {duplicatePreviousBatch.importedCount}{' '}
                      items).
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-amber-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowDuplicateFile}
                      onChange={(e) => setAllowDuplicateFile(e.target.checked)}
                      className="rounded border-amber-400"
                    />
                    <span>Haan, main jaan boojh kar ye file dobara import karna chahta hoon.</span>
                  </label>
                </div>
              )}

              {/* Existing Item Merge Prompt */}
              {parsed && mergeMatches.length > 0 && (
                <div className="rounded-xl border border-sky-500/50 bg-sky-950/50 p-3.5 space-y-2">
                  <p className="text-xs font-bold text-sky-200">
                    {mergeMatches.length} item(s) pehle se inventory me isi rate par maujood hain:
                  </p>
                  <p className="text-[11px] text-sky-100/90 max-h-20 overflow-y-auto">
                    {mergeMatches
                      .slice(0, 10)
                      .map((m) => `${m.itemName} (pehle se ${m.existingQty} + ${m.qty})`)
                      .join(' • ')}
                    {mergeMatches.length > 10 ? ` ... +${mergeMatches.length - 10} aur` : ''}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMergeExisting(true);
                        setParseError('');
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                        mergeExisting === true
                          ? 'bg-emerald-500 text-[#0A1628]'
                          : 'border border-emerald-400/50 bg-[#0A1628] text-emerald-200'
                      }`}
                    >
                      Haan, Quantity add karo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMergeExisting(false);
                        setParseError('');
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                        mergeExisting === false
                          ? 'bg-sky-400 text-[#0A1628]'
                          : 'border border-sky-400/50 bg-[#0A1628] text-sky-200'
                      }`}
                    >
                      Nahi, alag Batch banao
                    </button>
                  </div>
                </div>
              )}

              {/* Diff-rate FIFO info */}
              {parsed && newBatchDiffRateMatches.length > 0 && (
                <div className="rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-2 text-[11px] text-[#D4AF37]">
                  {newBatchDiffRateMatches.length} item(s) ka rate puranay stock se mukhtalif hai —
                  purana rate محفوظ rahega aur naya stock <strong>nayi Batch #</strong> me jayega
                  (FIFO: purani batch pehle sale hogi).
                </div>
              )}

              {/* Preview Table (Desktop) & Cards (Mobile) */}
              {parsed && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewFilter('all');
                          setPage(0);
                        }}
                        className={`rounded-lg px-2.5 py-1 font-semibold ${
                          previewFilter === 'all'
                            ? 'bg-[#D4AF37] text-[#0A1628]'
                            : 'bg-[#0A1628] text-slate-300 border border-[#243B61]'
                        }`}
                      >
                        All ({parsed.rows.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewFilter('valid');
                          setPage(0);
                        }}
                        className={`rounded-lg px-2.5 py-1 font-semibold ${
                          previewFilter === 'valid'
                            ? 'bg-emerald-500 text-[#0A1628]'
                            : 'bg-[#0A1628] text-emerald-300 border border-[#243B61]'
                        }`}
                      >
                        Valid ({parsed.validCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewFilter('invalid');
                          setPage(0);
                        }}
                        className={`rounded-lg px-2.5 py-1 font-semibold ${
                          previewFilter === 'invalid'
                            ? 'bg-red-500 text-white'
                            : 'bg-[#0A1628] text-red-300 border border-[#243B61]'
                        }`}
                      >
                        Invalid ({parsed.invalidCount})
                      </button>
                    </div>

                    {pageCount > 1 && (
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <button
                          type="button"
                          disabled={page === 0}
                          onClick={() => setPage((p) => Math.max(0, p - 1))}
                          className="rounded border border-[#243B61] px-2 py-1 disabled:opacity-40"
                        >
                          Prev
                        </button>
                        <span className="font-mono-num">
                          {page + 1} / {pageCount}
                        </span>
                        <button
                          type="button"
                          disabled={page + 1 >= pageCount}
                          onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                          className="rounded border border-[#243B61] px-2 py-1 disabled:opacity-40"
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block max-h-[40vh] overflow-auto rounded-xl border border-[#243B61]">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="sticky top-0 bg-[#0A1628] text-[#D4AF37] border-b border-[#243B61]">
                        <tr>
                          <th className="py-2 px-2.5">#</th>
                          <th className="py-2 px-2.5">Item</th>
                          <th className="py-2 px-2.5">Category</th>
                          <th className="py-2 px-2.5 text-right">Quantity</th>
                          <th className="py-2 px-2.5 text-right">Rate</th>
                          <th className="py-2 px-2.5 text-right">Total</th>
                          <th className="py-2 px-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedRows.map((row) => (
                          <tr
                            key={row.rowNumber}
                            className={`border-b border-[#243B61]/60 ${
                              !row.valid ? 'bg-red-950/55 text-red-200' : 'hover:bg-[#0A1628]/50'
                            }`}
                          >
                            <td className="py-1.5 px-2.5 font-mono-num">{row.rowNumber}</td>
                            <td className="py-1.5 px-2.5 font-medium">{row.itemName || '—'}</td>
                            <td className="py-1.5 px-2.5">{row.category || '—'}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-num">
                              {row.qty} {row.unit || row.unitRaw}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono-num">{row.rate}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-num font-bold">
                              {row.valid ? row.total.toLocaleString('en-PK') : '—'}
                            </td>
                            <td className="py-1.5 px-2.5 text-[11px]">
                              {!row.valid ? (
                                <span className="text-red-300 font-semibold">
                                  {row.errors.join(' ')}
                                </span>
                              ) : row.action === 'merge_existing' ? (
                                <span className="text-sky-300">
                                  Exists ({row.existingSku}: {row.existingQty})
                                </span>
                              ) : row.action === 'new_batch_diff_rate' ? (
                                <span className="text-[#D4AF37]">
                                  New Batch ({row.suggestedBatch})
                                </span>
                              ) : (
                                <span className="text-emerald-300">New Item</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards (Zero Horizontal Scroll) */}
                  <div className="md:hidden space-y-2 max-h-[42vh] overflow-y-auto">
                    {pagedRows.map((row) => (
                      <div
                        key={row.rowNumber}
                        className={`rounded-xl border p-3 text-xs space-y-1 ${
                          !row.valid
                            ? 'border-red-500/60 bg-red-950/60 text-red-100'
                            : 'border-[#243B61] bg-[#0A1628]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-white min-w-0 break-words">
                            #{row.rowNumber} {row.itemName || '—'}
                          </div>
                          <span className="font-mono-num font-bold text-[#D4AF37] shrink-0">
                            {row.valid ? row.total.toLocaleString('en-PK') : 'ERR'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 flex flex-wrap gap-x-3 gap-y-0.5 font-mono-num">
                          <span>Cat: {row.category || '—'}</span>
                          <span>
                            Qty: {row.qty} {row.unit || row.unitRaw}
                          </span>
                          <span>Rate: {row.rate}</span>
                        </div>
                        {!row.valid ? (
                          <p className="text-[11px] font-semibold text-red-300">
                            {row.errors.join(' ')}
                          </p>
                        ) : (
                          <p className="text-[11px] text-emerald-300">
                            {row.action === 'merge_existing'
                              ? `Pehle se hai (${row.existingSku}: ${row.existingQty})`
                              : row.action === 'new_batch_diff_rate'
                              ? `Nayi Batch: ${row.suggestedBatch} (alag rate)`
                              : 'Naya Item'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Bottom Totals */}
                  <div className="rounded-xl border border-[#D4AF37]/50 bg-[#0A1628] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono-num">
                    <span>
                      Kul Item: <strong className="text-white">{parsed.validCount}</strong>
                      {parsed.invalidCount > 0 && (
                        <span className="ml-2 text-red-300">
                          (Skip: {parsed.invalidCount})
                        </span>
                      )}
                    </span>
                    <span>
                      Kul Quantity:{' '}
                      <strong className="text-white">
                        {parsed.totalQty.toLocaleString('en-PK')}
                      </strong>
                    </span>
                    <span>
                      Kul Raqam:{' '}
                      <strong className="text-[#D4AF37]">
                        {parsed.totalAmount.toLocaleString('en-PK')}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        {activeTab === 'import' && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#243B61] bg-[#0A1628] px-4 py-3">
            <button
              type="button"
              onClick={handleCancelReset}
              className="rounded-lg border border-[#243B61] bg-[#13233F] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] min-h-[40px]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!parsed || parsed.validCount === 0 || busy}
              onClick={handleConfirm}
              className="rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-50 min-h-[40px]"
            >
              {busy ? 'Importing...' : 'Confirm Import'}
            </button>
          </div>
        )}
      </div>

      {/* Undo Confirmation Sub-Modal */}
      {confirmUndoBatch && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setConfirmUndoBatch(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-red-500/50 bg-[#13233F] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-white">Undo Excel Import Batch?</h3>
            <p className="text-xs text-slate-300">
              Kya aap waqai <strong>{confirmUndoBatch.fileName}</strong> import revert karna chahte
              hain? Is batch se bane naye items/purchases aur merge ki hui quantity wapas ho jayegi.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmUndoBatch(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs text-slate-200"
              >
                Nahi
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleUndoConfirm}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {busy ? 'Undoing...' : 'Haan, Undo Karo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
