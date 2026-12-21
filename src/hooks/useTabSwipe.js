import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

export const MOBILE_TAB_ORDER = ['expenses', 'budget', 'analytics', 'savings'];
export const TABLET_TAB_ORDER = [
  'expenses',
  'budget',
  'analytics',
  'savings',
  'all',
];

const MIN_SWIPE_DISTANCE = 56;
const HORIZONTAL_RATIO = 1.5;
const MAX_SWIPE_DURATION_MS = 600;
const VERTICAL_CANCEL_THRESHOLD = 12;
const EDGE_GUARD_PX = 20;

const SWIPE_IGNORE_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[role="dialog"]',
  '[role="menu"]',
  '.recharts-wrapper',
  '[data-swipe-ignore]',
].join(', ');

/**
 * Returns the ordered tab IDs for the current non-desktop viewport tier.
 */
export function getTabOrder(isTablet) {
  return isTablet ? TABLET_TAB_ORDER : MOBILE_TAB_ORDER;
}

/**
 * Resolves the directional slide direction when changing between tabs.
 * Unknown tabs (such as `all` after resizing down to mobile) map to index 0.
 */
export function getTabSwitchDirection(fromTab, toTab, tabOrder) {
  const fromIdx = tabOrder.indexOf(fromTab);
  const toIdx = tabOrder.indexOf(toTab);
  const safeFrom = fromIdx === -1 ? 0 : fromIdx;
  const safeTo = toIdx === -1 ? 0 : toIdx;
  if (safeFrom === safeTo) return null;
  return safeTo > safeFrom ? 'forward' : 'backward';
}

/**
 * Returns true when a touch gesture starts on a control, overlay, chart, or
 * horizontally scrollable region that should handle its own pointer gesture.
 */
export function shouldIgnoreSwipeStart(target, boundaryEl) {
  if (!target || typeof target.closest !== 'function') return true;
  if (target.closest(SWIPE_IGNORE_SELECTOR)) return true;

  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return false;
  }

  let el = target;
  while (el && el !== boundaryEl && el !== document.body) {
    const style = window.getComputedStyle(el);
    const overflowX = style?.overflowX;
    if (
      (overflowX === 'auto' || overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 1
    ) {
      return true;
    }
    el = el.parentElement;
  }

  return false;
}

function getSlideClassName(transition) {
  if (!transition?.direction) return '';
  const slot = transition.seq % 2;
  return transition.direction === 'forward'
    ? `tab-panel-slide-from-right-${slot}`
    : `tab-panel-slide-from-left-${slot}`;
}

/**
 * Enables left/right touch swipe tab switching and directional slide
 * transition classes on mobile and tablet viewports without remounting content.
 */
export function useTabSwipe({
  activeTab,
  isTablet,
  enabled,
  swipeEnabled = enabled,
  onSelectTab,
}) {
  const tabOrder = getTabOrder(isTablet);
  const prevTabRef = useRef(activeTab);
  const gestureRef = useRef(null);
  const [transition, setTransition] = useState({ direction: null, seq: 0 });

  useLayoutEffect(() => {
    const prevTab = prevTabRef.current;
    prevTabRef.current = activeTab;

    if (!enabled) {
      setTransition((prev) => (prev.direction ? { ...prev, direction: null } : prev));
      return;
    }

    if (prevTab !== activeTab) {
      const direction = getTabSwitchDirection(prevTab, activeTab, tabOrder);
      if (direction) {
        setTransition((prev) => ({ direction, seq: prev.seq + 1 }));
      }
    }
  }, [activeTab, enabled, tabOrder]);

  const onTouchStart = useCallback(
    (e) => {
      gestureRef.current = null;
      if (!swipeEnabled || !e.touches || e.touches.length !== 1) return;

      const touch = e.touches[0];
      const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 0;
      if (
        viewportWidth > 0 &&
        (touch.clientX < EDGE_GUARD_PX ||
          touch.clientX > viewportWidth - EDGE_GUARD_PX)
      ) {
        return;
      }

      if (shouldIgnoreSwipeStart(e.target, e.currentTarget)) return;

      gestureRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        cancelled: false,
      };
    },
    [swipeEnabled]
  );

  const onTouchMove = useCallback((e) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.cancelled) return;
    if (!e.touches || e.touches.length !== 1) {
      gesture.cancelled = true;
      return;
    }

    const touch = e.touches[0];
    const dx = touch.clientX - gesture.startX;
    const dy = touch.clientY - gesture.startY;
    if (
      Math.abs(dy) > VERTICAL_CANCEL_THRESHOLD &&
      Math.abs(dy) > Math.abs(dx)
    ) {
      gesture.cancelled = true;
    }
  }, []);

  const onTouchEnd = useCallback(
    (e) => {
      const gesture = gestureRef.current;
      gestureRef.current = null;
      if (
        !gesture ||
        gesture.cancelled ||
        !swipeEnabled ||
        !e.changedTouches ||
        e.changedTouches.length !== 1
      ) {
        return;
      }

      const elapsed = Date.now() - gesture.startTime;
      if (elapsed > MAX_SWIPE_DURATION_MS) return;

      const touch = e.changedTouches[0];
      const dx = touch.clientX - gesture.startX;
      const dy = touch.clientY - gesture.startY;
      if (Math.abs(dx) < MIN_SWIPE_DISTANCE) return;
      if (Math.abs(dx) < Math.abs(dy) * HORIZONTAL_RATIO) return;

      const currentIdx = tabOrder.indexOf(activeTab);
      const effectiveIdx = currentIdx === -1 ? 0 : currentIdx;
      const nextIdx = dx < 0 ? effectiveIdx + 1 : effectiveIdx - 1;
      if (nextIdx < 0 || nextIdx >= tabOrder.length) return;

      onSelectTab(tabOrder[nextIdx]);
    },
    [activeTab, onSelectTab, swipeEnabled, tabOrder]
  );

  const onTouchCancel = useCallback(() => {
    gestureRef.current = null;
  }, []);

  const onAnimationEnd = useCallback((e) => {
    if (e.target !== e.currentTarget) return;
    setTransition((prev) => (prev.direction ? { ...prev, direction: null } : prev));
  }, []);

  const swipeHandlers = useMemo(
    () => ({
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
      onAnimationEnd,
    }),
    [onAnimationEnd, onTouchCancel, onTouchEnd, onTouchMove, onTouchStart]
  );

  const slideClassName = enabled ? getSlideClassName(transition) : '';

  return {
    tabOrder,
    slideClassName,
    swipeHandlers,
  };
}
