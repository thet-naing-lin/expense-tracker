import { useEffect, useRef } from 'react';

function getMenuItems(menuEl) {
  if (!menuEl) return [];
  return Array.from(
    menuEl.querySelectorAll(
      '[role="menuitem"]:not([disabled]), [role="menuitemradio"]:not([disabled])'
    )
  );
}

function focusMenuItem(menuEl, target = 'first') {
  const items = getMenuItems(menuEl);
  if (items.length === 0) return;
  const index = target === 'last' ? items.length - 1 : 0;
  items[index]?.focus();
}

/**
 * Shared accessible menu keyboard navigation, Escape focus restoration, and outside-click dismissal.
 */
export function useMenuNavigation({
  isOpen,
  onOpenChange,
  triggerRef,
  menuRef,
  containerRefs = [],
  trapTabsInMenu = false,
}) {
  const openFocusTargetRef = useRef('first');
  const containerRefsRef = useRef(containerRefs);
  containerRefsRef.current = containerRefs;

  useEffect(() => {
    if (!isOpen) return undefined;
    const target = openFocusTargetRef.current;
    openFocusTargetRef.current = 'first';
    focusMenuItem(menuRef.current, target);

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    }

    function handlePointerDown(e) {
      if (
        typeof Node !== 'undefined' &&
        e?.target instanceof Node &&
        containerRefsRef.current.some((ref) => ref?.current?.contains(e.target))
      ) {
        return;
      }
      onOpenChange(false);
    }

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen, onOpenChange, triggerRef, menuRef]);

  function handleTriggerClick() {
    openFocusTargetRef.current = 'first';
    onOpenChange((prev) => !prev);
  }

  function handleTriggerKeyDown(e) {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      openFocusTargetRef.current = e.key === 'ArrowUp' ? 'last' : 'first';
      onOpenChange(true);
    }
  }

  function handleMenuKeyDown(e) {
    const menuEl = menuRef.current;
    if (!menuEl) return;
    const items = getMenuItems(menuEl);

    if (e.key === 'ArrowDown' && items.length > 0) {
      e.preventDefault();
      const currentIndex = items.indexOf(document.activeElement);
      const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % items.length : 0;
      items[nextIndex]?.focus();
    } else if (e.key === 'ArrowUp' && items.length > 0) {
      e.preventDefault();
      const currentIndex = items.indexOf(document.activeElement);
      const prevIndex =
        currentIndex >= 0
          ? (currentIndex - 1 + items.length) % items.length
          : items.length - 1;
      items[prevIndex]?.focus();
    } else if (
      (e.key === 'ArrowRight' || e.key === 'ArrowLeft') &&
      document.activeElement?.getAttribute?.('role') === 'menuitemradio'
    ) {
      const radios = Array.from(
        menuEl.querySelectorAll('[role="menuitemradio"]:not([disabled])')
      );
      const currentRadioIndex = radios.indexOf(document.activeElement);
      if (currentRadioIndex >= 0 && radios.length > 0) {
        e.preventDefault();
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const nextRadioIndex =
          (currentRadioIndex + delta + radios.length) % radios.length;
        radios[nextRadioIndex]?.focus();
      }
    } else if (e.key === 'Home' && items.length > 0) {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End' && items.length > 0) {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      if (trapTabsInMenu) {
        const focusables = Array.from(
          menuEl.querySelectorAll('button:not([disabled])')
        );
        if (focusables.length > 0) {
          e.preventDefault();
          const currentIndex = focusables.indexOf(document.activeElement);
          const nextIndex = e.shiftKey
            ? currentIndex <= 0
              ? focusables.length - 1
              : currentIndex - 1
            : currentIndex === -1 || currentIndex >= focusables.length - 1
              ? 0
              : currentIndex + 1;
          focusables[nextIndex]?.focus();
        }
      } else {
        onOpenChange(false);
      }
    }
  }

  return {
    handleTriggerClick,
    handleTriggerKeyDown,
    handleMenuKeyDown,
  };
}
