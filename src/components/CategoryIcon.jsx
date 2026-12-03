import {
  Car,
  HeartPulse,
  MoreHorizontal,
  PiggyBank,
  Receipt,
  ShoppingBag,
  Utensils,
} from 'lucide-react';
import { CATEGORY_META } from '../lib/constants.js';

const CATEGORY_ICONS = {
  Food: Utensils,
  Transport: Car,
  Bills: Receipt,
  Shopping: ShoppingBag,
  Health: HeartPulse,
  Savings: PiggyBank,
  Other: MoreHorizontal,
};

export function CategoryIcon({ category, className = 'h-4 w-4' }) {
  const Icon = CATEGORY_ICONS[category] || MoreHorizontal;
  return <Icon className={className} aria-hidden="true" />;
}

export function CategoryBadge({ category }) {
  const meta = CATEGORY_META[category] || CATEGORY_META.Other;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
    >
      <CategoryIcon category={category} className="h-3.5 w-3.5" />
      <span>{meta.label}</span>
    </span>
  );
}
