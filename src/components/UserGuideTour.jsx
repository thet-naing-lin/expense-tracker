import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Banknote,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Coins,
  Lightbulb,
  PiggyBank,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { useI18n } from '../lib/I18nContext.jsx';
import { getVisibleUserGuideSteps } from '../lib/userGuide.js';

const STEP_ICONS = {
  sparkles: Sparkles,
  plus: Plus,
  wallet: Wallet,
  search: Search,
  banknote: Banknote,
  target: Target,
  piggyBank: PiggyBank,
  coins: Coins,
  barChart: BarChart3,
  sliders: SlidersHorizontal,
};

const MAX_UNZOOMED_SCALE = 1.05;
const FALLBACK_CARD_HEIGHT = 320;
const MIN_CARD_HEIGHT = 160;
const MIN_SIDE_CARD_WIDTH = 320;

function isElementVisible(el) {
  if (!(el instanceof HTMLElement) || !el.isConnected) return false;
  let cur = el;
  while (cur && cur !== document.body) {
    if (cur.hasAttribute('hidden')) return false;
    if (
      typeof window !== 'undefined' &&
      typeof window.getComputedStyle === 'function'
    ) {
      const style = window.getComputedStyle(cur);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false;
      }
    }
    cur = cur.parentElement;
  }
  return true;
}

function findVisibleTarget(selectors = []) {
  if (typeof document === 'undefined' || !Array.isArray(selectors)) return null;
  for (const selector of selectors) {
    const matches = document.querySelectorAll(selector);
    for (const el of matches) {
      if (isElementVisible(el)) {
        return el;
      }
    }
  }
  return null;
}

function getViewportMetrics() {
  if (typeof window === 'undefined') {
    return { vw: 1024, vh: 768 };
  }
  const vv = window.visualViewport;
  if (vv && (typeof vv.scale !== 'number' || vv.scale <= MAX_UNZOOMED_SCALE)) {
    return {
      vw: vv.width || window.innerWidth || 1024,
      vh: vv.height || window.innerHeight || 768,
    };
  }
  return {
    vw: window.innerWidth || 1024,
    vh: window.innerHeight || 768,
  };
}

function getChromeBounds(vh) {
  if (typeof document === 'undefined') {
    return { headerBottom: 0, bottomBarTop: vh };
  }

  let headerBottom = 0;
  const headerEl = document.querySelector('header');
  if (headerEl && isElementVisible(headerEl)) {
    const headerRect = headerEl.getBoundingClientRect();
    if (headerRect.height > 0 && headerRect.bottom > 0) {
      headerBottom = Math.min(vh * 0.3, Math.max(0, headerRect.bottom));
    }
  }

  let bottomBarTop = vh;
  const mobileBarEl = document
    .querySelector('[data-tour="add-expense-mobile"]')
    ?.closest('nav');
  if (mobileBarEl && isElementVisible(mobileBarEl)) {
    const barRect = mobileBarEl.getBoundingClientRect();
    if (barRect.height > 0 && barRect.top < vh) {
      bottomBarTop = Math.max(vh * 0.5, barRect.top);
    }
  }

  return { headerBottom, bottomBarTop };
}

function isFixedOrHeaderElement(el) {
  if (!el) return false;
  if (el.closest('header')) return true;
  const mobileNav = document
    .querySelector('[data-tour="add-expense-mobile"]')
    ?.closest('nav');
  if (mobileNav && mobileNav.contains(el)) return true;
  if (
    typeof window !== 'undefined' &&
    typeof window.getComputedStyle === 'function'
  ) {
    return window.getComputedStyle(el).position === 'fixed';
  }
  return false;
}

export function getSpotlightRect(
  el,
  viewport = getViewportMetrics(),
  chromeBounds = getChromeBounds(viewport.vh)
) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const { vw, vh } = viewport;
  const pad = vw < 640 ? 6 : 8;
  const isChrome = isFixedOrHeaderElement(el);
  const minTop = isChrome
    ? 4
    : Math.max(4, Math.round(chromeBounds.headerBottom) + 4);
  const maxBottom = isChrome
    ? vh - 4
    : Math.min(vh - 4, Math.round(chromeBounds.bottomBarTop) - 4);

  const left = Math.max(4, rect.left - pad);
  const top = Math.max(minTop, rect.top - pad);
  const right = Math.min(vw - 4, rect.right + pad);
  const bottom = Math.min(maxBottom, rect.bottom + pad);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);

  if (width <= 0 || height <= 0) return null;
  return {
    top,
    left,
    width,
    height,
    right,
    bottom,
    isChrome,
  };
}

export function computeCardStyle(
  spotlightRect,
  cardSize = null,
  viewport = getViewportMetrics(),
  chromeBounds = getChromeBounds(viewport.vh)
) {
  if (!spotlightRect || typeof window === 'undefined') {
    return null;
  }

  const { vw, vh } = viewport;
  const edgePad = vw < 480 ? 12 : 16;
  const gap = vw < 640 ? 10 : 14;
  const headerClearance =
    chromeBounds.headerBottom > 0
      ? Math.ceil(chromeBounds.headerBottom) + 8
      : vw < 640
        ? 68
        : 76;
  const cardH = Math.max(
    MIN_CARD_HEIGHT,
    Math.round(cardSize?.height || FALLBACK_CARD_HEIGHT)
  );

  // Mobile (< md) or short landscape viewports: dock cleanly as a top or bottom sheet.
  if (vw < 768 || vh < 520) {
    const maxSheetW = 440;
    const stretchFull = vw - edgePad * 2 <= maxSheetW;
    const cardW = stretchFull ? vw - edgePad * 2 : maxSheetW;

    const horizontalStyle = stretchFull
      ? { left: `${edgePad}px`, right: `${edgePad}px` }
      : {
          left: `${Math.round(
            Math.max(
              edgePad,
              Math.min(
                vw - edgePad - cardW,
                spotlightRect.left + spotlightRect.width / 2 - cardW / 2
              )
            )
          )}px`,
          width: `${Math.round(cardW)}px`,
        };

    // Place at top only when the spotlighted target sits in the lower half
    // (e.g. mobile bottom FAB), keeping tall section headers unobstructed.
    const isLowerTarget =
      spotlightRect.top >= vh * 0.45 && spotlightRect.top - gap - 140 >= 12;

    if (isLowerTarget) {
      const spaceBelowHeader = spotlightRect.top - gap - headerClearance;
      const top =
        spaceBelowHeader >= Math.min(cardH, 240) ? headerClearance : 12;
      const maxHeight = Math.max(
        MIN_CARD_HEIGHT,
        Math.round(spotlightRect.top - gap - top)
      );
      return {
        ...horizontalStyle,
        top: `${Math.round(top)}px`,
        maxHeight: `${maxHeight}px`,
      };
    }

    const topBoundary =
      spotlightRect.isChrome && spotlightRect.bottom < vh * 0.35
        ? Math.ceil(spotlightRect.bottom) + gap
        : headerClearance;
    const maxHeight = Math.max(
      MIN_CARD_HEIGHT,
      Math.round(vh - topBoundary - edgePad)
    );

    return {
      ...horizontalStyle,
      bottom: `${edgePad}px`,
      maxHeight: `${maxHeight}px`,
    };
  }

  // Tablet, Laptop, and PC (>= 768px and vh >= 520px)
  const cardW = Math.min(420, vw - edgePad * 2);
  let alignedLeft = spotlightRect.left;
  if (spotlightRect.width < cardW * 0.7 && spotlightRect.right > vw * 0.65) {
    alignedLeft = spotlightRect.right - cardW;
  }
  alignedLeft = Math.max(edgePad, Math.min(vw - edgePad - cardW, alignedLeft));

  // 1. Below spotlighted target
  if (spotlightRect.bottom + gap + cardH <= vh - edgePad) {
    const top = Math.max(headerClearance, spotlightRect.bottom + gap);
    return {
      top: `${Math.round(top)}px`,
      left: `${Math.round(alignedLeft)}px`,
      width: `${Math.round(cardW)}px`,
      maxHeight: `${Math.max(MIN_CARD_HEIGHT, Math.round(vh - top - edgePad))}px`,
    };
  }

  // 2. Above spotlighted target
  if (spotlightRect.top - gap - cardH >= headerClearance) {
    const top = spotlightRect.top - gap - cardH;
    return {
      top: `${Math.round(top)}px`,
      left: `${Math.round(alignedLeft)}px`,
      width: `${Math.round(cardW)}px`,
      maxHeight: `${Math.max(
        MIN_CARD_HEIGHT,
        Math.round(spotlightRect.top - gap - headerClearance)
      )}px`,
    };
  }

  // 3. Beside tall target when wide PC gutters exist
  const spaceRight = vw - spotlightRect.right - gap - edgePad;
  const spaceLeft = spotlightRect.left - gap - edgePad;
  if (spaceRight >= MIN_SIDE_CARD_WIDTH) {
    const sideW = Math.min(420, spaceRight);
    const top = Math.max(
      headerClearance,
      Math.min(vh - edgePad - cardH, spotlightRect.top)
    );
    return {
      top: `${Math.round(top)}px`,
      left: `${Math.round(spotlightRect.right + gap)}px`,
      width: `${Math.round(sideW)}px`,
      maxHeight: `${Math.max(MIN_CARD_HEIGHT, Math.round(vh - top - edgePad))}px`,
    };
  }
  if (spaceLeft >= MIN_SIDE_CARD_WIDTH) {
    const sideW = Math.min(420, spaceLeft);
    const top = Math.max(
      headerClearance,
      Math.min(vh - edgePad - cardH, spotlightRect.top)
    );
    return {
      top: `${Math.round(top)}px`,
      left: `${Math.round(spotlightRect.left - gap - sideW)}px`,
      width: `${Math.round(sideW)}px`,
      maxHeight: `${Math.max(MIN_CARD_HEIGHT, Math.round(vh - top - edgePad))}px`,
    };
  }

  // 4. Fallback for tall & wide sections on Tablet / Laptop / 1440p PC:
  // dock at bottom-right so section title, KPIs, and top controls stay visible.
  return {
    bottom: `${edgePad}px`,
    right: `${edgePad}px`,
    width: `${Math.round(cardW)}px`,
    maxHeight: `${Math.max(MIN_CARD_HEIGHT, Math.round(vh - headerClearance - edgePad))}px`,
  };
}

function scrollTargetIntoView(targetEl, viewport, chromeBounds) {
  if (!targetEl || isFixedOrHeaderElement(targetEl)) return;
  const rect = targetEl.getBoundingClientRect();
  if (rect.height <= 0 || typeof window === 'undefined') return;

  const isMobileLayout = viewport.vw < 768 || viewport.vh < 520;
  const safeTop = chromeBounds.headerBottom + 12;
  const safeBottom = chromeBounds.bottomBarTop - 16;
  const availableH = Math.max(MIN_CARD_HEIGHT, safeBottom - safeTop);
  const isTall = rect.height >= availableH * 0.72;

  const alreadyInGoodView = isMobileLayout
    ? rect.top >= safeTop - 4 && rect.top <= safeTop + 24
    : isTall
      ? rect.top >= safeTop - 4 && rect.top <= safeTop + 48
      : rect.top >= safeTop && rect.bottom <= safeBottom;

  if (alreadyInGoodView) return;

  const desiredTop = isMobileLayout || isTall ? safeTop : safeTop + 12;
  const docScrollHeight = document.documentElement?.scrollHeight || 0;

  if (typeof window.scrollTo === 'function' && docScrollHeight > 0) {
    const targetScrollY = Math.max(
      0,
      Math.round((window.scrollY || 0) + rect.top - desiredTop)
    );
    if (Math.abs(targetScrollY - (window.scrollY || 0)) > 2) {
      window.scrollTo({ top: targetScrollY, behavior: 'auto' });
    }
    return;
  }

  if (typeof targetEl.scrollIntoView === 'function') {
    const prevScrollMarginTop = targetEl.style.scrollMarginTop;
    targetEl.style.scrollMarginTop = `${Math.ceil(desiredTop)}px`;
    targetEl.scrollIntoView({
      behavior: 'auto',
      block: 'start',
    });
    if (prevScrollMarginTop) {
      targetEl.style.scrollMarginTop = prevScrollMarginTop;
    } else {
      targetEl.style.removeProperty('scroll-margin-top');
    }
  }
}

export function computePointerStyle(spotlightRect, cardBox) {
  if (
    !spotlightRect ||
    !cardBox ||
    cardBox.width <= 0 ||
    cardBox.height <= 0
  ) {
    return null;
  }

  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

  if (cardBox.top >= spotlightRect.bottom - 2) {
    const cx = clamp(
      spotlightRect.left + spotlightRect.width / 2,
      cardBox.left + 22,
      cardBox.right - 22
    );
    return {
      side: 'top',
      style: {
        top: `${Math.round(cardBox.top - 6)}px`,
        left: `${Math.round(cx - 6)}px`,
      },
    };
  }

  if (cardBox.bottom <= spotlightRect.top + 2) {
    const cx = clamp(
      spotlightRect.left + spotlightRect.width / 2,
      cardBox.left + 22,
      cardBox.right - 22
    );
    return {
      side: 'bottom',
      style: {
        top: `${Math.round(cardBox.bottom - 6)}px`,
        left: `${Math.round(cx - 6)}px`,
      },
    };
  }

  if (cardBox.left >= spotlightRect.right - 2) {
    const cy = clamp(
      spotlightRect.top + Math.min(80, spotlightRect.height / 2),
      cardBox.top + 22,
      cardBox.bottom - 22
    );
    return {
      side: 'left',
      style: {
        top: `${Math.round(cy - 6)}px`,
        left: `${Math.round(cardBox.left - 6)}px`,
      },
    };
  }

  if (cardBox.right <= spotlightRect.left + 2) {
    const cy = clamp(
      spotlightRect.top + Math.min(80, spotlightRect.height / 2),
      cardBox.top + 22,
      cardBox.bottom - 22
    );
    return {
      side: 'right',
      style: {
        top: `${Math.round(cy - 6)}px`,
        left: `${Math.round(cardBox.right - 6)}px`,
      },
    };
  }

  return null;
}

const POINTER_BORDER_CLASSES = {
  top: 'border-t border-l',
  bottom: 'border-b border-r',
  left: 'border-b border-l',
  right: 'border-t border-r',
};

function sameRect(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.top - b.top) <= 1 &&
    Math.abs(a.left - b.left) <= 1 &&
    Math.abs(a.width - b.width) <= 1 &&
    Math.abs(a.height - b.height) <= 1 &&
    a.isChrome === b.isChrome
  );
}

function sameLayoutState(a, b) {
  return (
    sameRect(a.spotlightRect, b.spotlightRect) &&
    sameRect(a.cardBox, b.cardBox) &&
    Math.abs((a.cardSize?.height || 0) - (b.cardSize?.height || 0)) <= 1 &&
    Math.abs((a.cardSize?.width || 0) - (b.cardSize?.width || 0)) <= 1 &&
    Math.abs(a.viewport.vw - b.viewport.vw) <= 1 &&
    Math.abs(a.viewport.vh - b.viewport.vh) <= 1 &&
    Math.abs(a.chromeBounds.headerBottom - b.chromeBounds.headerBottom) <= 1 &&
    Math.abs(a.chromeBounds.bottomBarTop - b.chromeBounds.bottomBarTop) <= 1
  );
}

/**
 * Interactive spotlight walkthrough for first-time users and manual replay.
 */
function getStepTargetTab(step) {
  if (!step?.tab) return null;
  if (
    step.desktopTab &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(min-width: 1024px)').matches
  ) {
    return step.desktopTab;
  }
  return step.tab;
}

export function UserGuideTour({
  isOpen,
  activeTab,
  modules = null,
  onSelectTab,
  onClose,
}) {
  const { t, language } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);
  const [layoutState, setLayoutState] = useState(() => {
    const viewport = getViewportMetrics();
    return {
      spotlightRect: null,
      cardSize: null,
      cardBox: null,
      viewport,
      chromeBounds: { headerBottom: 0, bottomBarTop: viewport.vh },
    };
  });
  const cardRef = useRef(null);
  const nextBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  const steps = getVisibleUserGuideSteps(modules);
  const totalSteps = steps.length;
  const safeStepIndex = Math.min(stepIndex, Math.max(0, totalSteps - 1));
  const currentStep = steps[safeStepIndex] || steps[0];
  const isFirst = safeStepIndex === 0;
  const isLast = safeStepIndex === totalSteps - 1;

  // Reset to step 0 when opened and restore focus on close.
  useEffect(() => {
    if (!isOpen) return undefined;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setStepIndex(0);

    const raf =
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(() => nextBtnRef.current?.focus())
        : null;

    return () => {
      if (raf !== null) {
        window.cancelAnimationFrame?.(raf);
      }
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        prev.focus();
      }
    };
  }, [isOpen]);

  // Switch active view tab when a step targets another section.
  useEffect(() => {
    const targetTab = getStepTargetTab(currentStep);
    if (!isOpen || !targetTab || !onSelectTab) return;
    if (activeTab !== targetTab) {
      onSelectTab(targetTab);
    }
  }, [isOpen, currentStep, activeTab, onSelectTab]);

  const measureLayout = useCallback(
    (shouldScroll = false) => {
      const viewport = getViewportMetrics();
      const chromeBounds = getChromeBounds(viewport.vh);

      if (!isOpen || !currentStep) {
        setLayoutState((prev) => {
          const next = {
            spotlightRect: null,
            cardSize: null,
            cardBox: null,
            viewport,
            chromeBounds,
          };
          return sameLayoutState(prev, next) ? prev : next;
        });
        return null;
      }

      const targetEl = findVisibleTarget(currentStep.targetSelectors);
      if (targetEl && shouldScroll) {
        scrollTargetIntoView(targetEl, viewport, chromeBounds);
      }

      const spotlightRect = targetEl
        ? getSpotlightRect(targetEl, viewport, chromeBounds)
        : null;

      const cardEl = cardRef.current;
      const rawCardH = cardEl
        ? Math.max(cardEl.scrollHeight + 2, cardEl.offsetHeight)
        : 0;
      const rawCardW = cardEl ? cardEl.offsetWidth : 0;
      const cardSize =
        rawCardH > 2 ? { width: rawCardW, height: rawCardH } : null;
      const domCardRect = cardEl?.getBoundingClientRect?.();
      const cardBox =
        domCardRect && domCardRect.width > 0 && domCardRect.height > 0
          ? {
              top: domCardRect.top,
              left: domCardRect.left,
              right: domCardRect.right,
              bottom: domCardRect.bottom,
              width: domCardRect.width,
              height: domCardRect.height,
            }
          : null;

      setLayoutState((prev) => {
        const next = {
          spotlightRect,
          cardSize,
          cardBox,
          viewport,
          chromeBounds,
        };
        return sameLayoutState(prev, next) ? prev : next;
      });

      return targetEl;
    },
    [isOpen, currentStep]
  );

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const targetEl = measureLayout(true);

    const t1 = window.setTimeout(() => measureLayout(false), 120);
    const t2 = window.setTimeout(() => measureLayout(false), 360);
    const t3 = window.setTimeout(() => measureLayout(false), 600);
    const handleReposition = () => measureLayout(false);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleReposition);
      if (targetEl) observer.observe(targetEl);
      if (cardRef.current) observer.observe(cardRef.current);
    }

    const vv = window.visualViewport;
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    vv?.addEventListener('resize', handleReposition);
    vv?.addEventListener('scroll', handleReposition);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      observer?.disconnect();
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      vv?.removeEventListener('resize', handleReposition);
      vv?.removeEventListener('scroll', handleReposition);
    };
  }, [isOpen, stepIndex, activeTab, language, measureLayout]);

  // Keyboard handling: Escape to skip/close, Tab trapped inside tour card.
  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key === 'Tab') {
        const panel = cardRef.current;
        if (!panel) return;
        const focusables = Array.from(
          panel.querySelectorAll('button:not([disabled])')
        ).filter((el) => el instanceof HTMLElement);
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        const inside = panel.contains(active);

        if (e.shiftKey) {
          if (!inside || active === first) {
            e.preventDefault();
            last.focus();
          }
        } else if (!inside || active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const { spotlightRect, cardSize, cardBox, viewport, chromeBounds } = layoutState;
  const StepIcon = STEP_ICONS[currentStep.iconName] || BookOpen;
  const floatingStyle = computeCardStyle(
    spotlightRect,
    cardSize,
    viewport,
    chromeBounds
  );
  const isCentered = !floatingStyle;
  const pointer = isCentered
    ? null
    : computePointerStyle(spotlightRect, cardBox);
  const centeredStyle = isCentered
    ? {
        maxHeight: `${Math.max(
          MIN_CARD_HEIGHT,
          Math.round(viewport.vh - (viewport.vw < 640 ? 24 : 32))
        )}px`,
      }
    : undefined;

  function goToStep(nextIndex) {
    const clamped = Math.max(0, Math.min(totalSteps - 1, nextIndex));
    const nextStep = steps[clamped];
    const targetTab = getStepTargetTab(nextStep);
    if (targetTab && onSelectTab && activeTab !== targetTab) {
      onSelectTab(targetTab);
    }
    setStepIndex(clamped);
  }

  function handleNext() {
    if (isLast) {
      onClose();
    } else {
      goToStep(safeStepIndex + 1);
    }
  }

  function handleBack() {
    goToStep(safeStepIndex - 1);
  }

  return createPortal(
    <div className="fixed inset-0 z-50" data-testid="user-guide-overlay">
      {/* Backdrop: solid dim when centered, or spotlight cutout shadow when anchored */}
      {spotlightRect ? (
        <>
          <div
            className="fixed inset-0 touch-none overscroll-none"
            aria-hidden="true"
          />
          <div
            data-testid="user-guide-spotlight"
            aria-hidden="true"
            className="pointer-events-none fixed rounded-2xl bg-transparent ring-2 ring-emerald-500/95 transition-all duration-200 dark:bg-emerald-300/[0.06] dark:ring-emerald-300"
            style={{
              top: `${spotlightRect.top}px`,
              left: `${spotlightRect.left}px`,
              width: `${spotlightRect.width}px`,
              height: `${spotlightRect.height}px`,
              boxShadow:
                'var(--guide-spotlight-shadow, 0 0 0 3px rgba(16, 185, 129, 0.25), 0 0 0 9999px rgba(15, 23, 42, 0.62))',
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 touch-none overscroll-none bg-slate-950/55 dark:bg-slate-950/80"
        />
      )}

      {/* Positioning container */}
      <div
        className={
          isCentered
            ? 'fixed inset-0 flex items-center justify-center p-3 sm:p-4'
            : 'pointer-events-none fixed inset-0'
        }
      >
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-guide-title"
          aria-describedby="user-guide-desc"
          style={floatingStyle || centeredStyle}
          className={`${
            isCentered ? 'w-full max-w-md' : 'pointer-events-auto fixed'
          } ${
            floatingStyle?.bottom ? 'mb-[env(safe-area-inset-bottom)]' : ''
          } touch-pan-y overflow-y-auto overscroll-contain rounded-[4px] border border-slate-300 bg-white p-4 transition-[transform,opacity] duration-200 sm:p-5 dark:border-emerald-400/45 dark:bg-slate-900 dark:ring-1 dark:ring-emerald-400/20`}
        >
          {/* Top badge & close */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 sm:text-xs dark:border-emerald-800/70 dark:bg-emerald-950/70 dark:text-emerald-300">
                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('userGuideBadge')}</span>
              </span>
              <span className="text-[11px] font-semibold tabular-nums text-slate-500 sm:text-xs dark:text-slate-400">
                {t('userGuideStepOf', {
                  current: stepIndex + 1,
                  total: totalSteps,
                })}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t('userGuideCloseAria')}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:focus-visible:ring-emerald-400/60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Step content */}
          <div className="mt-3 flex items-start gap-2.5 sm:mt-3.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 shadow-xs sm:h-10 sm:w-10 dark:bg-emerald-500/15 dark:ring-1 dark:ring-emerald-500/30">
              <StepIcon className="h-4.5 w-4.5 sm:h-5 sm:w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2
                id="user-guide-title"
                className="text-sm font-bold leading-snug text-slate-900 sm:text-base dark:text-slate-100"
              >
                {t(currentStep.titleKey)}
              </h2>
              <p
                id="user-guide-desc"
                className="mt-1 text-[13px] leading-relaxed text-slate-600 sm:mt-1.5 sm:text-sm dark:text-slate-300"
              >
                {t(currentStep.descKey)}
              </p>
            </div>
          </div>

          {/* Helpful tip */}
          {currentStep.tipKey && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-2.5 py-2 text-xs leading-relaxed text-amber-900 sm:mt-3.5 sm:px-3 sm:py-2.5 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <Lightbulb
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span className="min-w-0">{t(currentStep.tipKey)}</span>
            </div>
          )}

          {/* Step dots */}
          <div
            className="mt-3 flex flex-wrap items-center justify-center gap-0.5 sm:mt-4"
            role="group"
            aria-label={t('userGuideDialogLabel')}
          >
            {steps.map((step, idx) => {
              const active = idx === stepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => goToStep(idx)}
                  aria-label={t('userGuideGoToStepAria', { step: idx + 1 })}
                  aria-current={active ? 'step' : undefined}
                  className="inline-flex h-6 items-center justify-center rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:focus-visible:ring-emerald-400/60"
                >
                  <span
                    aria-hidden="true"
                    className={`block h-2 rounded-full transition-all ${
                      active
                        ? 'w-5 bg-slate-900 dark:bg-emerald-400'
                        : 'w-2 bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Footer actions */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 sm:mt-4 sm:pt-3.5 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 sm:px-3 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:focus-visible:ring-emerald-400/60"
            >
              {t('userGuideSkipBtn')}
            </button>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-emerald-400/60"
                >
                  <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('userGuideBackBtn')}</span>
                </button>
              )}

              <button
                ref={nextBtnRef}
                type="button"
                onClick={handleNext}
                className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40 sm:px-4 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:focus-visible:ring-emerald-400/60"
              >
                <span>
                  {isLast ? t('userGuideDoneBtn') : t('userGuideNextBtn')}
                </span>
                {!isLast && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
        {pointer && (
          <div
            data-testid="user-guide-pointer"
            aria-hidden="true"
            style={pointer.style}
            className={`pointer-events-none fixed h-3 w-3 rotate-45 ${
              POINTER_BORDER_CLASSES[pointer.side]
            } border-slate-200/90 bg-white dark:border-emerald-400/50 dark:bg-slate-900`}
          />
        )}
      </div>
    </div>,
    document.body
  );
}
