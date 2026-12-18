import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { getCurrentYearMonth } from '../lib/expenses.js';

/**
 * Manages workspace filter state, mobile/tablet active tab state, and scroll
 * restoration across tabs and budget-day navigation.
 */
export function useWorkspaceFilters() {
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('ALL');
  const [dailyMonth, setDailyMonth] = useState(() => getCurrentYearMonth());
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedSavingsSource, setSelectedSavingsSource] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showBudgetInList, setShowBudgetInList] = useState(true);
  const [activeTab, setActiveTab] = useState('expenses');
  const [expenseScrollRequest, setExpenseScrollRequest] = useState(0);

  const tabScrollPositionsRef = useRef({});
  const pendingTabScrollRef = useRef(null);
  const expenseSectionRef = useRef(null);
  const availableMonthsRef = useRef([]);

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
        setActiveTab(nextTab);
        return;
      }

      tabScrollPositionsRef.current[activeTab] = window.scrollY;
      pendingTabScrollRef.current = tabScrollPositionsRef.current[nextTab] ?? 0;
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
