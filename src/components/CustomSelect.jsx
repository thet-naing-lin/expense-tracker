import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { FloatingPopover } from './FloatingPopover.jsx';

const SIZE_CLASSES = {
  sm: 'h-9 px-2.5 text-xs sm:text-sm',
  md: 'h-10 px-3 text-sm',
  lg: 'h-11 px-3.5 text-sm',
};

function getVariantClasses(variant, isOpen, disabled) {
  const interactive = disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer';

  if (variant === 'soft') {
    return `${interactive} bg-slate-100/90 text-slate-800 dark:bg-slate-800/90 dark:text-slate-100 ${
      isOpen
        ? 'bg-slate-200/85 ring-2 ring-slate-900/15 dark:bg-slate-700/90 dark:ring-emerald-500/30'
        : disabled
          ? ''
          : 'hover:bg-slate-200/75 dark:hover:bg-slate-700/80'
    }`;
  }

  if (variant === 'pill') {
    return `${interactive} border bg-white text-slate-700 shadow-xs dark:bg-slate-800 dark:text-slate-200 ${
      isOpen
        ? 'border-slate-900 ring-2 ring-slate-900/10 dark:border-emerald-500 dark:ring-emerald-500/25'
        : 'border-slate-200 dark:border-slate-700'
    } ${
      disabled
        ? ''
        : 'hover:border-slate-300 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-700'
    }`;
  }

  if (variant === 'cyan') {
    return `${interactive} border bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 ${
      isOpen
        ? 'border-cyan-700 ring-2 ring-cyan-600/15 dark:border-cyan-400 dark:ring-cyan-400/20'
        : 'border-cyan-200 dark:border-cyan-800/70'
    } ${
      disabled
        ? ''
        : 'hover:border-cyan-300 dark:hover:border-cyan-700'
    }`;
  }

  if (variant === 'emerald') {
    return `${interactive} border bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 ${
      isOpen
        ? 'border-emerald-700 ring-2 ring-emerald-600/15 dark:border-emerald-400 dark:ring-emerald-400/20'
        : 'border-emerald-200 dark:border-emerald-800/70'
    } ${
      disabled
        ? ''
        : 'hover:border-emerald-300 dark:hover:border-emerald-700'
    }`;
  }

  // Default 'field' variant matching text/number inputs across modals and filters
  return `${interactive} border bg-slate-50 text-slate-900 dark:bg-slate-800 dark:text-slate-100 ${
    isOpen
      ? 'border-slate-900 bg-white dark:border-emerald-500 dark:bg-slate-800'
      : 'border-slate-200 dark:border-slate-700'
  } ${
    disabled
      ? ''
      : 'hover:border-slate-300 dark:hover:border-slate-600'
  }`;
}

/**
 * Unified accessible select dropdown (`role="combobox"` + portaled `role="listbox"`)
 * providing identical trigger & menu UI across header, auth, filters, charts, and modals.
 */
export function CustomSelect({
  id,
  ariaLabel,
  value,
  options = [],
  onChange,
  disabled = false,
  icon: Icon,
  variant = 'field',
  size = 'md',
  align = 'left',
  minMenuWidth,
  className = '',
  textClassName = 'font-semibold',
}) {
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);

  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const getOptionId = (idx) => `${listboxId}-option-${idx}`;

  const selectedIndex = useMemo(
    () => options.findIndex((opt) => opt.value === value),
    [options, value]
  );
  const activeOption = selectedIndex >= 0 ? options[selectedIndex] : options[0];

  useEffect(() => {
    if (open) {
      setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    }
  }, [open, selectedIndex]);

  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView?.({
      block: 'nearest',
    });
  }, [open, highlightedIndex]);

  const handleClose = useCallback(() => setOpen(false), []);

  function selectOption(opt) {
    if (!opt || opt.disabled) return;
    setOpen(false);
    if (opt.value !== value) {
      onChange(opt.value);
    }
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(e) {
    if (disabled || options.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setHighlightedIndex((prev) => (prev + 1) % options.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setHighlightedIndex(
          (prev) => (prev - 1 + options.length) % options.length
        );
      }
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      setHighlightedIndex(0);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      setHighlightedIndex(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (open) {
        e.preventDefault();
        const target =
          highlightedIndex >= 0 ? options[highlightedIndex] : activeOption;
        selectOption(target);
      }
    }
  }

  const sizeClasses = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const variantClasses = getVariantClasses(variant, open, disabled);
  const estimatedHeight = Math.min(264, options.length * 40 + 16);
  const activeDescendantId =
    open && highlightedIndex >= 0 && highlightedIndex < options.length
      ? getOptionId(highlightedIndex)
      : undefined;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeDescendantId}
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex items-center justify-between gap-1.5 rounded-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 focus-visible:ring-offset-1 dark:focus-visible:ring-emerald-400/60 dark:focus-visible:ring-offset-slate-900 ${sizeClasses} ${variantClasses} ${className}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {Icon && (
            <Icon
              className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400"
              aria-hidden="true"
            />
          )}
          <span className={`truncate ${textClassName}`}>
            {activeOption?.triggerLabel ?? activeOption?.label ?? value}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 dark:text-slate-400 ${
            open ? 'rotate-180 text-slate-600 dark:text-slate-200' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <FloatingPopover
        open={open}
        triggerRef={triggerRef}
        onClose={handleClose}
        align={align}
        minWidth={minMenuWidth}
        estimatedHeight={estimatedHeight}
        id={listboxId}
        role="listbox"
        ariaLabel={ariaLabel}
        className="max-h-64 overflow-y-auto overscroll-contain p-1"
      >
        {options.map((opt, idx) => {
          const isSelected = opt.value === value;
          const isHighlighted = idx === highlightedIndex;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                optionRefs.current[idx] = el;
              }}
              id={getOptionId(idx)}
              type="button"
              role="option"
              aria-label={
                opt.description ? `${opt.label} — ${opt.description}` : undefined
              }
              aria-selected={isSelected}
              onMouseEnter={() => setHighlightedIndex(idx)}
              onClick={() => selectOption(opt)}
              className={`flex min-h-[38px] w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm transition ${
                isSelected
                  ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-emerald-300'
                  : isHighlighted
                    ? 'bg-slate-100/80 text-slate-900 dark:bg-slate-800/80 dark:text-slate-100'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:text-white'
              }`}
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{opt.label}</span>
                {opt.description && (
                  <span className="truncate text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    {opt.description}
                  </span>
                )}
              </span>
              {isSelected && (
                <Check
                  className="h-4 w-4 shrink-0 text-slate-900 dark:text-emerald-400"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </FloatingPopover>
    </>
  );
}
