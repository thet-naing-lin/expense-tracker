import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { getVisualViewportRect } from '../lib/useVisualViewport.js';

const TOOLTIP_GAP = 8;
const VIEWPORT_MARGIN = 8;
const DEFAULT_DELAY_MS = 200;

function assignRef(ref, value) {
  if (!ref) return;
  if (typeof ref === 'function') {
    ref(value);
  } else if (typeof ref === 'object') {
    ref.current = value;
  }
}

function isTouchOnlyDevice() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
}

function isFocusVisible(el) {
  if (!el || typeof el.matches !== 'function') return true;
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * Reusable accessible hover/focus tooltip portaled to document.body.
 * Clones its single child element so grid/flex layouts and radiogroup semantics stay intact.
 */
export function Tooltip({
  content,
  children,
  placement = 'top',
  delay = DEFAULT_DELAY_MS,
  maxWidth = 240,
  disabled = false,
}) {
  const tooltipId = useId();
  const triggerRef = useRef(null);
  const tooltipRef = useRef(null);
  const timerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({
    top: 0,
    left: 0,
    actualPlacement: placement,
    arrowLeft: null,
  });

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setOpen(false);
  }, [clearTimer]);

  const showWithDelay = useCallback(
    (ms) => {
      if (disabled || !content) return;
      clearTimer();
      if (ms <= 0) {
        setOpen(true);
      } else {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          setOpen(true);
        }, ms);
      }
    },
    [disabled, content, clearTimer]
  );

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const tooltipEl = tooltipRef.current;
    if (!triggerEl || !tooltipEl || typeof window === 'undefined') return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tooltipRect = tooltipEl.getBoundingClientRect();
    const vp = getVisualViewportRect();
    const vw = vp.width || window.innerWidth;
    const vpLeft = vp.left || 0;
    const vpTop = vp.top || 0;
    const vpRight = vp.right || vw;
    const vpBottom = vp.bottom || window.innerHeight;

    const resolvedMaxW = Math.min(maxWidth, vw - VIEWPORT_MARGIN * 2);
    const tipWidth = Math.min(tooltipRect.width, resolvedMaxW);
    const tipHeight = tooltipRect.height;

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    let left = triggerCenterX - tipWidth / 2;
    left = Math.min(
      Math.max(vpLeft + VIEWPORT_MARGIN, left),
      Math.max(vpLeft + VIEWPORT_MARGIN, vpRight - tipWidth - VIEWPORT_MARGIN)
    );

    const spaceAbove = triggerRect.top - vpTop - TOOLTIP_GAP - VIEWPORT_MARGIN;
    const spaceBelow = vpBottom - triggerRect.bottom - TOOLTIP_GAP - VIEWPORT_MARGIN;

    let actualPlacement = placement;
    if (placement === 'top' && spaceAbove < tipHeight && spaceBelow > spaceAbove) {
      actualPlacement = 'bottom';
    } else if (
      placement === 'bottom' &&
      spaceBelow < tipHeight &&
      spaceAbove > spaceBelow
    ) {
      actualPlacement = 'top';
    }

    const rawTop =
      actualPlacement === 'top'
        ? triggerRect.top - tipHeight - TOOLTIP_GAP
        : triggerRect.bottom + TOOLTIP_GAP;
    const top = Math.min(
      Math.max(vpTop + VIEWPORT_MARGIN, rawTop),
      Math.max(vpTop + VIEWPORT_MARGIN, vpBottom - tipHeight - VIEWPORT_MARGIN)
    );

    const arrowLeft = Math.min(
      Math.max(10, triggerCenterX - left),
      Math.max(10, tipWidth - 10)
    );

    setCoords({ top, left, actualPlacement, arrowLeft });
  }, [placement, maxWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, content, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        hide();
      }
    }

    function handleScrollOrResize() {
      hide();
    }

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, hide]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  // Close cleanly if tooltip becomes disabled or empty while open.
  useEffect(() => {
    if ((disabled || !content) && open) {
      hide();
    }
  }, [disabled, content, open, hide]);

  if (!isValidElement(children)) {
    return children;
  }

  if (disabled || !content) {
    return children;
  }

  const childProps = children.props;
  const childRef = childProps.ref;
  const existingDescribedBy = childProps['aria-describedby'];
  const mergedDescribedBy = open
    ? [existingDescribedBy, tooltipId].filter(Boolean).join(' ')
    : existingDescribedBy;

  const cloned = cloneElement(children, {
    ref: (node) => {
      triggerRef.current = node;
      assignRef(childRef, node);
    },
    'aria-describedby': mergedDescribedBy || undefined,
    onMouseEnter: (e) => {
      childProps.onMouseEnter?.(e);
      if (!isTouchOnlyDevice()) {
        showWithDelay(delay);
      }
    },
    onMouseLeave: (e) => {
      childProps.onMouseLeave?.(e);
      hide();
    },
    onPointerDown: (e) => {
      childProps.onPointerDown?.(e);
      hide();
    },
    onFocus: (e) => {
      childProps.onFocus?.(e);
      if (!isTouchOnlyDevice() && isFocusVisible(e.currentTarget)) {
        showWithDelay(0);
      }
    },
    onBlur: (e) => {
      childProps.onBlur?.(e);
      hide();
    },
  });

  const portal =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={{
              top: coords.top,
              left: coords.left,
              maxWidth: `min(${maxWidth}px, calc(100vw - 16px))`,
            }}
            className="tooltip-surface pointer-events-none fixed z-[90] rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-center text-[11px] font-medium leading-snug text-white shadow-lg shadow-slate-950/25 dark:border-slate-600/90 dark:bg-slate-800 dark:text-slate-100 dark:shadow-black/50"
          >
            {content}
            <span
              aria-hidden="true"
              style={
                coords.arrowLeft !== null
                  ? { left: `${coords.arrowLeft}px` }
                  : undefined
              }
              className={`absolute h-2 w-2 -translate-x-1/2 rotate-45 border-slate-800 bg-slate-900 dark:border-slate-600/90 dark:bg-slate-800 ${
                coords.actualPlacement === 'top'
                  ? '-bottom-1 border-r border-b'
                  : '-top-1 border-l border-t'
              }`}
            />
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {cloned}
      {portal}
    </>
  );
}
