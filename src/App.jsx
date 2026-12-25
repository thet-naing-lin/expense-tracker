import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AlertTriangle,
  Loader2,
  RefreshCw,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { AppModals } from './components/AppModals.jsx';
import { AuthView } from './components/AuthView.jsx';
import { BudgetBreakdownSection } from './components/BudgetBreakdownSection.jsx';
import { CategoryChart } from './components/CategoryChart.jsx';
import { DailyExpensesSection } from './components/DailyExpensesSection.jsx';
import {
  DesktopSidebar,
  getInitialSidebarCollapsed,
  persistSidebarCollapsed,
} from './components/DesktopSidebar.jsx';
import { ExpenseList } from './components/ExpenseList.jsx';
import { FilterBar } from './components/FilterBar.jsx';
import { GoldVaultSection } from './components/GoldVaultSection.jsx';
import { Header } from './components/Header.jsx';
import { IncomeSection } from './components/IncomeSection.jsx';
import {
  MobileBottomBar,
  TabletViewTabs,
} from './components/NavigationTabs.jsx';
import { PwaUpdateBanner } from './components/PwaUpdateBanner.jsx';
import { SavingsSection } from './components/SavingsSection.jsx';
import { StatusBanner } from './components/StatusBanner.jsx';
import { SummaryCards } from './components/SummaryCards.jsx';
import { ToastProvider, useToast } from './components/Toast.jsx';
import { UserGuideTour } from './components/UserGuideTour.jsx';
import { useAccountAndImportMutations } from './hooks/useAccountAndImportMutations.js';
import { useAuthAndSync } from './hooks/useAuthAndSync.js';
import { useExpenseAndGoalMutations } from './hooks/useExpenseAndGoalMutations.js';
import { useGoldMutations } from './hooks/useGoldMutations.js';
import { useIncomeMutations } from './hooks/useIncomeMutations.js';
import { useModalRegistry } from './hooks/useModalRegistry.js';
import { useSettingsAndBudgetMutations } from './hooks/useSettingsAndBudgetMutations.js';
import { useTabSwipe } from './hooks/useTabSwipe.js';
import { useUiPreferences } from './hooks/useUiPreferences.js';
import { useWorkspaceDerivedData } from './hooks/useWorkspaceDerivedData.js';
import { useWorkspaceFilters } from './hooks/useWorkspaceFilters.js';
import {
  getCurrentYearMonth,
  getTodayLocalDate,
} from './lib/expenses.js';
import { I18nProvider, useI18n } from './lib/I18nContext.jsx';
import { isSupabaseConfigured } from './lib/supabaseClient.js';
import { applyTheme, getInitialTheme } from './lib/theme.js';
import { getModuleRecordCounts } from './lib/uiPreferences.js';
import { trackEvent, trackPageview } from './lib/usageTracker.js';
import { checkIsAnalyticsAdmin } from './lib/usageStats.js';
import {
  markUserGuideSeen,
  persistUserGuideSeenToServer,
} from './lib/userGuide.js';

function useAnalyticsViewportMatch() {
  const getFlags = () => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return { isMd: true, isLg: true };
    }
    return {
      isMd: window.matchMedia('(min-width: 768px)').matches,
      isLg: window.matchMedia('(min-width: 1024px)').matches,
    };
  };

  const [flags, setFlags] = useState(getFlags);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return undefined;
    }
    const mdQuery = window.matchMedia('(min-width: 768px)');
    const lgQuery = window.matchMedia('(min-width: 1024px)');
    const update = () =>
      setFlags({ isMd: mdQuery.matches, isLg: lgQuery.matches });
    update();
    mdQuery.addEventListener?.('change', update);
    lgQuery.addEventListener?.('change', update);
    return () => {
      mdQuery.removeEventListener?.('change', update);
      lgQuery.removeEventListener?.('change', update);
    };
  }, []);

  return flags;
}

function AppContent() {
  const { t, locale } = useI18n();
  const showToast = useToast();
  const { isMd: isMdViewport, isLg: isLgViewport } =
    useAnalyticsViewportMatch();
  const [theme, setTheme] = useState(getInitialTheme);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    getInitialSidebarCollapsed
  );
  const [userGuideOpen, setUserGuideOpen] = useState(false);
  const [isAnalyticsAdmin, setIsAnalyticsAdmin] = useState(false);

  const handleToggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      persistSidebarCollapsed(next);
      return next;
    });
  }, []);
  const filters = useWorkspaceFilters();
  const {
    selectedMonth,
    setSelectedMonth,
    selectedDate,
    setSelectedDate,
    setDailyMonth,
    selectedCategory,
    setSelectedCategory,
    selectedSavingsSource,
    setSelectedSavingsSource,
    searchQuery,
    setSearchQuery,
    showBudgetInList,
    setShowBudgetInList,
    activeTab,
    expenseSectionRef,
    availableMonthsRef,
    effectiveDailyMonth,
    effectiveSavingsSource,
    includeBudgetItems,
    hasActiveFilters,
    resetFilters,
    handleClearFilters,
    handleEnterDemoReset,
    handleSelectTab,
    handleNavigateToExpenseDay,
  } = filters;

  const showConflictToast = useCallback(
    (conflicts) => {
      if (!Array.isArray(conflicts) || conflicts.length === 0) return;
      if (conflicts.length === 1) {
        const res = conflicts[0]?.resolution;
        if (res === 'remote_wins' || res === 'merged_remote_wins') {
          showToast(t('toastSyncConflictRemoteWon'));
          return;
        }
        if (res === 'local_wins' || res === 'merged_local_wins') {
          showToast(t('toastSyncConflictLocalWon'));
          return;
        }
      }
      showToast(t('toastSyncConflictsResolved', { count: conflicts.length }));
    },
    [showToast, t]
  );

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      trackEvent(`theme/${next}`, `Theme: ${next}`);
      return next;
    });
  }, []);

  const workspace = useAuthAndSync({
    t,
    showToast,
    showConflictToast,
    onEnterDemoReset: handleEnterDemoReset,
    onSignOutReset: resetFilters,
  });

  const {
    authLoading,
    session,
    isOnline,
    pendingSyncCount,
    syncReauthRequired,
    isDemoMode,
    passwordRecoveryMode,
    setPasswordRecoveryMode,
    dataLoading,
    isRefreshing,
    accountDataReadyUserId,
    activeUserId,
    activeUserEmail,
    expenses,
    incomes,
    savingsGoals,
    goldTransactions,
    customCategories,
    goldSettings,
    displayCurrency,
    exchangeRates,
    monthlySavingsGoal,
    monthlySavingsGoalCurrency,
    monthlySpendingBudget,
    monthlySpendingBudgetCurrency,
    spendingBudgetConfig,
    spendingBudgetEntries,
    schemaNeedsUpdate,
    missingClientTimestamp,
    loadAccountData,
    handleEnterDemo,
    handleSignOut,
    handleReauthenticate,
  } = workspace;

  const currentMonth = getCurrentYearMonth();
  const todayDate = getTodayLocalDate();

  const derived = useWorkspaceDerivedData({
    workspace,
    filters,
    locale,
    currentMonth,
    todayDate,
  });
  const {
    reconciledIncomes,
    reconciledBudgetEntries,
    availableMonths,
    incomeStats,
    dailySummary,
    filteredExpenses,
    budgetListItems,
    expenseListItems,
    stats,
    knownCategories,
    monthlyComparison,
    goalsSummary,
    goldPortfolio,
    budgetBreakdown,
    budgetCycleHistory,
  } = derived;
  availableMonthsRef.current = availableMonths;

  const modals = useModalRegistry({ reconciledIncomes });
  const {
    setCategoriesModalOpen,
    setCategoriesOpenedFromExpense,
    setGoalModalOpen,
    setEditingGoal,
    setMonthlyGoalModalOpen,
    setMonthlyBudgetModalOpen,
    setEndCycleModalOpen,
    setMonthlyBudgetPresetDate,
    setMonthlyBudgetWeekRange,
    setMonthlyBudgetInitialEntryId,
    setCurrencyModalOpen,
    setExportModalOpen,
    setExportModalTab,
    setAccountModalOpen,
    setPreferencesModalOpen,
    setAnalyticsModalOpen,
    setIncomeModalOpen,
    setEditingIncome,
    setGoldTxModalOpen,
    setEditingGoldTx,
    setGoldSettingsModalOpen,
    handleOpenBuyGold,
    handleOpenSellGold,
    handleEditGoldTx,
    handleOpenGoldSettings,
    handleOpenBudgetModal,
    handleEditBudgetEntryFromList,
    handleOpenAddModal,
    handleOpenEditModal,
    handleOpenIncomeModal,
  } = modals;

  const shouldMountCharts =
    activeTab === 'analytics' ||
    (activeTab === 'all' && isMdViewport);

  const settingsMutations = useSettingsAndBudgetMutations({
    workspace,
    t,
    showToast,
    showConflictToast,
    todayDate,
    budgetBreakdown,
    selectedCategory,
    setSelectedCategory,
    setCurrencyModalOpen,
    setMonthlyGoalModalOpen,
    setMonthlyBudgetModalOpen,
    setMonthlyBudgetPresetDate,
    setMonthlyBudgetWeekRange,
    setMonthlyBudgetInitialEntryId,
    setEndCycleModalOpen,
  });

  const expenseMutations = useExpenseAndGoalMutations({
    workspace,
    t,
    showToast,
    showConflictToast,
    todayDate,
    editingGoal: modals.editingGoal,
    setGoalModalOpen,
    setEditingGoal,
    editingExpense: modals.editingExpense,
    setExpenseModalOpen: modals.setExpenseModalOpen,
    setEditingExpense: modals.setEditingExpense,
    setPresetExpenseDraft: modals.setPresetExpenseDraft,
  });

  const incomeMutations = useIncomeMutations({
    workspace,
    t,
    showToast,
    showConflictToast,
    todayDate,
    editingIncome: modals.editingIncome,
    setIncomeModalOpen,
    setEditingIncome,
  });

  const goldMutations = useGoldMutations({
    workspace,
    t,
    showToast,
    showConflictToast,
    editingGoldTx: modals.editingGoldTx,
    setGoldTxModalOpen,
    setEditingGoldTx,
    setGoldSettingsModalOpen,
  });

  const accountMutations = useAccountAndImportMutations({
    workspace,
    t,
    showToast,
    todayDate,
    setExportModalOpen,
    setAccountModalOpen,
    onResetFilters: resetFilters,
  });

  const workspaceActivity = useMemo(
    () => ({
      expenses,
      incomes,
      savingsGoals,
      goldTransactions,
      customCategories,
      spendingBudgetEntries,
      monthlySavingsGoal,
      monthlySavingsGoalCurrency,
      monthlySpendingBudget,
      monthlySpendingBudgetCurrency,
      spendingBudgetConfig,
      goldSettings,
      displayCurrency,
      exchangeRates,
    }),
    [
      expenses,
      incomes,
      savingsGoals,
      goldTransactions,
      customCategories,
      spendingBudgetEntries,
      monthlySavingsGoal,
      monthlySavingsGoalCurrency,
      monthlySpendingBudget,
      monthlySpendingBudgetCurrency,
      spendingBudgetConfig,
      goldSettings,
      displayCurrency,
      exchangeRates,
    ]
  );

  const {
    uiPreferences,
    workspaceMode,
    modules,
    preferencesReady,
    setModePreset,
    toggleModule,
  } = useUiPreferences({
    activeUserId,
    isDemoMode,
    authLoading,
    dataLoading,
    accountDataReadyUserId,
    user: session?.user,
    workspaceActivity,
  });

  const moduleRecordCounts = useMemo(
    () => getModuleRecordCounts(workspaceActivity),
    [workspaceActivity]
  );

  // Gracefully redirect if the user disables a module whose tab is currently open.
  useEffect(() => {
    if (!preferencesReady) return;
    if (activeTab === 'income' && !modules.income) {
      handleSelectTab('budget', { skipScrollRestore: true });
    } else if (activeTab === 'gold' && !modules.gold) {
      handleSelectTab('savings', { skipScrollRestore: true });
    }
  }, [preferencesReady, activeTab, modules.income, modules.gold, handleSelectTab]);

  // Close the manual User Guide if signed out.
  useEffect(() => {
    if (!activeUserId && !isDemoMode) {
      setUserGuideOpen(false);
    }
  }, [activeUserId, isDemoMode]);

  const handleOpenUserGuide = useCallback(() => {
    trackEvent('user-guide-opened', 'User Guide Opened');
    setUserGuideOpen(true);
  }, []);

  const handleCloseUserGuide = useCallback(() => {
    if (activeUserId) {
      markUserGuideSeen(activeUserId);
      persistUserGuideSeenToServer(session?.user);
    }
    setUserGuideOpen(false);
  }, [activeUserId, session]);

  const handleGuideSelectTab = useCallback(
    (nextTab) => handleSelectTab(nextTab, { skipScrollRestore: true }),
    [handleSelectTab]
  );

  const {
    rootRef: swipeRootRef,
    panelRef: swipePanelRef,
    slideClassName: tabSlideClassName,
    swipeHandlers: tabSwipeHandlers,
  } = useTabSwipe({
    activeTab,
    isTablet: isMdViewport,
    enabled: !isLgViewport,
    swipeEnabled: !isLgViewport && !userGuideOpen,
    onSelectTab: handleSelectTab,
  });

  // Ask Supabase whether the signed-in account is the analytics admin.
  useEffect(() => {
    if (!activeUserId || isDemoMode || !isOnline) {
      setIsAnalyticsAdmin(false);
      setAnalyticsModalOpen(false);
      return undefined;
    }

    let cancelled = false;
    checkIsAnalyticsAdmin().then((allowed) => {
      if (!cancelled) {
        setIsAnalyticsAdmin(allowed);
        if (!allowed) setAnalyticsModalOpen(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeUserId, isDemoMode, isOnline, setAnalyticsModalOpen]);

  // Track SPA virtual pageviews (auth screen and active workspace tab).
  useEffect(() => {
    if (authLoading) return;
    if ((!activeUserId && !isDemoMode) || passwordRecoveryMode) {
      trackPageview(
        passwordRecoveryMode ? '/auth/recovery' : '/auth',
        passwordRecoveryMode ? 'Password Recovery' : 'Sign In'
      );
      return;
    }
    if (dataLoading) return;
    const prefix = isDemoMode ? '/demo' : '';
    trackPageview(
      `${prefix}/tab/${activeTab}`,
      `${isDemoMode ? 'Demo - ' : ''}Tab: ${activeTab}`
    );
  }, [authLoading, activeUserId, isDemoMode, passwordRecoveryMode, dataLoading, activeTab]);

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-2.5 text-center text-sm font-medium text-slate-600 sm:flex-row sm:text-left dark:text-slate-300">
          <Loader2
            className="h-5 w-5 shrink-0 animate-spin text-slate-900 dark:text-emerald-400"
            aria-hidden="true"
          />
          <span className="max-w-xs sm:max-w-none">{t('loadingWorkspace')}</span>
        </div>
      </div>
    );
  }

  if ((!activeUserId && !isDemoMode) || passwordRecoveryMode) {
    return (
      <>
        <AuthView
          theme={theme}
          recoveryMode={passwordRecoveryMode}
          onPasswordRecovered={() => {
            setPasswordRecoveryMode(false);
            showToast(t('toastPasswordUpdated'));
          }}
          onToggleTheme={handleToggleTheme}
          onEnterDemo={!isSupabaseConfigured ? handleEnterDemo : undefined}
        />
        <PwaUpdateBanner offsetForBottomBar={false} />
      </>
    );
  }

  const userEmail = activeUserEmail;

  return (
    <div
      ref={swipeRootRef}
      className="min-h-dvh overflow-x-clip bg-slate-50 lg:flex dark:bg-slate-950"
    >
      <DesktopSidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        expenseCount={filteredExpenses.length}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={handleToggleSidebarCollapsed}
        modules={modules}
        workspaceMode={workspaceMode}
        userEmail={userEmail}
        isDemoMode={isDemoMode}
        onOpenCategories={() => {
          setCategoriesOpenedFromExpense(false);
          setCategoriesModalOpen(true);
        }}
        onOpenCurrencySettings={() => setCurrencyModalOpen(true)}
        onOpenExport={() => {
          setExportModalTab('export');
          setExportModalOpen(true);
        }}
        onOpenPreferences={() => setPreferencesModalOpen(true)}
        onOpenUserGuide={handleOpenUserGuide}
        onOpenAccount={() => setAccountModalOpen(true)}
        onOpenAnalytics={
          isAnalyticsAdmin ? () => setAnalyticsModalOpen(true) : undefined
        }
        onSignOut={handleSignOut}
      />

      <div className="flex min-w-0 flex-1 flex-col pb-28 md:pb-12">
        <Header
          activeTab={activeTab}
          userEmail={userEmail}
          theme={theme}
          isDemoMode={isDemoMode}
          isOnline={isOnline}
          pendingSyncCount={pendingSyncCount}
          onToggleTheme={handleToggleTheme}
          displayCurrency={displayCurrency}
          currencyDisabled={dataLoading}
          onChangeDisplayCurrency={settingsMutations.handleChangeDisplayCurrency}
          onOpenCategories={() => {
            setCategoriesOpenedFromExpense(false);
            setCategoriesModalOpen(true);
          }}
          onOpenCurrencySettings={() => setCurrencyModalOpen(true)}
          onOpenExport={() => {
            setExportModalTab('export');
            setExportModalOpen(true);
          }}
          onOpenImport={() => {
            setExportModalTab('import');
            setExportModalOpen(true);
          }}
          workspaceMode={workspaceMode}
          onOpenPreferences={() => setPreferencesModalOpen(true)}
          onOpenUserGuide={handleOpenUserGuide}
          onOpenAccount={() => setAccountModalOpen(true)}
          onOpenAnalytics={
            isAnalyticsAdmin ? () => setAnalyticsModalOpen(true) : undefined
          }
          onOpenAddExpense={() => handleOpenAddModal()}
          onRefresh={() => loadAccountData(activeUserId, { silent: false })}
          isRefreshing={isRefreshing}
          onSignOut={handleSignOut}
        />

        <main className="mx-auto w-full max-w-6xl space-y-5 px-4 pt-5 sm:px-6 sm:pt-6 lg:max-w-7xl lg:px-8">
        {!isDemoMode && !isOnline && (
          <StatusBanner
            tone="amber"
            icon={WifiOff}
            action={
              pendingSyncCount > 0 && (
                <span className="inline-flex w-fit shrink-0 items-center self-start rounded-[4px] border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums sm:self-center dark:border-slate-700 dark:bg-slate-800">
                  {t('syncPendingBadge', { count: pendingSyncCount })}
                </span>
              )
            }
          >
            {t('offlineBanner')}
          </StatusBanner>
        )}

        {!isDemoMode && isOnline && syncReauthRequired && (
          <StatusBanner
            tone="rose"
            icon={RefreshCw}
            action={
              <button
                type="button"
                onClick={handleReauthenticate}
                className="inline-flex min-h-[36px] w-full shrink-0 items-center justify-center rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 sm:min-h-0 sm:w-auto sm:rounded-lg sm:px-3 dark:bg-rose-500 dark:text-slate-950 dark:hover:bg-rose-400"
              >
                {t('reauthSignInBtn')}
              </button>
            }
          >
            {t('reauthBanner')}
          </StatusBanner>
        )}

        {isDemoMode && (
          <StatusBanner
            tone="amber"
            icon={Sparkles}
            action={
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex w-fit shrink-0 items-center self-start rounded-lg bg-amber-200/70 px-2.5 py-1 font-semibold text-amber-950 transition hover:bg-amber-200 sm:self-center sm:bg-transparent sm:p-0 sm:underline sm:underline-offset-2 sm:hover:bg-transparent sm:hover:text-amber-700 dark:bg-amber-900/60 dark:text-amber-100 dark:hover:bg-amber-900 sm:dark:bg-transparent sm:dark:hover:text-amber-300"
              >
                {t('exitDemo')}
              </button>
            }
          >
            {t('demoBanner')}
          </StatusBanner>
        )}

        {schemaNeedsUpdate && (
          <StatusBanner tone="amber" icon={AlertTriangle} boldMessage={false}>
            <strong>{t('schemaBannerPrefix')}</strong>{' '}
            {missingClientTimestamp
              ? t('schemaClientTimestampBanner')
              : t('schemaBannerBody')}
          </StatusBanner>
        )}

        {dataLoading ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/90 bg-white px-5 py-8 text-center shadow-xs sm:flex-row sm:px-6 sm:py-12 sm:text-left md:py-14 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                <Loader2
                  className="h-5 w-5 animate-spin text-slate-900 dark:text-emerald-400"
                  aria-hidden="true"
                />
              </div>
              <span className="max-w-xs text-sm font-medium leading-relaxed text-slate-600 sm:max-w-md md:max-w-none dark:text-slate-300">
                {t('syncingWorkspace')}
              </span>
            </div>

            <div
              aria-hidden="true"
              className="-mx-4 flex gap-2.5 overflow-hidden px-4 sm:mx-0 sm:gap-3 sm:px-0 lg:grid lg:grid-cols-4 lg:gap-4"
            >
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="w-[72%] min-w-[210px] max-w-[260px] shrink-0 rounded-2xl border border-slate-200/70 bg-white p-3 sm:w-[240px] sm:p-3.5 lg:w-auto lg:min-w-0 lg:max-w-none lg:shrink lg:p-5 dark:border-slate-800/80 dark:bg-slate-900/70"
                >
                  <div className="h-3 w-20 animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-800" />
                  <div className="mt-2 h-6 w-24 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <TabletViewTabs
              activeTab={activeTab}
              onSelectTab={handleSelectTab}
              expenseCount={filteredExpenses.length}
            />

            <div
              ref={swipePanelRef}
              {...tabSwipeHandlers}
              data-testid="tab-swipe-panel"
              className={`space-y-5 ${!isLgViewport ? 'touch-pan-y' : ''} ${tabSlideClassName}`}
            >
            <div
              data-tour="summary-cards"
              className={
                activeTab === 'expenses' ||
                activeTab === 'analytics' ||
                activeTab === 'all'
                  ? 'block'
                  : 'hidden'
              }
            >
              <SummaryCards
                stats={stats}
                displayCurrency={displayCurrency}
                budgetBreakdown={budgetBreakdown}
                onEditMonthlyBudget={() => handleOpenBudgetModal('set')}
                currentMonth={currentMonth}
                hasActiveFilters={hasActiveFilters}
                horizontalMobile={activeTab !== 'analytics'}
              />
            </div>

            <div
              data-tour="income-section"
              className={
                !modules.income
                  ? 'hidden'
                  : activeTab === 'income'
                    ? 'block'
                    : activeTab === 'budget'
                      ? 'block lg:hidden'
                      : activeTab === 'all'
                        ? 'hidden md:block'
                        : 'hidden'
              }
            >
              <IncomeSection
                incomes={reconciledIncomes}
                incomeStats={incomeStats}
                savingsGoals={savingsGoals}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                onOpenRecordIncome={() => handleOpenIncomeModal()}
                onEditIncome={handleOpenIncomeModal}
                onDeleteIncome={incomeMutations.handleDeleteIncome}
                deletingIncomeId={incomeMutations.deletingIncomeId}
              />
            </div>

            <div
              data-tour="budget-section"
              className={
                activeTab === 'budget'
                  ? 'block'
                  : activeTab === 'all'
                    ? 'hidden md:block'
                    : 'hidden'
              }
            >
              <BudgetBreakdownSection
                budgetBreakdown={budgetBreakdown}
                budgetConfig={spendingBudgetConfig}
                budgetEntries={reconciledBudgetEntries}
                cycleHistory={budgetCycleHistory}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                savingBudget={settingsMutations.savingMonthlyBudget}
                onOpenBudgetModal={handleOpenBudgetModal}
                onOpenEndCycle={() => setEndCycleModalOpen(true)}
                onDeleteHistoryCycle={settingsMutations.handleDeleteHistoryCycle}
                onSaveBudgetChange={settingsMutations.handleSaveMonthlyBudget}
                onSelectDay={handleNavigateToExpenseDay}
                advancedBudgetEnabled={modules.advancedBudget}
              />
            </div>

            <div
              data-tour="savings-section"
              className={
                activeTab === 'savings'
                  ? 'block'
                  : activeTab === 'all'
                    ? 'hidden md:block'
                    : 'hidden'
              }
            >
              <SavingsSection
                stats={stats}
                goalsSummary={goalsSummary}
                monthlyComparison={monthlyComparison}
                monthlyGoal={monthlySavingsGoal}
                monthlyGoalCurrency={monthlySavingsGoalCurrency}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                currentMonth={currentMonth}
                onEditMonthlyGoal={() => setMonthlyGoalModalOpen(true)}
                onOpenNewGoal={() => {
                  setEditingGoal(null);
                  setGoalModalOpen(true);
                }}
                onEditGoal={(goal) => {
                  setEditingGoal(goal);
                  setGoalModalOpen(true);
                }}
                onDeleteGoal={expenseMutations.handleDeleteGoal}
                onDepositToGoal={(goal) =>
                  handleOpenAddModal({
                    category: 'Savings',
                    savings_type: 'deposit',
                    savings_goal_id: goal.id,
                    currency: goal.currency,
                  })
                }
                onWithdrawFromGoal={(goal) =>
                  handleOpenAddModal({
                    category: 'Savings',
                    savings_type: 'withdrawal',
                    savings_goal_id: goal.id,
                    currency: goal.currency,
                  })
                }
                deletingGoalId={expenseMutations.deletingGoalId}
                savingsPotsEnabled={modules.savingsPots}
                onOpenPreferences={() => setPreferencesModalOpen(true)}
              />
            </div>

            <div
              data-tour="gold-section"
              className={
                !modules.gold
                  ? 'hidden'
                  : activeTab === 'gold'
                    ? 'block'
                    : activeTab === 'savings'
                      ? 'block lg:hidden'
                      : activeTab === 'all'
                        ? 'hidden md:block'
                        : 'hidden'
              }
            >
              <GoldVaultSection
                goldTransactions={goldTransactions}
                portfolio={goldPortfolio}
                savingsGoals={savingsGoals}
                displayCurrency={displayCurrency}
                onOpenBuyGold={handleOpenBuyGold}
                onOpenSellGold={handleOpenSellGold}
                onEditGoldTx={handleEditGoldTx}
                onDeleteGoldTx={goldMutations.handleDeleteGoldTx}
                onOpenGoldSettings={handleOpenGoldSettings}
                deletingGoldId={goldMutations.deletingGoldId}
              />
            </div>

            <div
              data-tour="analytics-section"
              className={
                activeTab === 'analytics'
                  ? 'space-y-5'
                  : activeTab === 'all'
                    ? 'hidden space-y-5 md:block'
                    : 'hidden space-y-5'
              }
            >
              {shouldMountCharts && (
                <>
                  <CategoryChart
                    breakdown={stats.categoryBreakdown}
                    total={stats.filteredSpentTotal}
                    monthlyComparison={monthlyComparison}
                    customCategories={customCategories}
                    displayCurrency={displayCurrency}
                    isDark={theme === 'dark'}
                  />

                  <DailyExpensesSection
                    dailySummary={dailySummary}
                    availableMonths={availableMonths}
                    selectedDailyMonth={effectiveDailyMonth}
                    onChangeDailyMonth={(nextMonth) => {
                      setDailyMonth(nextMonth);
                      if (
                        selectedDate !== 'ALL' &&
                        !selectedDate.startsWith(nextMonth)
                      ) {
                        setSelectedDate('ALL');
                      }
                    }}
                    monthLockedByFilter={selectedMonth !== 'ALL'}
                    selectedDate={selectedDate}
                    onSelectDate={setSelectedDate}
                    displayCurrency={displayCurrency}
                    isDark={theme === 'dark'}
                  />
                </>
              )}
            </div>

            <div
              ref={expenseSectionRef}
              className={
                activeTab === 'expenses' || activeTab === 'all'
                  ? 'scroll-mt-20 space-y-5'
                  : 'hidden scroll-mt-20 space-y-5'
              }
            >
              <div data-tour="filter-bar">
                <FilterBar
                  availableMonths={availableMonths}
                  categories={knownCategories}
                  includeBudgetOption={budgetListItems.length > 0}
                  currentMonth={currentMonth}
                  selectedMonth={selectedMonth}
                  onSelectMonth={(nextMonth) => {
                    setSelectedMonth(nextMonth);
                    if (nextMonth !== 'ALL') {
                      setDailyMonth(nextMonth);
                      if (
                        selectedDate !== 'ALL' &&
                        !selectedDate.startsWith(nextMonth)
                      ) {
                        setSelectedDate('ALL');
                      }
                    }
                  }}
                  selectedDate={selectedDate}
                  onSelectDate={(nextDate) => {
                    if (!nextDate || nextDate === 'ALL') {
                      setSelectedDate('ALL');
                      return;
                    }
                    const targetMonth = nextDate.slice(0, 7);
                    if (selectedMonth !== 'ALL' && selectedMonth !== targetMonth) {
                      setSelectedMonth(
                        availableMonths.includes(targetMonth) ? targetMonth : 'ALL'
                      );
                    }
                    if (availableMonths.includes(targetMonth)) {
                      setDailyMonth(targetMonth);
                    }
                    setSelectedDate(nextDate);
                  }}
                  onClearDate={() => setSelectedDate('ALL')}
                  selectedCategory={selectedCategory}
                  onSelectCategory={(nextCategory) => {
                    setSelectedCategory(nextCategory);
                    if (nextCategory !== 'Savings') {
                      setSelectedSavingsSource('ALL');
                    }
                  }}
                  selectedSavingsSource={selectedSavingsSource}
                  onSelectSavingsSource={setSelectedSavingsSource}
                  searchQuery={searchQuery}
                  onChangeSearch={setSearchQuery}
                  hasActiveFilters={hasActiveFilters}
                  onClearFilters={handleClearFilters}
                  resultCount={expenseListItems.length}
                />
              </div>

              <ExpenseList
                expenses={expenseListItems}
                allExpensesCount={
                  expenses.length +
                  (includeBudgetItems ? budgetListItems.length : 0)
                }
                filterResetKey={`${selectedMonth}|${selectedDate}|${selectedCategory}|${effectiveSavingsSource}|${searchQuery}|${showBudgetInList}`}
                savingsGoals={savingsGoals}
                incomes={reconciledIncomes}
                customCategories={customCategories}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                hasBudgetEntries={budgetListItems.length > 0}
                showBudgetEntries={showBudgetInList}
                selectedCategory={selectedCategory}
                onToggleBudgetEntries={() =>
                  setShowBudgetInList((prev) => !prev)
                }
                onEdit={handleOpenEditModal}
                onDelete={expenseMutations.handleDeleteExpense}
                onEditBudgetEntry={handleEditBudgetEntryFromList}
                onDeleteBudgetEntry={
                  settingsMutations.handleDeleteBudgetEntryFromList
                }
                onEditIncome={handleOpenIncomeModal}
                onDeleteIncome={incomeMutations.handleDeleteIncome}
                onOpenAdd={() => handleOpenAddModal()}
                onOpenImport={() => {
                  setExportModalTab('import');
                  setExportModalOpen(true);
                }}
                onClearFilters={handleClearFilters}
                deletingId={expenseMutations.deletingId}
                deletingBudgetId={settingsMutations.deletingBudgetId}
                deletingIncomeId={incomeMutations.deletingIncomeId}
                hasBudget={Boolean(budgetBreakdown?.hasBudget)}
                workspaceMode={workspaceMode}
                onOpenCurrencySettings={() => setCurrencyModalOpen(true)}
                onOpenMonthlyBudget={() => handleOpenBudgetModal('set')}
                onOpenPreferences={() => setPreferencesModalOpen(true)}
              />
            </div>
            </div>
          </>
        )}
      </main>
      </div>

      <MobileBottomBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenAdd={() => handleOpenAddModal()}
      />

      <AppModals
        modals={modals}
        workspace={workspace}
        derived={derived}
        mutations={{
          ...settingsMutations,
          ...expenseMutations,
          ...incomeMutations,
          ...goldMutations,
          ...accountMutations,
        }}
        userEmail={userEmail}
        theme={theme}
        isAnalyticsAdmin={isAnalyticsAdmin}
        uiPreferences={uiPreferences}
        moduleRecordCounts={moduleRecordCounts}
        onSetModePreset={setModePreset}
        onToggleModule={toggleModule}
        showToast={showToast}
      />

      <UserGuideTour
        isOpen={userGuideOpen}
        activeTab={activeTab}
        modules={modules}
        onSelectTab={handleGuideSelectTab}
        onClose={handleCloseUserGuide}
      />

      <PwaUpdateBanner offsetForBottomBar />
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </I18nProvider>
  );
}

export default App;
