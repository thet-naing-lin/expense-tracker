import { useLayoutEffect } from 'react';

let lockCount = 0;
let savedStyles = null;
let lastTouchX = 0;
let lastTouchY = 0;

function isScrollableOverflow(value) {
  return value === 'auto' || value === 'scroll' || value === 'overlay';
}

function canScrollInDirection(target, deltaX, deltaY) {
  if (typeof Element === 'undefined' || typeof window === 'undefined') {
    return false;
  }

  let node = target instanceof Element ? target : target?.parentElement;
  while (
    node &&
    node !== document.body &&
    node !== document.documentElement
  ) {
    const style = window.getComputedStyle(node);

    if (
      isScrollableOverflow(style.overflowY) &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      const canScrollUp = node.scrollTop > 0;
      const canScrollDown =
        node.scrollTop + node.clientHeight < node.scrollHeight - 1;

      // deltaY > 0 means finger moves down -> scrolling content upward (needs scrollTop > 0).
      if (deltaY > 0 && canScrollUp) {
        return true;
      }
      // deltaY < 0 means finger moves up -> scrolling content downward (needs room below).
      if (deltaY < 0 && canScrollDown) {
        return true;
      }
      // Don't cancel the initial touchmove on iOS WebKit when vertical delta is still 0
      // and the scrollable panel has room to scroll.
      if (
        deltaY === 0 &&
        Math.abs(deltaX) <= 4 &&
        (canScrollUp || canScrollDown)
      ) {
        return true;
      }
    }

    if (
      isScrollableOverflow(style.overflowX) &&
      node.scrollWidth > node.clientWidth + 1 &&
      Math.abs(deltaX) > Math.abs(deltaY)
    ) {
      if (deltaX > 0 && node.scrollLeft > 0) {
        return true;
      }
      if (
        deltaX < 0 &&
        node.scrollLeft + node.clientWidth < node.scrollWidth - 1
      ) {
        return true;
      }
    }

    node = node.parentElement;
  }

  return false;
}

function handleTouchStart(e) {
  if (e.touches.length === 1) {
    lastTouchX = e.touches[0].clientX;
    lastTouchY = e.touches[0].clientY;
  }
}

function handleTouchMove(e) {
  if (e.touches.length !== 1) return;

  const currentX = e.touches[0].clientX;
  const currentY = e.touches[0].clientY;
  const deltaX = currentX - lastTouchX;
  const deltaY = currentY - lastTouchY;
  lastTouchX = currentX;
  lastTouchY = currentY;

  if (!canScrollInDirection(e.target, deltaX, deltaY) && e.cancelable) {
    e.preventDefault();
  }
}

function acquireScrollLock() {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }

  lockCount += 1;
  if (lockCount > 1) return;

  const html = document.documentElement;
  const body = document.body;

  savedStyles = {
    htmlOverflow: html.style.overflow,
    htmlOverscrollBehavior: html.style.overscrollBehavior,
    bodyOverscrollBehavior: body.style.overscrollBehavior,
    bodyPaddingRight: body.style.paddingRight,
  };

  const scrollbarWidth =
    html.clientWidth > 0
      ? Math.max(0, window.innerWidth - html.clientWidth)
      : 0;

  html.style.overflow = 'hidden';
  html.style.overscrollBehavior = 'none';
  body.style.overscrollBehavior = 'none';

  if (scrollbarWidth > 0) {
    const computedPaddingRight =
      Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;
    body.style.paddingRight = `${computedPaddingRight + scrollbarWidth}px`;
  }

  document.addEventListener('touchstart', handleTouchStart, { passive: true });
  document.addEventListener('touchmove', handleTouchMove, { passive: false });
}

function releaseScrollLock() {
  if (typeof document === 'undefined' || lockCount === 0) {
    return;
  }

  lockCount -= 1;
  if (lockCount > 0) return;

  const html = document.documentElement;
  const body = document.body;

  if (savedStyles) {
    html.style.overflow = savedStyles.htmlOverflow;
    html.style.overscrollBehavior = savedStyles.htmlOverscrollBehavior;
    body.style.overscrollBehavior = savedStyles.bodyOverscrollBehavior;
    body.style.paddingRight = savedStyles.bodyPaddingRight;
    savedStyles = null;
  }

  document.removeEventListener('touchstart', handleTouchStart);
  document.removeEventListener('touchmove', handleTouchMove);
}

/**
 * Reference-counted scroll lock for modals and full-screen overlays.
 * Prevents background page scrolling on desktop (wheel/keyboard) and
 * mobile touch browsers (iOS Safari / Android Chrome) while allowing
 * internal modal scrolling without scroll-chaining.
 */
export function useScrollLock(isLocked) {
  useLayoutEffect(() => {
    if (!isLocked) return undefined;
    acquireScrollLock();
    return () => {
      releaseScrollLock();
    };
  }, [isLocked]);
}
