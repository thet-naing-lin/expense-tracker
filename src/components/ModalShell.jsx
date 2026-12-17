import { useEffect, useLayoutEffect, useRef } from 'react';
import { useScrollLock } from '../lib/useScrollLock.js';
import { useVisualViewport } from '../lib/useVisualViewport.js';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const modalStack = [];

function getFocusableElements(container) {
  if (!container) return [];
  const candidates = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => {
    if (!(el instanceof HTMLElement)) return false;
    if (el.hasAttribute('disabled')) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.tabIndex < 0) return false;
    if (el.closest('[hidden], [aria-hidden="true"]')) return false;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  });
}

function handleGlobalModalKeyDown(e) {
  if (modalStack.length === 0) return;
  const top = modalStack[modalStack.length - 1];
  if (!top) return;

  if (e.key === 'Escape') {
    if (e.defaultPrevented) return;
    e.preventDefault();
    if (!top.disableCloseRef.current) {
      top.onCloseRef.current?.();
    }
    return;
  }

  if (e.key === 'Tab') {
    if (e.defaultPrevented) return;
    const panelEl = top.panelRef.current;
    if (!panelEl) return;
    const focusables = getFocusableElements(panelEl);
    const active = document.activeElement;

    if (focusables.length === 0) {
      e.preventDefault();
      panelEl.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const isInside = panelEl.contains(active);

    if (e.shiftKey) {
      if (!isInside || active === panelEl || active === first) {
        e.preventDefault();
        last.focus();
      }
    } else if (!isInside || active === panelEl || active === last) {
      e.preventDefault();
      first.focus();
    }
  }
}

function pushModalEntry(entry) {
  if (typeof window !== 'undefined' && modalStack.length === 0) {
    window.addEventListener('keydown', handleGlobalModalKeyDown);
  }
  modalStack.push(entry);
}

function removeModalEntry(entry) {
  const idx = modalStack.indexOf(entry);
  if (idx !== -1) {
    modalStack.splice(idx, 1);
  }
  if (typeof window !== 'undefined' && modalStack.length === 0) {
    window.removeEventListener('keydown', handleGlobalModalKeyDown);
  }
}

function ensureFocusedElementVisible(panelEl) {
  if (!panelEl || typeof document === 'undefined') return;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !panelEl.contains(active)) return;

  const tag = active.tagName;
  if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;

  const panelRect = panelEl.getBoundingClientRect();
  const elRect = active.getBoundingClientRect();
  if (panelRect.height <= 0 || elRect.height <= 0) return;

  const margin = 12;
  if (elRect.bottom > panelRect.bottom - margin) {
    panelEl.scrollTop += elRect.bottom - (panelRect.bottom - margin);
  } else if (elRect.top < panelRect.top + margin) {
    panelEl.scrollTop -= panelRect.top + margin - elRect.top;
  }
}

/**
 * Shared modal backdrop and scrollable sheet/dialog container.
 * Locks background page scroll, manages stacked Escape dismissal, traps Tab focus,
 * restores focus on close, and tracks `window.visualViewport` for mobile keyboards.
 */
export function ModalShell({
  isOpen = true,
  labelledBy,
  onClose,
  disableBackdropClose = false,
  disableEscapeClose = disableBackdropClose,
  zIndexClass = 'z-50',
  maxWidthClass = 'sm:max-w-lg',
  children,
}) {
  useScrollLock(isOpen);
  const viewportBounds = useVisualViewport(isOpen);
  const panelRef = useRef(null);
  const prevViewportHeightRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const disableCloseRef = useRef(disableEscapeClose);
  onCloseRef.current = onClose;
  disableCloseRef.current = disableEscapeClose;

  const wasOpenRef = useRef(false);
  const previousFocusRef = useRef(null);

  if (
    isOpen &&
    !wasOpenRef.current &&
    !previousFocusRef.current &&
    typeof document !== 'undefined'
  ) {
    const active = document.activeElement;
    previousFocusRef.current = active instanceof HTMLElement ? active : null;
  }

  useEffect(() => {
    if (!isOpen) return undefined;

    wasOpenRef.current = true;
    const entry = { panelRef, onCloseRef, disableCloseRef };
    pushModalEntry(entry);

    const panelEl = panelRef.current;
    if (
      panelEl &&
      typeof document !== 'undefined' &&
      !panelEl.contains(document.activeElement)
    ) {
      const focusables = getFocusableElements(panelEl);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        panelEl.focus();
      }
    }

    return () => {
      removeModalEntry(entry);
      const panelStillMounted = Boolean(panelRef.current?.isConnected);
      if (!panelStillMounted) {
        wasOpenRef.current = false;
        const restoreEl = previousFocusRef.current;
        previousFocusRef.current = null;
        if (
          restoreEl &&
          typeof document !== 'undefined' &&
          document.contains(restoreEl) &&
          typeof restoreEl.focus === 'function'
        ) {
          restoreEl.focus();
        }
      }
    };
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || !viewportBounds) {
      prevViewportHeightRef.current = null;
      return;
    }

    const prevHeight = prevViewportHeightRef.current;
    prevViewportHeightRef.current = viewportBounds.height;

    if (prevHeight === null || viewportBounds.height < prevHeight) {
      ensureFocusedElementVisible(panelRef.current);
    }
  }, [isOpen, viewportBounds]);

  useEffect(() => {
    if (!isOpen || !viewportBounds?.isKeyboardOpen) return undefined;
    const panelEl = panelRef.current;
    if (!panelEl) return undefined;

    function handleFocusIn() {
      ensureFocusedElementVisible(panelEl);
    }

    panelEl.addEventListener('focusin', handleFocusIn);
    return () => {
      panelEl.removeEventListener('focusin', handleFocusIn);
    };
  }, [isOpen, viewportBounds?.isKeyboardOpen]);

  if (!isOpen) return null;

  const backdropStyle = viewportBounds
    ? {
        top: `${viewportBounds.offsetTop}px`,
        left: `${viewportBounds.offsetLeft}px`,
        width: `${viewportBounds.width}px`,
        height: `${viewportBounds.height}px`,
        bottom: 'auto',
        right: 'auto',
        paddingTop:
          viewportBounds.offsetTop > 0
            ? `max(0.75rem, calc(env(safe-area-inset-top) - ${viewportBounds.offsetTop}px))`
            : 'max(0.75rem, env(safe-area-inset-top))',
      }
    : undefined;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-end justify-center overscroll-none bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-slate-950/75`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      style={backdropStyle}
      onClick={(e) => {
        if (e.target === e.currentTarget && !disableBackdropClose) {
          onClose?.();
        }
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`w-full touch-pan-y overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 shadow-2xl outline-none ${
          viewportBounds
            ? 'max-h-full pb-5 sm:pb-6'
            : 'max-h-[92dvh] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6'
        } ${maxWidthClass} sm:rounded-2xl sm:p-6 dark:border dark:border-slate-800 dark:bg-slate-900`}
      >
        {children}
      </div>
    </div>
  );
}
