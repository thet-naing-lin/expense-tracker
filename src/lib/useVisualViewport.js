import { useLayoutEffect, useState } from 'react';

const KEYBOARD_HEIGHT_THRESHOLD = 60;
const MAX_UNZOOMED_SCALE = 1.05;

/**
 * Returns the current visible viewport rectangle in layout-viewport coordinates,
 * accounting for mobile virtual keyboards (`window.visualViewport`) when available.
 */
export function getVisualViewportRect() {
  if (typeof window === 'undefined') {
    return { top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 };
  }

  const vv = window.visualViewport;
  if (vv && (typeof vv.scale !== 'number' || vv.scale <= MAX_UNZOOMED_SCALE)) {
    const top = Math.max(0, vv.offsetTop || 0);
    const left = Math.max(0, vv.offsetLeft || 0);
    const width = vv.width || window.innerWidth;
    const height = vv.height || window.innerHeight;
    return {
      top,
      left,
      width,
      height,
      bottom: top + height,
      right: left + width,
    };
  }

  return {
    top: 0,
    left: 0,
    width: window.innerWidth,
    height: window.innerHeight,
    bottom: window.innerHeight,
    right: window.innerWidth,
  };
}

function getConstrainedViewportBounds() {
  if (typeof window === 'undefined') return null;

  const vv = window.visualViewport;
  if (!vv) return null;

  const scale = typeof vv.scale === 'number' ? vv.scale : 1;
  if (scale > MAX_UNZOOMED_SCALE) return null;

  const offsetTop = Math.max(0, vv.offsetTop || 0);
  const offsetLeft = Math.max(0, vv.offsetLeft || 0);
  const heightDiff = window.innerHeight - vv.height;
  const isKeyboardOpen = heightDiff > KEYBOARD_HEIGHT_THRESHOLD;
  const isShifted = offsetTop > 1 || offsetLeft > 1;

  if (!isKeyboardOpen && !isShifted) return null;

  return {
    width: vv.width || window.innerWidth,
    height: vv.height,
    offsetTop,
    offsetLeft,
    isKeyboardOpen,
  };
}

function sameBounds(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.offsetTop === b.offsetTop &&
    a.offsetLeft === b.offsetLeft &&
    a.isKeyboardOpen === b.isKeyboardOpen
  );
}

/**
 * Tracks the active `window.visualViewport` bounds whenever a mobile virtual
 * keyboard shrinks or pans the visible area below a fixed overlay.
 * Returns `null` when the full layout viewport is visible.
 */
export function useVisualViewport(active = true) {
  const [bounds, setBounds] = useState(() =>
    active ? getConstrainedViewportBounds() : null
  );

  useLayoutEffect(() => {
    if (!active || typeof window === 'undefined') {
      setBounds(null);
      return undefined;
    }

    function syncBounds() {
      const next = getConstrainedViewportBounds();
      setBounds((prev) => (sameBounds(prev, next) ? prev : next));
    }

    syncBounds();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncBounds);
    vv?.addEventListener('scroll', syncBounds);
    window.addEventListener('resize', syncBounds);

    return () => {
      vv?.removeEventListener('resize', syncBounds);
      vv?.removeEventListener('scroll', syncBounds);
      window.removeEventListener('resize', syncBounds);
    };
  }, [active]);

  return bounds;
}
