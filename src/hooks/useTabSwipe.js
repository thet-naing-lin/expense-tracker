import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export const MOBILE_TAB_ORDER = ['expenses', 'budget', 'analytics', 'savings'];
export const TABLET_TAB_ORDER = [
  'expenses',
  'budget',
  'analytics',
  'savings',
  'all',
];

const DIRECTION_LOCK_PX = 8;
const MIN_SWIPE_DISTANCE = 56;
const MAX_SWIPE_THRESHOLD = 140;
const SWIPE_THRESHOLD_RATIO = 0.22;
const FLICK_MIN_DISTANCE = 36;
const FLICK_MIN_VELOCITY = 0.45; // px/ms
const EDGE_GUARD_PX = 20;
const EDGE_RESISTANCE = 0.28;
const MAX_EDGE_OFFSET = 72;
const MAX_EDGE_INDICATOR_PROGRESS = 0.18;
const SNAP_BACK_MS = 280;
const DRAG_MAX_FADE = 0.28;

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
 * Maps a (possibly fractional) mobile tab index (0..3) onto the 5-column
 * MobileBottomBar grid column (0, 1, 3, 4), gliding across the center `+` slot.
 */
export function mapTabIndexToMobileGridCol(tabIndex) {
  if (tabIndex <= 1) return tabIndex;
  if (tabIndex < 2) return 1 + (tabIndex - 1) * 2;
  return tabIndex + 1;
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

  if (
    typeof window === 'undefined' ||
    typeof window.getComputedStyle !== 'function'
  ) {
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

function prefersReducedMotion() {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  return Boolean(
    window.matchMedia('(prefers-reduced-motion: reduce)')?.matches
  );
}

function clearPanelInlineStyles(panelEl) {
  if (!panelEl) return;
  panelEl.style.transition = '';
  panelEl.style.transform = '';
  panelEl.style.opacity = '';
  panelEl.style.willChange = '';
}

function setIndicatorVars(rootEl, dragProgress, mobileColOffset, dragging) {
  if (!rootEl) return;
  if (dragging) {
    rootEl.dataset.tabDragging = 'true';
  } else {
    delete rootEl.dataset.tabDragging;
  }
  rootEl.style.setProperty('--tab-drag-progress', String(dragProgress));
  rootEl.style.setProperty(
    '--tab-mobile-drag-col-offset',
    String(mobileColOffset)
  );
}

function computeDragMetrics(dx, currentIdx, tabCount, containerWidth) {
  const isAtStartEdge = currentIdx === 0 && dx > 0;
  const isAtEndEdge = currentIdx === tabCount - 1 && dx < 0;

  if (isAtStartEdge) {
    const offsetX = Math.min(dx * EDGE_RESISTANCE, MAX_EDGE_OFFSET);
    const progress = -Math.min(
      MAX_EDGE_INDICATOR_PROGRESS,
      offsetX / containerWidth
    );
    const mobileColOffset =
      mapTabIndexToMobileGridCol(currentIdx + progress) -
      mapTabIndexToMobileGridCol(currentIdx);
    return { offsetX, progress, mobileColOffset, isEdge: true };
  }

  if (isAtEndEdge) {
    const offsetX = Math.max(dx * EDGE_RESISTANCE, -MAX_EDGE_OFFSET);
    const progress = Math.min(
      MAX_EDGE_INDICATOR_PROGRESS,
      -offsetX / containerWidth
    );
    const mobileColOffset =
      mapTabIndexToMobileGridCol(currentIdx + progress) -
      mapTabIndexToMobileGridCol(currentIdx);
    return { offsetX, progress, mobileColOffset, isEdge: true };
  }

  const offsetX = dx;
  const progress = Math.max(-1, Math.min(1, -dx / containerWidth));
  const mobileColOffset =
    mapTabIndexToMobileGridCol(currentIdx + progress) -
    mapTabIndexToMobileGridCol(currentIdx);
  return { offsetX, progress, mobileColOffset, isEdge: false };
}

/**
 * Enables interactive drag-to-follow horizontal tab swiping, live sliding
 * indicator CSS custom properties, and directional slide-in animations on
 * mobile and tablet viewports without re-rendering React during touchmove.
 */
export function useTabSwipe({
  activeTab,
  isTablet,
  enabled,
  swipeEnabled = enabled,
  onSelectTab,
}) {
  const tabOrder = getTabOrder(isTablet);
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const prevTabRef = useRef(activeTab);
  const gestureRef = useRef(null);
  const snapTimerRef = useRef(null);
  const indicatorRafRef = useRef(null);
  const pendingIndicatorReleaseRef = useRef(false);
  const [transition, setTransition] = useState({ direction: null, seq: 0 });

  const cancelPendingTimers = useCallback(() => {
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    if (indicatorRafRef.current !== null) {
      if (typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(indicatorRafRef.current);
      }
      indicatorRafRef.current = null;
    }
  }, []);

  useEffect(() => cancelPendingTimers, [cancelPendingTimers]);

  const snapBackPanel = useCallback(
    (panelEl, rootEl) => {
      cancelPendingTimers();
      setIndicatorVars(rootEl, 0, 0, false);

      if (!panelEl) return;
      if (prefersReducedMotion()) {
        clearPanelInlineStyles(panelEl);
        return;
      }

      panelEl.style.transition =
        'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out';
      panelEl.style.transform = 'translate3d(0, 0, 0)';
      panelEl.style.opacity = '1';

      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        clearPanelInlineStyles(panelEl);
      }, SNAP_BACK_MS);
    },
    [cancelPendingTimers]
  );

  useLayoutEffect(() => {
    const prevTab = prevTabRef.current;
    prevTabRef.current = activeTab;

    if (!enabled) {
      cancelPendingTimers();
      pendingIndicatorReleaseRef.current = false;
      clearPanelInlineStyles(panelRef.current);
      setIndicatorVars(rootRef.current, 0, 0, false);
      setTransition((prev) =>
        prev.direction ? { ...prev, direction: null } : prev
      );
      return;
    }

    if (prevTab !== activeTab) {
      const direction = getTabSwitchDirection(prevTab, activeTab, tabOrder);
      if (direction) {
        setTransition((prev) => ({ direction, seq: prev.seq + 1 }));
      }
    }

    if (pendingIndicatorReleaseRef.current) {
      pendingIndicatorReleaseRef.current = false;
      const rootEl = rootRef.current;
      if (typeof window.requestAnimationFrame === 'function') {
        indicatorRafRef.current = window.requestAnimationFrame(() => {
          indicatorRafRef.current = null;
          setIndicatorVars(rootEl, 0, 0, false);
        });
      } else {
        setIndicatorVars(rootEl, 0, 0, false);
      }
    }
  }, [activeTab, cancelPendingTimers, enabled, tabOrder]);

  const onTouchStart = useCallback(
    (e) => {
      cancelPendingTimers();
      pendingIndicatorReleaseRef.current = false;
      gestureRef.current = null;

      if (!swipeEnabled || !e.touches || e.touches.length !== 1) return;

      const touch = e.touches[0];
      const viewportWidth =
        typeof window !== 'undefined' ? window.innerWidth : 0;
      if (
        viewportWidth > 0 &&
        (touch.clientX < EDGE_GUARD_PX ||
          touch.clientX > viewportWidth - EDGE_GUARD_PX)
      ) {
        return;
      }

      if (shouldIgnoreSwipeStart(e.target, e.currentTarget)) return;

      const containerWidth = Math.max(
        e.currentTarget?.offsetWidth || viewportWidth || 360,
        1
      );

      gestureRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        containerWidth,
        locked: null,
        lastProgress: 0,
      };
    },
    [cancelPendingTimers, swipeEnabled]
  );

  const onTouchMove = useCallback(
    (e) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.locked === 'vertical') return;

      const panelEl = panelRef.current || e.currentTarget;
      const rootEl = rootRef.current;

      if (!e.touches || e.touches.length !== 1) {
        if (gesture.locked === 'horizontal') {
          snapBackPanel(panelEl, rootEl);
        }
        gestureRef.current = null;
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - gesture.startX;
      const dy = touch.clientY - gesture.startY;

      if (gesture.locked === null) {
        if (
          Math.abs(dx) < DIRECTION_LOCK_PX &&
          Math.abs(dy) < DIRECTION_LOCK_PX
        ) {
          return;
        }
        if (Math.abs(dy) > Math.abs(dx)) {
          gesture.locked = 'vertical';
          return;
        }
        gesture.locked = 'horizontal';
        // Clear any running enter animation so inline drag transform has full control.
        setTransition((prev) =>
          prev.direction ? { ...prev, direction: null } : prev
        );
      }

      const currentIdx = tabOrder.indexOf(activeTab);
      const effectiveIdx = currentIdx === -1 ? 0 : currentIdx;
      const { offsetX, progress, mobileColOffset } = computeDragMetrics(
        dx,
        effectiveIdx,
        tabOrder.length,
        gesture.containerWidth
      );
      gesture.lastProgress = progress;

      if (panelEl) {
        const roundedOffset = Math.round(offsetX * 100) / 100;
        panelEl.style.transition = 'none';
        panelEl.style.willChange = 'transform, opacity';
        panelEl.style.transform = `translate3d(${roundedOffset}px, 0, 0)`;
        const fade = Math.min(
          Math.abs(offsetX) / (gesture.containerWidth * 1.4),
          DRAG_MAX_FADE
        );
        panelEl.style.opacity = String(1 - fade);
      }

      setIndicatorVars(rootEl, progress, mobileColOffset, true);
    },
    [activeTab, snapBackPanel, tabOrder]
  );

  const onTouchEnd = useCallback(
    (e) => {
      const gesture = gestureRef.current;
      gestureRef.current = null;
      if (!gesture || gesture.locked === 'vertical') return;

      const panelEl = panelRef.current || e.currentTarget;
      const rootEl = rootRef.current;

      if (
        !swipeEnabled ||
        !e.changedTouches ||
        e.changedTouches.length !== 1
      ) {
        if (gesture.locked === 'horizontal') {
          snapBackPanel(panelEl, rootEl);
        }
        return;
      }

      const touch = e.changedTouches[0];
      const dx = touch.clientX - gesture.startX;
      const dy = touch.clientY - gesture.startY;
      const elapsed = Math.max(Date.now() - gesture.startTime, 1);
      const velocityX = Math.abs(dx) / elapsed;

      const commitThreshold = Math.max(
        MIN_SWIPE_DISTANCE,
        Math.min(
          gesture.containerWidth * SWIPE_THRESHOLD_RATIO,
          MAX_SWIPE_THRESHOLD
        )
      );
      const isHorizontal =
        gesture.locked === 'horizontal' || Math.abs(dx) >= Math.abs(dy) * 1.5;
      const passesDistance = Math.abs(dx) >= commitThreshold;
      const passesFlick =
        Math.abs(dx) >= FLICK_MIN_DISTANCE && velocityX >= FLICK_MIN_VELOCITY;

      const currentIdx = tabOrder.indexOf(activeTab);
      const effectiveIdx = currentIdx === -1 ? 0 : currentIdx;
      const nextIdx = dx < 0 ? effectiveIdx + 1 : effectiveIdx - 1;
      const canAdvance = nextIdx >= 0 && nextIdx < tabOrder.length;

      if (!isHorizontal || (!passesDistance && !passesFlick) || !canAdvance) {
        if (gesture.locked === 'horizontal') {
          snapBackPanel(panelEl, rootEl);
        }
        return;
      }

      // Hand off indicator smoothly from the dragged position into the target tab.
      if (gesture.locked === 'horizontal' && rootEl) {
        const currentVisual = effectiveIdx + gesture.lastProgress;
        const targetProgress = currentVisual - nextIdx;
        const targetMobileColOffset =
          mapTabIndexToMobileGridCol(currentVisual) -
          mapTabIndexToMobileGridCol(nextIdx);
        setIndicatorVars(rootEl, targetProgress, targetMobileColOffset, true);
        pendingIndicatorReleaseRef.current = true;
      } else {
        setIndicatorVars(rootEl, 0, 0, false);
      }

      clearPanelInlineStyles(panelEl);
      onSelectTab(tabOrder[nextIdx]);
    },
    [activeTab, onSelectTab, snapBackPanel, swipeEnabled, tabOrder]
  );

  const onTouchCancel = useCallback(
    (e) => {
      const gesture = gestureRef.current;
      gestureRef.current = null;
      if (gesture?.locked === 'horizontal') {
        snapBackPanel(panelRef.current || e.currentTarget, rootRef.current);
      }
    },
    [snapBackPanel]
  );

  const onAnimationEnd = useCallback((e) => {
    if (e.target !== e.currentTarget) return;
    setTransition((prev) =>
      prev.direction ? { ...prev, direction: null } : prev
    );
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
    rootRef,
    panelRef,
    slideClassName,
    swipeHandlers,
  };
}
