import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Download,
  Globe,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Tag,
  Upload,
  UserCircle,
  Wallet,
  WifiOff,
  X,
} from "lucide-react";
import { CURRENCY_LIST } from "../lib/constants.js";
import { LANGUAGES } from "../lib/i18n.js";
import { useI18n } from "../lib/I18nContext.jsx";
import { useScrollLock } from "../lib/useScrollLock.js";
import { CustomSelect } from "./CustomSelect.jsx";
import { LanguageSelect } from "./LanguageSelect.jsx";
import { ThemeToggle } from "./ThemeToggle.jsx";

export function Header({
  userEmail,
  isDemoMode,
  isOnline = true,
  pendingSyncCount = 0,
  theme = "light",
  onToggleTheme,
  displayCurrency,
  currencyDisabled,
  onChangeDisplayCurrency,
  onOpenCategories,
  onOpenCurrencySettings,
  onOpenExport,
  onOpenImport,
  onOpenAccount,
  onOpenAddExpense,
  onRefresh,
  isRefreshing,
  onSignOut,
}) {
  const { language, setLanguage, t, tCurrency } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopAccountOpen, setDesktopAccountOpen] = useState(false);
  useScrollLock(mobileMenuOpen);
  const menuTriggerRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const mobileBackdropRef = useRef(null);
  const desktopAccountRef = useRef(null);
  const desktopAccountTriggerRef = useRef(null);
  const desktopAccountMenuRef = useRef(null);
  const mobileOpenFocusTargetRef = useRef("first");
  const desktopOpenFocusTargetRef = useRef("first");

  function getMenuItems(menuEl) {
    if (!menuEl) return [];
    return Array.from(
      menuEl.querySelectorAll(
        '[role="menuitem"]:not([disabled]), [role="menuitemradio"]:not([disabled])'
      )
    );
  }

  function focusMenuItem(menuEl, target = "first") {
    const items = getMenuItems(menuEl);
    if (items.length === 0) return;
    const index = target === "last" ? items.length - 1 : 0;
    items[index]?.focus();
  }

  function handleMenuKeyDown(e, menuEl, onCloseMenu, { trapTabsInMenu = false } = {}) {
    if (!menuEl) return;
    const items = getMenuItems(menuEl);

    if (e.key === "ArrowDown" && items.length > 0) {
      e.preventDefault();
      const currentIndex = items.indexOf(document.activeElement);
      const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % items.length : 0;
      items[nextIndex]?.focus();
    } else if (e.key === "ArrowUp" && items.length > 0) {
      e.preventDefault();
      const currentIndex = items.indexOf(document.activeElement);
      const prevIndex =
        currentIndex >= 0
          ? (currentIndex - 1 + items.length) % items.length
          : items.length - 1;
      items[prevIndex]?.focus();
    } else if (
      (e.key === "ArrowRight" || e.key === "ArrowLeft") &&
      document.activeElement?.getAttribute?.("role") === "menuitemradio"
    ) {
      const radios = Array.from(
        menuEl.querySelectorAll('[role="menuitemradio"]:not([disabled])')
      );
      const currentRadioIndex = radios.indexOf(document.activeElement);
      if (currentRadioIndex >= 0 && radios.length > 0) {
        e.preventDefault();
        const delta = e.key === "ArrowRight" ? 1 : -1;
        const nextRadioIndex =
          (currentRadioIndex + delta + radios.length) % radios.length;
        radios[nextRadioIndex]?.focus();
      }
    } else if (e.key === "Home" && items.length > 0) {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End" && items.length > 0) {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === "Tab") {
      if (trapTabsInMenu) {
        const focusables = Array.from(
          menuEl.querySelectorAll("button:not([disabled])")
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
        onCloseMenu();
      }
    }
  }

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const target = mobileOpenFocusTargetRef.current;
    mobileOpenFocusTargetRef.current = "first";
    focusMenuItem(mobileMenuRef.current, target);

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        setMobileMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    }
    function handlePointerDown(e) {
      if (
        typeof Node !== "undefined" &&
        e?.target instanceof Node &&
        (menuTriggerRef.current?.contains(e.target) ||
          mobileMenuRef.current?.contains(e.target) ||
          mobileBackdropRef.current?.contains(e.target))
      ) {
        return;
      }
      setMobileMenuOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!desktopAccountOpen) return undefined;
    const target = desktopOpenFocusTargetRef.current;
    desktopOpenFocusTargetRef.current = "first";
    focusMenuItem(desktopAccountMenuRef.current, target);

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        setDesktopAccountOpen(false);
        desktopAccountTriggerRef.current?.focus();
      }
    }
    function handlePointerDown(e) {
      if (
        typeof Node !== "undefined" &&
        e?.target instanceof Node &&
        desktopAccountRef.current?.contains(e.target)
      ) {
        return;
      }
      setDesktopAccountOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [desktopAccountOpen]);

  function runAndClose(action) {
    setMobileMenuOpen(false);
    setDesktopAccountOpen(false);
    action();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-2 px-3 py-1.5 sm:h-16 sm:gap-3 sm:px-6 sm:py-0">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs sm:h-9 sm:w-9 dark:bg-emerald-500/15 dark:ring-1 dark:ring-emerald-500/30">
            <Wallet
              className="h-4 w-4 text-emerald-400 sm:h-4.5 sm:w-4.5"
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <div className="flex min-w-0 flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:gap-2">
              <span className="max-w-full truncate text-sm font-bold leading-tight tracking-tight text-slate-900 sm:text-base dark:text-slate-100">
                {t("appName")}
              </span>
              {isDemoMode && (
                <span className="hidden shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 sm:inline-flex dark:bg-amber-950/70 dark:text-amber-300">
                  {t("demoBadge")}
                </span>
              )}
              {!isDemoMode && !isOnline && (
                <span
                  data-testid="offline-status-badge"
                  title={
                    pendingSyncCount > 0
                      ? `${t("offlineBadge")} · ${t("syncPendingBadge", { count: pendingSyncCount })}`
                      : t("offlineBadge")
                  }
                  className="inline-flex max-w-full shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                >
                  <WifiOff
                    className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3"
                    aria-hidden="true"
                  />
                  <span className="truncate">{t("offlineBadge")}</span>
                  {pendingSyncCount > 0 && (
                    <span className="shrink-0 rounded-full bg-amber-200/80 px-1.5 py-px text-[10px] leading-none tabular-nums dark:bg-amber-900">
                      {pendingSyncCount}
                    </span>
                  )}
                </span>
              )}
              {!isDemoMode && isOnline && pendingSyncCount > 0 && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isRefreshing}
                  data-testid="pending-sync-badge"
                  className="inline-flex max-w-full shrink-0 items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-sky-800 transition hover:bg-sky-200 disabled:opacity-60 dark:bg-sky-950/70 dark:text-sky-300 dark:hover:bg-sky-900/70"
                >
                  <RefreshCw
                    className={`h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3 ${isRefreshing ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {isRefreshing
                      ? t("syncingBadge")
                      : t("syncPendingBadge", { count: pendingSyncCount })}
                  </span>
                </button>
              )}
            </div>
            <p className="hidden max-w-[140px] truncate text-xs text-slate-500 xl:block 2xl:max-w-[180px] dark:text-slate-400">
              {userEmail}
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Desktop tool links (xl+ so tablet & laptop never crowd the brand) */}
          <nav
            aria-label={t("toolsSection")}
            className="hidden items-center gap-0.5 xl:flex"
          >
            <button
              type="button"
              onClick={onOpenCategories}
              aria-label={t("manageCategoriesLabel")}
              title={t("manageCategoriesLabel")}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 xl:text-sm dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <Tag
                className="h-4 w-4 text-slate-400 dark:text-slate-400"
                aria-hidden="true"
              />
              <span>{t("categoriesBtn")}</span>
            </button>

            <button
              type="button"
              onClick={onOpenCurrencySettings}
              aria-label={t("currencySettingsLabel")}
              title={t("currencySettingsLabel")}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 xl:text-sm dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <SlidersHorizontal
                className="h-4 w-4 text-slate-400 dark:text-slate-400"
                aria-hidden="true"
              />
              <span>{t("ratesBtn")}</span>
            </button>

            <button
              type="button"
              onClick={onOpenExport}
              aria-label={t("importExportLabel")}
              title={t("importExportLabel")}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 xl:text-sm dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <ArrowUpDown
                className="h-4 w-4 text-slate-400 dark:text-slate-400"
                aria-hidden="true"
              />
              <span>{t("importExportBtn")}</span>
            </button>
          </nav>

          <div
            className="hidden h-5 w-px bg-slate-200 xl:block dark:bg-slate-800"
            aria-hidden="true"
          />

          {/* Display Currency Select (always 1 tap on mobile, tablet & desktop) */}
          <label htmlFor="global-currency-select" className="sr-only">
            {t("displayCurrencyLabel")}
          </label>
          <CustomSelect
            id="global-currency-select"
            ariaLabel={t("displayCurrencyLabel")}
            value={displayCurrency}
            onChange={onChangeDisplayCurrency}
            disabled={currencyDisabled}
            icon={Globe}
            variant="soft"
            size="sm"
            align="right"
            minMenuWidth={196}
            textClassName="text-xs font-semibold sm:text-sm"
            options={CURRENCY_LIST.map((currency) => ({
              value: currency.code,
              triggerLabel: currency.code,
              label: currency.code,
              description: tCurrency(currency.code, currency.name),
            }))}
          />

          {/* Desktop Language Pill (hidden on < xl via wrapper so PillSelect's inline-flex doesn't override) */}
          <div className="hidden xl:flex">
            <LanguageSelect />
          </div>

          {/* Theme Toggle (always 1 tap) */}
          <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="ghost" />

          {/* Laptop & Desktop Sync */}
          {!isDemoMode && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              aria-label={t("syncExpensesLabel")}
              title={t("syncExpensesLabel")}
              className="hidden h-9 w-9 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 lg:inline-flex dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </button>
          )}

          {/* Primary CTA (tablet & desktop — mobile uses bottom FAB) */}
          <button
            type="button"
            onClick={onOpenAddExpense}
            className="hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 md:inline-flex dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t("addExpense")}</span>
          </button>

          {/* Desktop Account Menu (👤 ▾ : Account & Data + Sign Out) */}
          <div ref={desktopAccountRef} className="relative hidden xl:block">
            <button
              ref={desktopAccountTriggerRef}
              type="button"
              onClick={() => {
                desktopOpenFocusTargetRef.current = "first";
                setDesktopAccountOpen((prev) => !prev);
              }}
              onKeyDown={(e) => {
                if (!desktopAccountOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                  e.preventDefault();
                  desktopOpenFocusTargetRef.current =
                    e.key === "ArrowUp" ? "last" : "first";
                  setDesktopAccountOpen(true);
                }
              }}
              aria-label={t("accountMenuLabel")}
              title={t("accountMenuLabel")}
              aria-expanded={desktopAccountOpen}
              aria-haspopup="menu"
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-slate-100/90 px-2.5 text-slate-700 transition hover:bg-slate-200/80 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-emerald-400/60"
            >
              <UserCircle className="h-4.5 w-4.5" aria-hidden="true" />
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-500 transition-transform dark:text-slate-400 ${
                  desktopAccountOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {desktopAccountOpen && (
              <div
                ref={desktopAccountMenuRef}
                role="menu"
                aria-label={t("accountMenuLabel")}
                onKeyDown={(e) =>
                  handleMenuKeyDown(e, desktopAccountMenuRef.current, () =>
                    setDesktopAccountOpen(false)
                  )
                }
                className="absolute top-full right-0 z-40 mt-1.5 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="border-b border-slate-100 px-2.5 py-2 dark:border-slate-800">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {t("accountSignedInAs")}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-medium text-slate-700 dark:text-slate-200">
                    {userEmail}
                  </p>
                </div>

                <div className="mt-1.5 space-y-1">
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
                        <span>{t("accountDataBtn")}</span>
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
                    <span>{isDemoMode ? t("exitDemo") : t("signOutLabel")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Phone, Tablet & Laptop Menu Trigger */}
          <button
            ref={menuTriggerRef}
            type="button"
            onClick={() => {
              mobileOpenFocusTargetRef.current = "first";
              setMobileMenuOpen((prev) => !prev);
            }}
            onKeyDown={(e) => {
              if (!mobileMenuOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                e.preventDefault();
                mobileOpenFocusTargetRef.current =
                  e.key === "ArrowUp" ? "last" : "first";
                setMobileMenuOpen(true);
              }
            }}
            aria-label={
              mobileMenuOpen ? t("closeMenuLabel") : t("openMenuLabel")
            }
            aria-expanded={mobileMenuOpen}
            aria-haspopup="menu"
            className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-xl bg-slate-100/90 text-slate-700 transition hover:bg-slate-200/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 lg:w-auto lg:px-3 xl:hidden dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-emerald-400/60"
          >
            {mobileMenuOpen ? (
              <X className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            ) : (
              <Menu className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden text-xs font-semibold lg:inline">
              {t("toolsBtn")}
            </span>
          </button>
        </div>
      </div>

      {/* Phone & Tablet Dropdown Popover Menu */}
      {mobileMenuOpen && (
        <>
          {typeof document !== "undefined" &&
            createPortal(
              <div
                ref={mobileBackdropRef}
                data-testid="mobile-menu-backdrop"
                className="fixed inset-0 top-14 z-20 touch-none overscroll-none bg-slate-900/20 backdrop-blur-[1px] sm:top-16 xl:hidden dark:bg-slate-950/50"
                aria-hidden="true"
                onClick={() => setMobileMenuOpen(false)}
              />,
              document.body,
            )}
          <div
            ref={mobileMenuRef}
            role="menu"
            aria-label={t("toolsSection")}
            onKeyDown={(e) =>
              handleMenuKeyDown(
                e,
                mobileMenuRef.current,
                () => setMobileMenuOpen(false),
                { trapTabsInMenu: true }
              )
            }
            className="absolute top-full right-3 left-3 z-40 mt-1.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl sm:right-6 sm:left-auto sm:w-80 xl:hidden dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="border-b border-slate-100 px-2 pb-2.5 dark:border-slate-800">
              <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                {userEmail}
              </p>
            </div>

            {/* Segmented Language Selector */}
            <div className="py-2.5">
              <p
                id="mobile-menu-language-label"
                className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"
              >
                {t("languageLabel")}
              </p>
              <div
                role="group"
                aria-labelledby="mobile-menu-language-label"
                className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
              >
                {LANGUAGES.map((lang) => {
                  const active = language === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => setLanguage(lang.code)}
                      className={`h-8 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:focus-visible:ring-emerald-400/60 ${
                        active
                          ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                      }`}
                    >
                      {lang.nativeName}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenCategories)}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
              >
                <span className="flex items-center gap-2.5">
                  <Tag className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>{t("categoriesBtn")}</span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenCurrencySettings)}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
              >
                <span className="flex items-center gap-2.5">
                  <SlidersHorizontal
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{t("currencySettingsTitle")}</span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenImport || onOpenExport)}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
              >
                <span className="flex items-center gap-2.5">
                  <Download
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{t("importDataBtn")}</span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenExport)}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
              >
                <span className="flex items-center gap-2.5">
                  <Upload
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{t("exportBackupTitle")}</span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </button>

              {!isDemoMode && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={isRefreshing}
                  onClick={() => runAndClose(onRefresh)}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
                >
                  <span className="flex items-center gap-2.5">
                    <RefreshCw
                      className={`h-4 w-4 text-slate-400 ${
                        isRefreshing ? "animate-spin" : ""
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {pendingSyncCount > 0
                        ? `${t("retrySyncBtn")} (${pendingSyncCount})`
                        : t("syncExpensesLabel")}
                    </span>
                  </span>
                </button>
              )}
            </div>

            <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
              {onOpenAccount && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAndClose(onOpenAccount)}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldAlert
                      className="h-4 w-4 text-slate-400"
                      aria-hidden="true"
                    />
                    <span>{t("accountDataBtn")}</span>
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
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 dark:text-rose-400 dark:hover:bg-rose-950/50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{isDemoMode ? t("exitDemo") : t("signOutLabel")}</span>
              </button>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
