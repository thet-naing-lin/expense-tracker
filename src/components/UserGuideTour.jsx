import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { USER_GUIDE_STEPS } from '../lib/userGuide.js';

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

function isElementVisible(el) {
  if (!(el instanceof HTMLElement) || !el.isConnected) return false;
  let cur = el;
  while (cur && cur !== document.body) {
    if (cur.hasAttribute('hidden')) return false;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(cur);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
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

function getSpotlightRect(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const pad = 8;
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;
  const left = Math.max(4, rect.left - pad);
  const top = Math.max(4, rect.top - pad);
  const right = Math.min(vw - 4, rect.right + pad);
  const bottom = Math.min(vh - 4, rect.bottom + pad);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);

  if (width <= 0 || height <= 0) return null;
  return { top, left, width, height, right, bottom };
}

function computeCardStyle(spotlightRect) {
  if (!spotlightRect || typeof window === 'undefined') {
    return null;
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (vw < 640) {
    const spotCenterY = spotlightRect.top + spotlightRect.height / 2;
    const placeAtTop = spotCenterY > vh * 0.52;
    return placeAtTop
      ? { top: '72px', left: '16px', right: '16px' }
      : { bottom: '16px', left: '16px', right: '16px' };
  }

  const cardW = Math.min(420, vw - 32);
  const estimatedH = 300;
  const gap = 14;
  const headerClearance = 76;

  let left = spotlightRect.left;
  if (left + cardW > vw - 16) {
    left = vw - 16 - cardW;
  }
  left = Math.max(16, left);

  let top;
  if (spotlightRect.bottom + gap + estimatedH <= vh - 16) {
    top = spotlightRect.bottom + gap;
  } else if (spotlightRect.top - gap - estimatedH >= headerClearance) {
    top = spotlightRect.top - gap - estimatedH;
  } else {
    top = Math.max(
      headerClearance,
      Math.min(vh - estimatedH - 16, Math.round((vh - estimatedH) / 2))
    );
  }

  return {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    width: `${Math.round(cardW)}px`,
  };
}

/**
 * Interactive spotlight walkthrough for first-time users and manual replay.
 */
export function UserGuideTour({
  isOpen,
  activeTab,
  onSelectTab,
  onClose,
}) {
  const { t } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const cardRef = useRef(null);
  const nextBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  const steps = USER_GUIDE_STEPS;
  const totalSteps = steps.length;
  const currentStep = steps[stepIndex] || steps[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;

  // Reset to step 0 when opened and restore focus on close.
  useEffect(() => {
    if (!isOpen) return undefined;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setStepIndex(0);

    const raf =
      typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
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

  // Switch mobile/tablet view tab when a step targets another section.
  useEffect(() => {
    if (!isOpen || !currentStep?.tab || !onSelectTab) return;
    if (activeTab !== currentStep.tab) {
      onSelectTab(currentStep.tab);
    }
  }, [isOpen, currentStep, activeTab, onSelectTab]);

  const measureTarget = useCallback(
    (shouldScroll = false) => {
      if (!isOpen || !currentStep) {
        setSpotlightRect(null);
        return;
      }

      const targetEl = findVisibleTarget(currentStep.targetSelectors);
      if (!targetEl) {
        setSpotlightRect(null);
        return;
      }

      if (shouldScroll) {
        const rect = targetEl.getBoundingClientRect();
        const isFixedOrHeader =
          Boolean(targetEl.closest('header')) ||
          (typeof window !== 'undefined' &&
            typeof window.getComputedStyle === 'function' &&
            window.getComputedStyle(targetEl).position === 'fixed');
        if (!isFixedOrHeader && rect.height > 0 && typeof window !== 'undefined') {
          const vh = window.innerHeight || 768;
          const outOfView = rect.top < 84 || rect.bottom > vh - 110;
          if (outOfView && typeof targetEl.scrollIntoView === 'function') {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      }

      setSpotlightRect(getSpotlightRect(targetEl));
    },
    [isOpen, currentStep]
  );

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    measureTarget(true);

    const t1 = window.setTimeout(() => measureTarget(false), 120);
    const t2 = window.setTimeout(() => measureTarget(false), 360);
    const handleReposition = () => measureTarget(false);

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, stepIndex, activeTab, measureTarget]);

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

  const StepIcon = STEP_ICONS[currentStep.iconName] || BookOpen;
  const floatingStyle = computeCardStyle(spotlightRect);
  const isCentered = !floatingStyle;

  function handleNext() {
    if (isLast) {
      onClose();
    } else {
      setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
    }
  }

  function handleBack() {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }

  return createPortal(
    <div className="fixed inset-0 z-50" data-testid="user-guide-overlay">
      {/* Backdrop: solid dim when centered, or spotlight cutout shadow when anchored */}
      {spotlightRect ? (
        <>
          <div className="fixed inset-0" aria-hidden="true" />
          <div
            data-testid="user-guide-spotlight"
            aria-hidden="true"
            className="pointer-events-none fixed rounded-2xl ring-2 ring-emerald-400/90 transition-all duration-200 dark:ring-emerald-400"
            style={{
              top: `${spotlightRect.top}px`,
              left: `${spotlightRect.left}px`,
              width: `${spotlightRect.width}px`,
              height: `${spotlightRect.height}px`,
              boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.62)',
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px] dark:bg-slate-950/75"
        />
      )}

      {/* Positioning container */}
      <div
        className={
          isCentered
            ? 'fixed inset-0 flex items-center justify-center p-4'
            : 'pointer-events-none fixed inset-0'
        }
      >
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-guide-title"
          aria-describedby="user-guide-desc"
          style={floatingStyle || undefined}
          className={`${
            isCentered ? 'w-full max-w-md' : 'pointer-events-auto fixed'
          } rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xl transition-all duration-200 dark:border-slate-700 dark:bg-slate-900`}
        >
          {/* Top badge & close */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('userGuideBadge')}</span>
              </span>
              <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:focus-visible:ring-emerald-400/60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Step content */}
          <div className="mt-3.5 flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 shadow-xs dark:bg-emerald-500/15 dark:ring-1 dark:ring-emerald-500/30">
              <StepIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2
                id="user-guide-title"
                className="text-base font-bold leading-snug text-slate-900 dark:text-slate-100"
              >
                {t(currentStep.titleKey)}
              </h2>
              <p
                id="user-guide-desc"
                className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300"
              >
                {t(currentStep.descKey)}
              </p>
            </div>
          </div>

          {/* Helpful tip */}
          {currentStep.tipKey && (
            <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <Lightbulb
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span>{t(currentStep.tipKey)}</span>
            </div>
          )}

          {/* Step dots */}
          <div
            className="mt-4 flex items-center justify-center gap-1.5"
            role="group"
            aria-label={t('userGuideDialogLabel')}
          >
            {steps.map((step, idx) => {
              const active = idx === stepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  aria-label={t('userGuideGoToStepAria', { step: idx + 1 })}
                  aria-current={active ? 'step' : undefined}
                  className={`h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:focus-visible:ring-emerald-400/60 ${
                    active
                      ? 'w-5 bg-slate-900 dark:bg-emerald-400'
                      : 'w-2 bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600'
                  }`}
                />
              );
            })}
          </div>

          {/* Footer actions */}
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-xl px-3 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:focus-visible:ring-emerald-400/60"
            >
              {t('userGuideSkipBtn')}
            </button>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-emerald-400/60"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('userGuideBackBtn')}</span>
                </button>
              )}

              <button
                ref={nextBtnRef}
                type="button"
                onClick={handleNext}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:focus-visible:ring-emerald-400/60"
              >
                <span>
                  {isLast ? t('userGuideDoneBtn') : t('userGuideNextBtn')}
                </span>
                {!isLast && (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
