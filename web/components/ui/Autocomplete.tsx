/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { Search, ChevronDown, X, Loader2 } from 'lucide-react';

export interface AutocompleteOption {
  id: string;
  label: string;
  subLabel?: string;
  extra?: any;
}

export interface AutocompleteProps {
  value: string;
  onChange: (value: string, selectedOption?: AutocompleteOption | null) => void;
  placeholder?: string;
  initialLabel?: string;
  resolveOption?: (id: string) => Promise<AutocompleteOption | null>;
  allLabel?: string;
  allValue?: string;
  fetchOptions?: (searchTerm: string) => Promise<AutocompleteOption[]>;
  staticOptions?: AutocompleteOption[];
  className?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
}

export function Autocomplete({
  value,
  onChange,
  placeholder = 'Select...',
  initialLabel,
  resolveOption,
  allLabel,
  allValue = 'ALL',
  fetchOptions,
  staticOptions = [],
  className = '',
  disabled = false,
  size = 'md',
}: AutocompleteProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [options, setOptions] = useState<AutocompleteOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [selectedLabel, setSelectedLabel] = useState<string>(initialLabel || '');

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Sync initialLabel when provided externally
  useEffect(() => {
    if (initialLabel !== undefined) {
      setSelectedLabel(initialLabel);
    }
  }, [initialLabel]);

  // Sync selected label with external value or static options
  useEffect(() => {
    if (value === allValue || !value) {
      setSelectedLabel('');
      return;
    }

    // Try static options
    const matchStatic = staticOptions.find((o) => o.id === value);
    if (matchStatic) {
      setSelectedLabel(matchStatic.label + (matchStatic.subLabel ? ` ${matchStatic.subLabel}` : ''));
      return;
    }

    // Try already fetched options
    const matchFetched = options.find((o) => o.id === value);
    if (matchFetched) {
      setSelectedLabel(matchFetched.label + (matchFetched.subLabel ? ` ${matchFetched.subLabel}` : ''));
      return;
    }

    // If still no label and resolveOption is provided, resolve asynchronously
    if (!selectedLabel && resolveOption) {
      let active = true;
      resolveOption(value).then((opt) => {
        if (active && opt) {
          setSelectedLabel(opt.label + (opt.subLabel ? ` ${opt.subLabel}` : ''));
        }
      }).catch((err) => {
        console.error('Failed to resolve option for value:', value, err);
      });
      return () => {
        active = false;
      };
    }
  }, [value, allValue, staticOptions, options, resolveOption, selectedLabel]);

  // Fetch options when dropdown opens or debounced search changes
  useEffect(() => {
    if (!isOpen || !fetchOptions) return;

    let active = true;
    setLoading(true);

    fetchOptions(debouncedSearch)
      .then((results) => {
        if (!active) return;
        setOptions(results || []);
        setHighlightedIndex(-1);
      })
      .catch((err) => {
        if (!active) return;
        console.error('Autocomplete fetch failed:', err);
        setOptions([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, debouncedSearch, fetchOptions]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleOpen = () => {
    if (disabled) return;
    setIsOpen(true);
    setSearchTerm('');
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const handleSelect = (option: AutocompleteOption) => {
    setSelectedLabel(option.label + (option.subLabel ? ` ${option.subLabel}` : ''));
    setIsOpen(false);
    setSearchTerm('');
    onChange(option.id, option);
  };

  const handleSelectAll = () => {
    setSelectedLabel('');
    setIsOpen(false);
    setSearchTerm('');
    onChange(allValue, null);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedLabel('');
    setSearchTerm('');
    onChange(allValue, null);
  };

  // Combine static options: filtered by debouncedSearch if provided
  const searchTrimmed = (debouncedSearch || '').trim().toLowerCase();
  const filteredStatic = staticOptions.filter((s) =>
    searchTrimmed
      ? (s.label || '').toLowerCase().includes(searchTrimmed) ||
        (s.subLabel && s.subLabel.toLowerCase().includes(searchTrimmed))
      : true
  );

  const displayList = fetchOptions ? options : filteredStatic;
  const isSelected = value !== allValue && Boolean(value);

  // Keyboard navigation
  const totalNavigable = (allLabel ? 1 : 0) + (fetchOptions ? filteredStatic.length + displayList.length : displayList.length);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        handleOpen();
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1 < totalNavigable ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : totalNavigable - 1));
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setSearchTerm('');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex === 0 && allLabel) {
        handleSelectAll();
        return;
      }
      const offset = allLabel ? 1 : 0;
      if (fetchOptions && filteredStatic.length > 0) {
        if (highlightedIndex >= offset && highlightedIndex < offset + filteredStatic.length) {
          handleSelect(filteredStatic[highlightedIndex - offset]);
          return;
        }
        const remoteOffset = offset + filteredStatic.length;
        if (highlightedIndex >= remoteOffset && highlightedIndex < totalNavigable) {
          handleSelect(displayList[highlightedIndex - remoteOffset]);
          return;
        }
      } else if (highlightedIndex >= offset && highlightedIndex < totalNavigable) {
        handleSelect(displayList[highlightedIndex - offset]);
      }
    }
  };

  const sizeClasses =
    size === 'sm'
      ? 'px-2.5 py-1.5 text-xs rounded-lg'
      : 'px-3 py-2 text-sm rounded-lg';

  const textSizeClass = size === 'sm' ? 'text-xs' : 'text-sm';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Control Display / Trigger */}
      <div
        onClick={() => {
          if (!isOpen) handleOpen();
        }}
        className={`w-full border flex items-center justify-between cursor-pointer transition shadow-xs ${sizeClasses} ${
          isOpen
            ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white'
            : 'border-slate-300 bg-white hover:border-slate-400'
        } ${disabled ? 'opacity-60 cursor-not-allowed bg-slate-50' : ''}`}
      >
        {isOpen ? (
          <div className="flex items-center gap-1.5 w-full min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={selectedLabel || allLabel || placeholder}
              className={`w-full bg-transparent text-slate-900 focus:outline-hidden ${textSizeClass}`}
              autoFocus
            />
          </div>
        ) : (
          <div className="flex items-center justify-between w-full min-w-0 pr-1">
            <span
              className={`truncate ${
                isSelected ? 'text-slate-900 font-medium' : 'text-slate-500'
              }`}
            >
              {selectedLabel || allLabel || placeholder}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0 ml-1">
          {isSelected && !disabled && !isOpen && (
            <button
              type="button"
              onClick={handleClear}
              title="Clear selection"
              className="p-0.5 text-slate-400 hover:text-slate-600 rounded transition hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin" />
          ) : (
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          )}
        </div>
      </div>

      {/* Popover Suggestions Dropdown */}
      {isOpen && (
        <div
          ref={dropdownRef}
          className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto py-1 text-xs divide-y divide-slate-100 animate-in fade-in zoom-in-95 duration-100"
        >
          {/* Option: ALL */}
          {allLabel && (
            <button
              type="button"
              onClick={handleSelectAll}
              className={`w-full text-left px-3 py-2 flex items-center justify-between transition cursor-pointer ${
                value === allValue
                  ? 'bg-blue-50/60 text-blue-700 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              } ${highlightedIndex === 0 ? 'bg-slate-100' : ''}`}
            >
              <span className={textSizeClass}>{allLabel}</span>
              {value === allValue && (
                <span className="text-[10px] text-blue-600 font-mono">
                  Selected
                </span>
              )}
            </button>
          )}

          {/* Static Options when fetchOptions is also active */}
          {fetchOptions && filteredStatic.length > 0 && (
            <div>
              {filteredStatic.map((item, idx) => {
                const itemIndex = (allLabel ? 1 : 0) + idx;
                const isItemActive = value === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item)}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between transition cursor-pointer ${
                      isItemActive
                        ? 'bg-blue-50/60 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    } ${highlightedIndex === itemIndex ? 'bg-slate-100' : ''}`}
                  >
                    <span className={textSizeClass}>{item.label}</span>
                    {isItemActive && (
                      <span className="text-[10px] text-blue-600 font-mono">
                        Selected
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Display Options */}
          {loading && displayList.length === 0 ? (
            <div className="p-3 text-center text-slate-400 flex items-center justify-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
              <span>Searching...</span>
            </div>
          ) : displayList.length > 0 ? (
            <div>
              {displayList.map((item, idx) => {
                const offset =
                  (allLabel ? 1 : 0) +
                  (fetchOptions ? filteredStatic.length : 0);
                const itemIndex = offset + idx;
                const isItemActive = value === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item)}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between transition cursor-pointer ${
                      isItemActive
                        ? 'bg-blue-50/60 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    } ${highlightedIndex === itemIndex ? 'bg-slate-100' : ''}`}
                  >
                    <div className="truncate pr-2">
                      <span className={`font-medium text-slate-800 ${textSizeClass}`}>
                        {item.label}
                      </span>
                      {item.subLabel && (
                        <span className="ml-1.5 text-slate-400 font-mono text-[11px]">
                          {item.subLabel}
                        </span>
                      )}
                    </div>
                    {isItemActive && (
                      <span className="text-[10px] text-blue-600 font-mono shrink-0">
                        Selected
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            !loading && (
              <div className="p-3 text-center text-slate-400">
                {(debouncedSearch || '').trim()
                  ? `No results for "${debouncedSearch}"`
                  : 'Type to search records...'}
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
