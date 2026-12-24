import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getCurrentYearMonth } from '../lib/expenses.js';

export const VALID_WORKSPACE_TABS = [
  'expenses',
  'income',
  'budget',
  'analytics',
  'savings',
  'gold',
  'all',
];

const TAB_HASH_PATTERN =
  /^#\/(expenses|income|budget|analytics|savings|gold|all)\/?$/i;

/**
 * Parses a workspace tab name strictly from a `#/<tab>` hash. Returns `null`
 * for empty, unknown, or OAuth/recovery hashes so Supabase tokens are ignored.
 */
export function parseTabFromHash(hash) {
  if (typeof hash !== 'string') return null;
  const match = hash.match(TAB_HASH_PATTERN);
  return match ? match[1].toLowerCase() : null;
}

export function buildTabHash(tab) {
  const safeTab = VALID_WORKSPACE_TABS.includes(tab) ? tab : 'expenses';
  return `#/${safeTab}`;
}

function getInitialTab() {
  if (typeof window === 'undefined') return 'expenses';
  return parseTabFromHash(window.location.hash) || 'expenses';
}

function pushTabHash(tab) {
  if (typeof window === 'undefined' || !window.history?.pushState) return;
  const nextHash = buildTabHash(tab);
  if (window.location.hash === nextHash) return;
  // Never clobber an active Supabase OAuth or recovery token fragment.
  const currentHash = window.location.hash;
  if (currentHash && currentHash !== '#' && !parseTabFromHash(currentHash)) {
    return;
  }
  window.history.pushState(null, '', nextHash);
}

/**
 * Manages workspace filter state, active tab state synced to `#/<tab>` URL
 * hashes, and scroll restoration across tabs and budget-day navigation.
 */
export function useWorkspaceFilters() {
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('ALL');
  const [dailyMonth, setDailyMonth] = useState(() => getCurrentYearMonth());
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedSavingsSource, setSelectedSavingsSource] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showBudgetInList, setShowBudgetInList] = useState(true);
  const [activeTab, setActiveTab] = useState(getInitialTab);
  const [expenseScrollRequest, setExpenseScrollRequest] = useState(0);

  const tabScrollPositionsRef = useRef({});
  const pendingTabScrollRef = useRef(null);
  const expenseSectionRef = useRef(null);
  const availableMonthsRef = useRef([]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleHashChange = () => {
      const nextTab = parseTabFromHash(window.location.hash);
      if (!nextTab) return;
      setActiveTab((prev) => {
        if (prev === nextTab) return prev;
        tabScrollPositionsRef.current[prev] = window.scrollY;
        pendingTabScrollRef.current =
          tabScrollPositionsRef.current[nextTab] ?? 0;
        return nextTab;
      });
    };
    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('popstate', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('popstate', handleHashChange);
    };
  }, []);

  const resetFilters = useCallback((nextDailyMonth = null) => {
    setSelectedMonth('ALL');
    setSelectedDate('ALL');
    if (nextDailyMonth) {
      setDailyMonth(nextDailyMonth);
    }
    setSelectedCategory('ALL');
    setSelectedSavingsSource('ALL');
    setSearchQuery('');
  }, []);

  const handleEnterDemoReset = useCallback((month) => {
    setSelectedDate('ALL');
    setDailyMonth(month);
  }, []);

  const handleClearFilters = useCallback(() => {
    resetFilters();
  }, [resetFilters]);

  useLayoutEffect(() => {
    if (pendingTabScrollRef.current === null) return;
    const targetY = pendingTabScrollRef.current;
    pendingTabScrollRef.current = null;
    if (typeof window !== 'undefined' && window.scrollY !== targetY) {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    }
  }, [activeTab]);

  useLayoutEffect(() => {
    if (expenseScrollRequest === 0) return;
    const el = expenseSectionRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [expenseScrollRequest]);

  const handleSelectTab = useCallback(
    (nextTab, options = {}) => {
      const skipScrollRestore = Boolean(options?.skipScrollRestore);
      if (typeof window === 'undefined') {
        setActiveTab(nextTab);
        return;
      }

      if (nextTab === activeTab) {
        if (!skipScrollRestore) {
          tabScrollPositionsRef.current[activeTab] = 0;
          if (window.scrollY > 0) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
        return;
      }

      if (skipScrollRestore) {
        pendingTabScrollRef.current = null;
        pushTabHash(nextTab);
        setActiveTab(nextTab);
        return;
      }

      tabScrollPositionsRef.current[activeTab] = window.scrollY;
      pendingTabScrollRef.current = tabScrollPositionsRef.current[nextTab] ?? 0;
      pushTabHash(nextTab);
      setActiveTab(nextTab);
    },
    [activeTab]
  );

  const handleNavigateToExpenseDay = useCallback(
    (date) => {
      if (!date) return;
      const availableMonths = availableMonthsRef.current;
      const targetMonth = date.slice(0, 7);
      if (selectedMonth !== 'ALL' && selectedMonth !== targetMonth) {
        setSelectedMonth(
          availableMonths.includes(targetMonth) ? targetMonth : 'ALL'
        );
      }
      if (availableMonths.includes(targetMonth)) {
        setDailyMonth(targetMonth);
      }
      setSelectedDate(date);
      setSelectedCategory('ALL');
      setSelectedSavingsSource('ALL');
      setSearchQuery('');
      if (activeTab !== 'expenses' && activeTab !== 'all') {
        if (typeof window !== 'undefined') {
          tabScrollPositionsRef.current[activeTab] = window.scrollY;
        }
        pendingTabScrollRef.current = null;
        pushTabHash('expenses');
        setActiveTab('expenses');
      }
      setExpenseScrollRequest((prev) => prev + 1);
    },
    [activeTab, selectedMonth]
  );

  const effectiveDailyMonth =
    selectedMonth !== 'ALL' ? selectedMonth : dailyMonth;

  const effectiveSavingsSource =
    selectedCategory === 'Savings' ? selectedSavingsSource : 'ALL';

  const includeBudgetItems =
    selectedCategory === 'Budget' ||
    (selectedCategory === 'ALL' && showBudgetInList);

  const hasActiveFilters =
    selectedMonth !== 'ALL' ||
    selectedDate !== 'ALL' ||
    selectedCategory !== 'ALL' ||
    effectiveSavingsSource !== 'ALL' ||
    searchQuery.trim() !== '';

  return {
    selectedMonth,
    setSelectedMonth,
    selectedDate,
    setSelectedDate,
    dailyMonth,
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
  };
}
