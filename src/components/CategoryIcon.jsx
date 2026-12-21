import {
  Banknote,
  BookOpen,
  Briefcase,
  Car,
  Coffee,
  Dumbbell,
  Gamepad2,
  Gift,
  HeartPulse,
  Home,
  MoreHorizontal,
  Music,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  ShoppingBag,
  Sparkles,
  Tag,
  Utensils,
  Wallet,
} from 'lucide-react';
import { getCategoryMeta } from '../lib/constants.js';
import { useI18n } from '../lib/I18nContext.jsx';

const BUILTIN_ICONS = {
  Food: Utensils,
  Transport: Car,
  Bills: Receipt,
  Shopping: ShoppingBag,
  Health: HeartPulse,
  Savings: PiggyBank,
  Budget: Wallet,
  Income: Banknote,
  Other: MoreHorizontal,
};

const BUDGET_BADGE_META = {
  bgClass: 'bg-emerald-50 dark:bg-emerald-950/50',
  textClass: 'text-emerald-700 dark:text-emerald-300',
  borderClass: 'border-emerald-200 dark:border-emerald-800/60',
};

const INCOME_BADGE_META = {
  bgClass: 'bg-teal-50 dark:bg-teal-950/50',
  textClass: 'text-teal-700 dark:text-teal-300',
  borderClass: 'border-teal-200 dark:border-teal-800/60',
};

const CUSTOM_ICON_MAP = {
  Tag,
  Coffee,
  Home,
  BookOpen,
  Dumbbell,
  Plane,
  Gift,
  Gamepad2,
  Briefcase,
  Music,
  PawPrint,
  Sparkles,
};

export function CategoryIcon({
  category,
  customCategories = [],
  iconName,
  className = 'h-4 w-4',
  style,
}) {
  if (iconName && CUSTOM_ICON_MAP[iconName]) {
    const CustomIcon = CUSTOM_ICON_MAP[iconName];
    return <CustomIcon className={className} style={style} aria-hidden="true" />;
  }

  if (BUILTIN_ICONS[category]) {
    const BuiltinIcon = BUILTIN_ICONS[category];
    return <BuiltinIcon className={className} style={style} aria-hidden="true" />;
  }

  const meta = getCategoryMeta(category, customCategories);
  const Icon = CUSTOM_ICON_MAP[meta.icon] || Tag;
  return <Icon className={className} style={style} aria-hidden="true" />;
}

export function CategoryBadge({
  category,
  customCategories = [],
  isBudget = false,
  isIncomeSplit = false,
}) {
  const { tc } = useI18n();

  if (isBudget) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${BUDGET_BADGE_META.bgClass} ${BUDGET_BADGE_META.textClass} ${BUDGET_BADGE_META.borderClass}`}
      >
        <CategoryIcon category="Budget" className="h-3.5 w-3.5" />
        <span>{tc('Budget')}</span>
      </span>
    );
  }

  if (isIncomeSplit) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${INCOME_BADGE_META.bgClass} ${INCOME_BADGE_META.textClass} ${INCOME_BADGE_META.borderClass}`}
      >
        <CategoryIcon category="Income" className="h-3.5 w-3.5" />
        <span>{tc('Income')}</span>
      </span>
    );
  }

  const meta = getCategoryMeta(category, customCategories);
  const label = meta.isCustom ? meta.label : tc(meta.label);

  if (!meta.isCustom) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
      >
        <CategoryIcon category={category} className="h-3.5 w-3.5" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
      <CategoryIcon
        category={category}
        customCategories={customCategories}
        className="h-3.5 w-3.5 shrink-0"
        style={{ color: meta.color }}
      />
      <span>{label}</span>
    </span>
  );
}

export function CategoryIconBox({
  category,
  customCategories = [],
  isBudget = false,
  isIncomeSplit = false,
}) {
  if (isBudget) {
    return (
      <div
        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${BUDGET_BADGE_META.bgClass} ${BUDGET_BADGE_META.textClass} ${BUDGET_BADGE_META.borderClass}`}
      >
        <CategoryIcon category="Budget" className="h-4.5 w-4.5" />
      </div>
    );
  }

  if (isIncomeSplit) {
    return (
      <div
        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${INCOME_BADGE_META.bgClass} ${INCOME_BADGE_META.textClass} ${INCOME_BADGE_META.borderClass}`}
      >
        <CategoryIcon category="Income" className="h-4.5 w-4.5" />
      </div>
    );
  }

  const meta = getCategoryMeta(category, customCategories);

  if (!meta.isCustom) {
    return (
      <div
        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
      >
        <CategoryIcon category={category} className="h-4.5 w-4.5" />
      </div>
    );
  }

  return (
    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
      <CategoryIcon
        category={category}
        customCategories={customCategories}
        className="h-4.5 w-4.5"
        style={{ color: meta.color }}
      />
    </div>
  );
}
