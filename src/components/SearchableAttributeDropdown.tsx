import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';

interface SearchableAttributeDropdownProps {
  id: string;
  label: string;
  value: string;
  options: string[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  addNewLabel?: string;
  disabled?: boolean;
  addNewMode?: 'inline' | 'modal';
  modalTitle?: string;
  modalParentLabel?: string;
  modalParentValue?: string;
  modalInputPlaceholder?: string;
  duplicateErrorText?: string;
  alwaysShowGoldAddNew?: boolean;
  onChange: (value: string) => void;
  onAddNew: (value: string) => void;
}

export const SearchableAttributeDropdown: React.FC<SearchableAttributeDropdownProps> = ({
  id,
  label,
  value,
  options,
  placeholder = 'Optional / None',
  searchPlaceholder = 'Search...',
  emptyLabel = 'No match found.',
  addNewLabel = '+ Add New',
  disabled = false,
  addNewMode = 'inline',
  modalTitle,
  modalParentLabel,
  modalParentValue,
  modalInputPlaceholder,
  duplicateErrorText,
  alwaysShowGoldAddNew = false,
  onChange,
  onAddNew,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showAddInput, setShowAddInput] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newValue, setNewValue] = useState('');
  const [modalError, setModalError] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const modalInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (disabled && open) {
      setOpen(false);
      setShowAddInput(false);
      setQuery('');
    }
  }, [disabled, open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
        setShowAddInput(false);
        setQuery('');
        setNewValue('');
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setOpen(false);
        setShowAddInput(false);
        setQuery('');
        setNewValue('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (!showAddModal) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setShowAddModal(false);
        setModalError('');
        setNewValue('');
      }
    };
    document.addEventListener('keydown', handleKey);
    const t = window.setTimeout(() => modalInputRef.current?.focus(), 30);
    return () => {
      document.removeEventListener('keydown', handleKey);
      window.clearTimeout(t);
    };
  }, [showAddModal]);

  useEffect(() => {
    if (open && !showAddInput) {
      const t = window.setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => window.clearTimeout(t);
    }
    if (open && showAddInput) {
      const t = window.setTimeout(() => addInputRef.current?.focus(), 20);
      return () => window.clearTimeout(t);
    }
  }, [open, showAddInput]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.toLowerCase().includes(q));
  }, [options, query]);

  const queryTrimmed = query.trim();
  const exactQueryMatch = useMemo(
    () =>
      Boolean(queryTrimmed) &&
      options.some((opt) => opt.trim().toLowerCase() === queryTrimmed.toLowerCase()),
    [options, queryTrimmed],
  );

  const displayAddLabel = addNewLabel.replace(/^\+\s*/, '');
  const cleanFieldLabel = label.replace(/\s*\(.*?\)\s*/g, '').trim();

  const commitAdd = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const existing = options.find((opt) => opt.trim().toLowerCase() === clean.toLowerCase());
    if (existing) {
      onChange(existing);
    } else {
      onAddNew(clean);
      onChange(clean);
    }
    setOpen(false);
    setShowAddInput(false);
    setQuery('');
    setNewValue('');
  };

  const commitModalAdd = () => {
    const clean = newValue.trim();
    if (!clean) {
      setModalError(`Please enter ${cleanFieldLabel} name.`);
      return;
    }
    const existing = options.find((opt) => opt.trim().toLowerCase() === clean.toLowerCase());
    if (existing) {
      setModalError(duplicateErrorText || `Ye ${cleanFieldLabel} pehle se mojood hai!`);
      return;
    }
    onAddNew(clean);
    onChange(clean);
    setShowAddModal(false);
    setModalError('');
    setNewValue('');
    setQuery('');
    setOpen(false);
  };

  const handleSelect = (opt: string) => {
    onChange(opt);
    setOpen(false);
    setShowAddInput(false);
    setQuery('');
  };

  const handleOpenAdd = () => {
    if (addNewMode === 'modal') {
      setNewValue(queryTrimmed);
      setModalError('');
      setOpen(false);
      setShowAddModal(true);
    } else {
      setNewValue(queryTrimmed);
      setShowAddInput(true);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="block text-xs text-slate-300 mb-1">
        {label}
      </label>
      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => {
            if (disabled) return;
            setOpen((prev) => !prev);
          }}
          className={`w-full flex items-center justify-between gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-left min-h-[42px] focus:border-[#D4AF37] focus:outline-none ${
            disabled
              ? 'opacity-60 cursor-not-allowed'
              : 'hover:border-[#D4AF37]/70 cursor-pointer'
          }`}
        >
          <span className={`truncate ${value && !disabled ? 'text-white' : 'text-slate-400'}`}>
            {disabled ? placeholder : value || placeholder}
          </span>
          <span className="flex items-center gap-1 shrink-0">
            {value && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={`Clear ${label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                }}
                className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-[#13233F]"
              >
                <X className="w-3.5 h-3.5" />
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </span>
        </button>
      </div>

      {open && !disabled && (
        <div className="absolute z-50 mt-1.5 w-full min-w-[210px] rounded-xl border border-[#243B61] bg-[#13233F] shadow-2xl overflow-hidden flex flex-col">
          {/* Search box */}
          <div className="p-2 border-b border-[#243B61] bg-[#0A1628]/80 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filtered.length > 0) {
                      handleSelect(filtered[0]);
                    } else if (queryTrimmed) {
                      if (addNewMode === 'modal') {
                        handleOpenAdd();
                      } else {
                        commitAdd(queryTrimmed);
                      }
                    }
                  }
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] ps-8 pe-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none min-h-[34px]"
              />
            </div>
          </div>

          {/* Options list */}
          <ul role="listbox" className="max-h-52 overflow-y-auto py-1 text-xs flex-1">
            <li>
              <button
                type="button"
                role="option"
                aria-selected={value === ''}
                onClick={() => handleSelect('')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-start hover:bg-[#0A1628] ${
                  value === '' ? 'text-[#D4AF37] font-semibold' : 'text-slate-400'
                }`}
              >
                <span>— {placeholder} —</span>
                {value === '' && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            </li>

            {filtered.length === 0 ? (
              <li className="px-3 py-2.5 text-slate-400">{emptyLabel}</li>
            ) : (
              filtered.map((opt) => {
                const selected = value.trim().toLowerCase() === opt.trim().toLowerCase();
                return (
                  <li key={opt}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleSelect(opt)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-start hover:bg-[#0A1628] ${
                        selected ? 'bg-[#0A1628]/80 text-[#D4AF37] font-semibold' : 'text-slate-100'
                      }`}
                    >
                      <span className="truncate">{opt}</span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {/* Add New fixed footer */}
          <div className="border-t border-[#243B61] bg-[#0A1628]/90 p-2 shrink-0">
            {!alwaysShowGoldAddNew &&
            addNewMode === 'inline' &&
            queryTrimmed &&
            !exactQueryMatch &&
            !showAddInput ? (
              <button
                type="button"
                onClick={() => commitAdd(queryTrimmed)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[34px]"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {displayAddLabel} &ldquo;{queryTrimmed}&rdquo;
                </span>
              </button>
            ) : addNewMode === 'inline' && showAddInput ? (
              <div className="flex items-center gap-1.5">
                <input
                  ref={addInputRef}
                  type="text"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitAdd(newValue);
                    }
                  }}
                  placeholder={`New ${cleanFieldLabel}...`}
                  className="flex-1 min-w-0 rounded-lg border border-[#243B61] bg-[#13233F] px-2.5 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none min-h-[34px]"
                />
                <button
                  type="button"
                  onClick={() => commitAdd(newValue)}
                  className="rounded-lg bg-[#D4AF37] px-2.5 py-1.5 text-xs font-bold text-[#0A1628] min-h-[34px] shrink-0"
                >
                  Save
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37]/60 px-3 py-1.5 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/15 min-h-[34px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                {displayAddLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Modal popup when addNewMode === 'modal' (does NOT close parent Purchase Form) */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setShowAddModal(false);
            setModalError('');
            setNewValue('');
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#D4AF37]/60 bg-[#13233F] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#D4AF37]">
                {modalTitle || `Add New ${cleanFieldLabel}`}
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setShowAddModal(false);
                  setModalError('');
                  setNewValue('');
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-[#0A1628] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalParentValue && (
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {modalParentLabel || 'Parent Category'}
                </label>
                <input
                  type="text"
                  value={modalParentValue}
                  readOnly
                  disabled
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628]/70 px-3 py-2 text-sm text-[#D4AF37] font-semibold min-h-[42px] cursor-not-allowed"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-300 mb-1">{cleanFieldLabel} Name</label>
              <input
                ref={modalInputRef}
                type="text"
                value={newValue}
                onChange={(e) => {
                  setNewValue(e.target.value);
                  if (modalError) setModalError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    commitModalAdd();
                  }
                }}
                placeholder={modalInputPlaceholder || `Enter ${cleanFieldLabel.toLowerCase()}...`}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none min-h-[42px]"
              />
            </div>

            {modalError && (
              <div className="rounded-lg border border-rose-500/60 bg-rose-950/50 px-3 py-2 text-xs font-medium text-rose-200">
                {modalError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setModalError('');
                  setNewValue('');
                }}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#1a2e52] min-h-[38px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={commitModalAdd}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[38px] cursor-pointer"
              >
                Save &amp; Select
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
