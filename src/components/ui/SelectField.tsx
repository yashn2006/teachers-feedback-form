import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { SPRING_SNAPPY } from './motion';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  label?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  openUpward: boolean;
}

const VIEWPORT_MARGIN = 12;
const MENU_GAP = 6;
const MAX_MENU_HEIGHT = 280;

export function SelectField({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  ariaLabel,
  label,
  id,
  disabled = false,
  className = '',
  triggerClassName = '',
  size = 'md',
  align = 'left',
}: SelectFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const listboxId = `${fieldId}-listbox`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const showSearch = options.length > 7;
  const trimmedQuery = query.trim().toLowerCase();
  const visibleOptions = showSearch && trimmedQuery
    ? options.filter(
        (opt) =>
          opt.label.toLowerCase().includes(trimmedQuery) ||
          (opt.description ?? '').toLowerCase().includes(trimmedQuery)
      )
    : options;

  const selectedOption = options.find((opt) => opt.value === value);

  const findNextEnabled = useCallback(
    (start: number, delta: 1 | -1): number => {
      if (visibleOptions.length === 0) return -1;
      let idx = start;
      for (let i = 0; i < visibleOptions.length; i++) {
        idx = (idx + delta + visibleOptions.length) % visibleOptions.length;
        if (!visibleOptions[idx].disabled) return idx;
      }
      return -1;
    },
    [visibleOptions]
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const minMenuWidth = Math.max(rect.width, 180);
    const maxAllowedWidth = vw - VIEWPORT_MARGIN * 2;
    const width = Math.min(minMenuWidth, maxAllowedWidth);

    let left = align === 'right' ? rect.right - width : rect.left;
    if (left + width > vw - VIEWPORT_MARGIN) {
      left = vw - VIEWPORT_MARGIN - width;
    }
    if (left < VIEWPORT_MARGIN) {
      left = VIEWPORT_MARGIN;
    }

    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN - MENU_GAP;
    const spaceAbove = rect.top - VIEWPORT_MARGIN - MENU_GAP;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

    if (openUpward) {
      setCoords({
        left,
        width,
        bottom: vh - rect.top + MENU_GAP,
        maxHeight: Math.max(120, Math.min(MAX_MENU_HEIGHT, spaceAbove)),
        openUpward: true,
      });
    } else {
      setCoords({
        left,
        width,
        top: rect.bottom + MENU_GAP,
        maxHeight: Math.max(120, Math.min(MAX_MENU_HEIGHT, spaceBelow)),
        openUpward: false,
      });
    }
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, options.length]);

  useEffect(() => {
    if (!open) return;

    const handleScrollOrResize = () => updatePosition();
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = optionRefs.current[activeIndex];
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const openMenu = (preferred?: 'selected' | 'first' | 'last') => {
    if (disabled || options.length === 0) return;
    setQuery('');
    let initial = options.findIndex((opt) => opt.value === value && !opt.disabled);
    if (preferred === 'first' || (initial < 0 && preferred !== 'last')) {
      initial = options.findIndex((opt) => !opt.disabled);
    } else if (preferred === 'last') {
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i].disabled) {
          initial = i;
          break;
        }
      }
    }
    setActiveIndex(initial);
    setOpen(true);
    if (options.length > 7) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    setQuery('');
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  const commitSelection = (opt: SelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    closeMenu(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!open) {
          openMenu('selected');
        } else {
          setActiveIndex((prev) => findNextEnabled(prev < 0 ? -1 : prev, 1));
        }
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!open) {
          openMenu('last');
        } else {
          setActiveIndex((prev) => findNextEnabled(prev < 0 ? options.length : prev, -1));
        }
        break;
      case 'Home':
        if (open) {
          e.preventDefault();
          const first = visibleOptions.findIndex((o) => !o.disabled);
          setActiveIndex(first);
        }
        break;
      case 'End':
        if (open) {
          e.preventDefault();
          for (let i = visibleOptions.length - 1; i >= 0; i--) {
            if (!visibleOptions[i].disabled) {
              setActiveIndex(i);
              break;
            }
          }
        }
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (!open) {
          openMenu('selected');
        } else if (activeIndex >= 0 && visibleOptions[activeIndex]) {
          commitSelection(visibleOptions[activeIndex]);
        }
        break;
      case 'Escape':
        if (open) {
          e.preventDefault();
          e.stopPropagation();
          closeMenu(true);
        }
        break;
      case 'Tab':
        if (open) {
          setOpen(false);
          setQuery('');
        }
        break;
      default:
        break;
    }
  };

  const heightClass = size === 'sm' ? 'min-h-[38px] px-3 text-[13px]' : 'min-h-[42px] px-3.5 text-[13.5px]';

  return (
    <div className={`relative ${className}`}>
      {label && (
        <label
          htmlFor={fieldId}
          className="block text-[12px] font-semibold text-[#0C1322]/70 mb-1.5"
        >
          {label}
        </label>
      )}
      <button
        ref={triggerRef}
        id={fieldId}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? closeMenu(false) : openMenu('selected'))}
        onKeyDown={handleKeyDown}
        className={`w-full rounded-[10px] border flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${heightClass} ${
          open
            ? 'bg-white border-[#0B6E75] ring-2 ring-[#0B6E75]/15 text-[#0C1322]'
            : 'bg-white hover:bg-[#F7F8F5] border-[#0C1322]/[0.13] text-[#0C1322]'
        } ${triggerClassName}`}
      >
        <span className={`truncate ${selectedOption ? 'text-[#0C1322] font-medium' : 'text-[#0C1322]/50'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#0B6E75]' : 'text-[#0C1322]/50'
          }`}
          aria-hidden="true"
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={menuRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel ?? label}
                initial={{ opacity: 0, y: coords.openUpward ? 6 : -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUpward ? 4 : -4, scale: 0.97 }}
                transition={SPRING_SNAPPY}
                style={{
                  position: 'fixed',
                  left: coords.left,
                  width: coords.width,
                  ...(coords.openUpward
                    ? { bottom: coords.bottom, transformOrigin: 'bottom center' }
                    : { top: coords.top, transformOrigin: 'top center' }),
                  maxHeight: coords.maxHeight,
                  zIndex: 70,
                }}
                className="bg-white shadow-sheet rounded-[12px] border border-[#0C1322]/[0.1] overflow-hidden flex flex-col"
              >
                {showSearch && (
                  <div className="p-2 border-b border-[#0C1322]/[0.07] bg-[#FAFBF9]">
                    <div className="relative">
                      <Search
                        className="w-3.5 h-3.5 text-[#0C1322]/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setActiveIndex(0);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setActiveIndex((prev) => findNextEnabled(prev < 0 ? -1 : prev, 1));
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setActiveIndex((prev) =>
                              findNextEnabled(prev < 0 ? visibleOptions.length : prev, -1)
                            );
                          } else if (e.key === 'Enter' && visibleOptions[activeIndex]) {
                            e.preventDefault();
                            commitSelection(visibleOptions[activeIndex]);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            closeMenu(true);
                          }
                        }}
                        placeholder="Type to filter…"
                        aria-label="Filter dropdown options"
                        className="w-full h-8 pl-8 pr-7 rounded-[8px] bg-white border border-[#0C1322]/[0.1] text-[13px] text-[#0C1322] placeholder:text-[#0C1322]/40 focus:border-[#0B6E75] outline-none"
                      />
                      {query && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuery('');
                            searchInputRef.current?.focus();
                          }}
                          aria-label="Clear filter"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#0C1322]/40 hover:text-[#0C1322] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <div className="p-1.5 overflow-y-auto" style={{ maxHeight: showSearch ? coords.maxHeight - 50 : coords.maxHeight }}>
                  {visibleOptions.length === 0 ? (
                    <p className="px-3 py-4 text-center text-[12.5px] text-[#0C1322]/50">
                      No matching options
                    </p>
                  ) : (
                    visibleOptions.map((opt, idx) => {
                      const selected = opt.value === value;
                      const active = idx === activeIndex;
                      return (
                        <button
                          key={`${opt.value}-${idx}`}
                          ref={(el) => {
                            optionRefs.current[idx] = el;
                          }}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          disabled={opt.disabled}
                          onMouseEnter={() => {
                            if (!opt.disabled) setActiveIndex(idx);
                          }}
                          onClick={() => commitSelection(opt)}
                          className={`w-full rounded-[8px] px-3 py-2 min-h-[38px] flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            selected
                              ? 'bg-[#E6F4F5] text-[#08565C]'
                              : active
                              ? 'bg-[#F3F4F0] text-[#0C1322]'
                              : 'text-[#0C1322] hover:bg-[#F3F4F0]'
                          }`}
                        >
                          <span className="min-w-0 flex-1">
                            <span className={`block text-[13.5px] leading-snug truncate ${selected ? 'font-semibold' : 'font-medium'}`}>
                              {opt.label}
                            </span>
                            {opt.description && (
                              <span className={`block text-[11.5px] leading-snug truncate mt-0.5 ${selected ? 'text-[#08565C]/80' : 'text-[#0C1322]/52'}`}>
                                {opt.description}
                              </span>
                            )}
                          </span>
                          {selected && (
                            <Check className="w-4 h-4 shrink-0 text-[#0B6E75]" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
