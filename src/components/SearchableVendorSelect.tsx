import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, Search, UserCheck, X } from 'lucide-react';
import type { PartyRecord } from '../types/abms';

interface SearchableVendorSelectProps {
  id?: string;
  label?: string;
  vendors: PartyRecord[];
  selectedVendorId: string;
  onSelectVendor: (vendor: PartyRecord | null) => void;
  onOpenAddNew?: () => void;
  placeholder?: string;
  searchPlaceholder?: string;
  required?: boolean;
  disabled?: boolean;
  compact?: boolean;
  errorText?: string;
  addNewLabel?: string;
}

export const SearchableVendorSelect: React.FC<SearchableVendorSelectProps> = ({
  id = 'searchable-vendor-select',
  label,
  vendors,
  selectedVendorId,
  onSelectVendor,
  onOpenAddNew,
  placeholder = 'Select Vendor...',
  searchPlaceholder = 'Vendor naam ya phone search karein...',
  required = false,
  disabled = false,
  compact = false,
  errorText,
  addNewLabel = '+ Naya Vendor',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedVendor = useMemo(
    () => vendors.find((v) => v.id === selectedVendorId) || null,
    [vendors, selectedVendorId],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((v) =>
      [v.name, v.phone, v.city].join(' ').toLowerCase().includes(q),
    );
  }, [vendors, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  const handleChoose = (vendor: PartyRecord) => {
    onSelectVendor(vendor);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={wrapperRef} className="relative w-full">
      {label && (
        <div className="flex items-center justify-between gap-2 mb-1">
          <label htmlFor={id} className="block text-xs text-slate-300 font-medium">
            {label} {required && <span className="text-red-400">*</span>}
          </label>
          {onOpenAddNew && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAddNew();
              }}
              className="inline-flex items-center gap-1 rounded border border-[#D4AF37]/60 bg-[#D4AF37]/10 px-2 py-0.5 text-[10px] font-bold text-[#D4AF37] hover:bg-[#D4AF37]/20 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              {addNewLabel}
            </button>
          )}
        </div>
      )}

      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border bg-[#0A1628] text-left transition-colors ${
          compact ? 'px-2.5 py-1.5 text-xs min-h-[34px]' : 'px-3 py-2 text-sm min-h-[42px]'
        } ${
          errorText
            ? 'border-red-500/80 ring-1 ring-red-500/40'
            : open
            ? 'border-[#D4AF37]'
            : 'border-[#243B61] hover:border-[#D4AF37]/60'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selectedVendor ? (
            <>
              <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="font-semibold text-white truncate">{selectedVendor.name}</span>
              {!compact && selectedVendor.phone && (
                <span className="text-[11px] text-slate-400 truncate">
                  ({selectedVendor.phone})
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-400 truncate">{placeholder}</span>
          )}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {selectedVendor && !required && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear vendor"
              onClick={(e) => {
                e.stopPropagation();
                onSelectVendor(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  onSelectVendor(null);
                }
              }}
              className="p-0.5 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {errorText && <p className="mt-1 text-[11px] text-red-300">{errorText}</p>}

      {open && (
        <div className="absolute z-40 mt-1 w-full min-w-[240px] rounded-xl border border-[#D4AF37]/50 bg-[#0E1E36] shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-[#243B61]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>

          <ul
            role="listbox"
            className="max-h-56 overflow-y-auto divide-y divide-[#243B61]/40"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-3 text-xs text-slate-400 text-center">
                Koi vendor nahi mila.
              </li>
            ) : (
              filtered.map((vendor) => {
                const isSelected = vendor.id === selectedVendorId;
                return (
                  <li key={vendor.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleChoose(vendor)}
                      className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-bold'
                          : 'text-slate-100 hover:bg-[#162C4E]'
                      }`}
                    >
                      <span className="truncate">{vendor.name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0 font-mono-num">
                        {[vendor.phone, vendor.city].filter(Boolean).join(' · ') || 'Vendor'}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {onOpenAddNew && (
            <div className="p-2 border-t border-[#243B61] bg-[#0A1628]">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAddNew();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {addNewLabel}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
