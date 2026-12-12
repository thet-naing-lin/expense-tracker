import { useEffect, useLayoutEffect, useRef } from 'react';
import { useScrollLock } from '../lib/useScrollLock.js';
import { useVisualViewport } from '../lib/useVisualViewport.js';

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
 * Locks background page scroll and tracks `window.visualViewport` so the form
 * remains bounded above mobile virtual keyboards and scrollable via touch.
 */
export function ModalShell({
  isOpen = true,
  labelledBy,
  onClose,
  disableBackdropClose = false,
  zIndexClass = 'z-50',
  maxWidthClass = 'sm:max-w-lg',
  children,
}) {
  useScrollLock(isOpen);
  const viewportBounds = useVisualViewport(isOpen);
  const panelRef = useRef(null);
  const prevViewportHeightRef = useRef(null);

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
        className={`w-full touch-pan-y overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 shadow-2xl ${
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
