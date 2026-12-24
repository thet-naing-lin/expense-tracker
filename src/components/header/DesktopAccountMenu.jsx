import { useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronRight,
  LogOut,
  ShieldAlert,
  UserCircle,
} from 'lucide-react';
import { useI18n } from '../../lib/I18nContext.jsx';
import { useMenuNavigation } from './useMenuNavigation.js';
import { Tooltip } from '../Tooltip.jsx';

/**
 * Desktop account dropdown trigger and accessible menu panel.
 * Supports `variant="header"` (default drop-down) and `variant="sidebar"`
 * (full-width footer row that opens upward).
 */
export function DesktopAccountMenu({
  userEmail,
  isDemoMode,
  variant = 'header',
  collapsed = false,
  onOpenUserGuide,
  onOpenAccount,
  onOpenAnalytics,
  onSignOut,
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const { handleTriggerClick, handleTriggerKeyDown, handleMenuKeyDown } =
    useMenuNavigation({
      isOpen: open,
      onOpenChange: setOpen,
      triggerRef,
      menuRef,
      containerRefs: [containerRef],
    });

  function runAndClose(action) {
    setOpen(false);
    action();
  }

  const isSidebar = variant === 'sidebar';

  const triggerContent = isSidebar ? (
    <Tooltip
      content={userEmail || t('accountMenuLabel')}
      placement="right"
      disabled={!collapsed || open}
      className="block w-full"
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        aria-label={t('accountMenuLabel')}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex min-h-10 w-full items-center rounded-[4px] text-left text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:text-slate-200 dark:hover:bg-slate-800 ${
          collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-2'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <UserCircle
            className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          {!collapsed && (
            <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
              {userEmail}
            </span>
          )}
        </span>
        {!collapsed && (
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        )}
      </button>
    </Tooltip>
  ) : (
    <Tooltip content={t('accountMenuLabel')} placement="bottom" disabled={open}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        aria-label={t('accountMenuLabel')}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex h-9 items-center gap-1 rounded-xl bg-slate-100/90 px-2.5 text-slate-700 transition hover:bg-slate-200/80 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-emerald-400/60"
      >
        <UserCircle className="h-4.5 w-4.5" aria-hidden="true" />
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-500 transition-transform dark:text-slate-400 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>
    </Tooltip>
  );

  const menuPositionClass = isSidebar
    ? collapsed
      ? 'bottom-0 left-full ml-2 w-64'
      : 'bottom-full left-0 mb-2 w-60'
    : 'top-full right-0 mt-1.5 w-64';

  return (
    <div
      ref={containerRef}
      className={isSidebar ? 'relative block' : 'relative hidden lg:block'}
    >
      {triggerContent}

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={t('accountMenuLabel')}
          onKeyDown={handleMenuKeyDown}
          className={`absolute z-40 rounded-[4px] border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 ${menuPositionClass}`}
        >
          <div className="border-b border-slate-100 px-2.5 py-2 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {t('accountSignedInAs')}
            </p>
            <p className="mt-0.5 truncate text-xs font-medium text-slate-700 dark:text-slate-200">
              {userEmail}
            </p>
          </div>

          <div className="mt-1.5 space-y-1">
            {onOpenUserGuide && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenUserGuide)}
                className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
              >
                <span className="flex items-center gap-2.5">
                  <BookOpen
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{t('userGuideBtn')}</span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </button>
            )}

            {onOpenAccount && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenAccount)}
                className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
              >
                <span className="flex items-center gap-2.5">
                  <ShieldAlert
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{t('accountDataBtn')}</span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </button>
            )}

            {onOpenAnalytics && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenAnalytics)}
                className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
              >
                <span className="flex items-center gap-2.5">
                  <BarChart3
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>Usage Analytics</span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => runAndClose(onSignOut)}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 dark:text-rose-400 dark:hover:bg-rose-950/50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{isDemoMode ? t('exitDemo') : t('signOutLabel')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
