import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getVisualViewportRect } from '../lib/useVisualViewport.js';

/**
 * Portaled floating popover anchored to a trigger element with automatic
 * above/below flip, viewport clamping, outside-click dismissal, and
 * capture-phase Escape handling (preventing parent modals from closing).
 */
export function FloatingPopover({
  open,
  triggerRef,
  onClose,
  align = 'left',
  minWidth,
  maxWidth = 360,
  estimatedHeight = 264,
  restoreFocus = true,
  closeOnTab = true,
  id,
  role = 'dialog',
  ariaLabel,
  className = '',
  children,
}) {
  const menuRef = useRef(null);
  const [menuStyle, setMenuStyle] = useState({
    top: 0,
    left: 8,
    minWidth: minWidth || 160,
  });

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef?.current;
    if (!triggerEl || typeof window === 'undefined') return;

    const rect = triggerEl.getBoundingClientRect();
    const vp = getVisualViewportRect();
    const vw = vp.width || window.innerWidth;
    const maxViewportWidth = Math.max(160, vw - 16);
    const resolvedWidth = Math.min(
      maxViewportWidth,
      Math.max(rect.width, minWidth || rect.width || 160),
      maxWidth || maxViewportWidth
    );

    const spaceBelow = vp.bottom - rect.bottom - 8;
    const spaceAbove = rect.top - vp.top - 8;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    let left = align === 'right' ? rect.right - resolvedWidth : rect.left;
    left = Math.min(
      Math.max(vp.left + 8, left),
      Math.max(vp.left + 8, vp.right - resolvedWidth - 8)
    );

    if (openUpward) {
      setMenuStyle({
        bottom: Math.max(8, window.innerHeight - rect.top + 6),
        left,
        minWidth: resolvedWidth,
        maxWidth: maxViewportWidth,
      });
    } else {
      setMenuStyle({
        top: Math.max(vp.top + 8, rect.bottom + 6),
        left,
        minWidth: resolvedWidth,
        maxWidth: maxViewportWidth,
      });
    }
  }, [triggerRef, align, minWidth, maxWidth, estimatedHeight]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(e) {
      if (
        typeof Node !== 'undefined' &&
        e?.target instanceof Node &&
        (triggerRef?.current?.contains(e.target) ||
          menuRef.current?.contains(e.target))
      ) {
        return;
      }
      onClose();
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        if (restoreFocus) {
          triggerRef?.current?.focus();
        }
      } else if (e.key === 'Tab' && closeOnTab) {
        onClose();
      }
    }

    function handleScrollOrResize(e) {
      if (
        typeof Node !== 'undefined' &&
        e?.target instanceof Node &&
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      updatePosition();
    }

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.visualViewport?.addEventListener('resize', handleScrollOrResize);
    window.visualViewport?.addEventListener('scroll', handleScrollOrResize);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.visualViewport?.removeEventListener('resize', handleScrollOrResize);
      window.visualViewport?.removeEventListener('scroll', handleScrollOrResize);
    };
  }, [open, onClose, restoreFocus, closeOnTab, triggerRef, updatePosition]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      id={id}
      role={role}
      aria-label={ariaLabel}
      style={menuStyle}
      className={`fixed z-[80] rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 ${className}`}
    >
      {children}
    </div>,
    document.body
  );
}
