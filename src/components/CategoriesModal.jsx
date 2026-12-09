import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  CUSTOM_CATEGORY_COLORS,
  CUSTOM_CATEGORY_ICONS,
  EXPENSE_CATEGORIES,
} from '../lib/constants.js';
import { validateCustomCategoryInput } from '../lib/expenseService.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { useScrollLock } from '../lib/useScrollLock.js';
import { CategoryBadge, CategoryIcon } from './CategoryIcon.jsx';

export function CategoriesModal({
  isOpen,
  customCategories = [],
  expenses = [],
  onClose,
  onSaveCategories,
  onRenameCategory,
  onCreatedCategory,
  saving,
}) {
  const { t } = useI18n();
  useScrollLock(isOpen);
  const [editingName, setEditingName] = useState(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(CUSTOM_CATEGORY_COLORS[0]);
  const [icon, setIcon] = useState('Tag');
  const [error, setError] = useState('');
  const [confirmDeleteName, setConfirmDeleteName] = useState(null);

  const usageCounts = useMemo(() => {
    const counts = new Map();
    for (const exp of expenses) {
      if (exp?.category) {
        counts.set(exp.category, (counts.get(exp.category) || 0) + 1);
      }
    }
    return counts;
  }, [expenses]);

  useEffect(() => {
    if (!isOpen) return;
    setEditingName(null);
    setName('');
    setColor(
      CUSTOM_CATEGORY_COLORS[
        customCategories.length % CUSTOM_CATEGORY_COLORS.length
      ]
    );
    setIcon('Tag');
    setError('');
    setConfirmDeleteName(null);
  }, [isOpen, customCategories.length]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  function resetForm() {
    setEditingName(null);
    setName('');
    setColor(
      CUSTOM_CATEGORY_COLORS[
        customCategories.length % CUSTOM_CATEGORY_COLORS.length
      ]
    );
    setIcon('Tag');
    setError('');
  }

  function startEdit(cat) {
    setEditingName(cat.name);
    setName(cat.name);
    setColor(cat.color || CUSTOM_CATEGORY_COLORS[0]);
    setIcon(cat.icon || 'Tag');
    setError('');
    setConfirmDeleteName(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    let validated;
    try {
      validated = validateCustomCategoryInput(
        { name, color, icon },
        customCategories,
        editingName
      );
    } catch (err) {
      setError(err.message);
      return;
    }

    try {
      if (editingName) {
        const nextList = customCategories.map((c) =>
          c.name === editingName ? validated : c
        );
        await onSaveCategories(nextList);
        if (editingName !== validated.name && onRenameCategory) {
          await onRenameCategory(editingName, validated.name);
        }
        resetForm();
      } else {
        const nextList = [...customCategories, validated];
        await onSaveCategories(nextList);
        if (onCreatedCategory) {
          onCreatedCategory(validated.name);
        }
        resetForm();
      }
    } catch (err) {
      setError(err?.message || 'Failed to save custom category.');
    }
  }

  async function handleDelete(targetName) {
    setError('');
    try {
      const nextList = customCategories.filter((c) => c.name !== targetName);
      await onSaveCategories(nextList);
      if (editingName === targetName) {
        resetForm();
      }
      setConfirmDeleteName(null);
    } catch (err) {
      setError(err?.message || 'Failed to remove category.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center overscroll-none bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="categories-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6 dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-1 flex items-center justify-between">
          <h2
            id="categories-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {t('customCategoriesTitle')}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close categories modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          {t('customCategoriesSubtitle')}
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700/80 dark:bg-slate-800/50"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {editingName
                ? t('editingCategoryTitle', { name: editingName })
                : t('addNewCategoryTitle')}
            </h3>
            {editingName && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-500 underline hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                {t('cancelEdit')}
              </button>
            )}
          </div>

          <div>
            <label
              htmlFor="custom-category-name"
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {t('categoryNameLabel')}
            </label>
            <input
              id="custom-category-name"
              type="text"
              maxLength={40}
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('categoryNamePlaceholder')}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none md:text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {t('colorLabel')}
            </span>
            <div
              className="flex flex-wrap items-center gap-2"
              role="radiogroup"
              aria-label="Category color"
            >
              {CUSTOM_CATEGORY_COLORS.map((swatch) => {
                const active = color === swatch;
                return (
                  <button
                    key={swatch}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`Category color ${swatch}`}
                    onClick={() => setColor(swatch)}
                    className={`h-7 w-7 rounded-full transition ${
                      active
                        ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-800'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {t('iconLabel')}
            </span>
            <div
              className="grid grid-cols-6 gap-1.5"
              role="radiogroup"
              aria-label="Category icon"
            >
              {CUSTOM_CATEGORY_ICONS.map((item) => {
                const active = icon === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`Icon ${item.label}`}
                    title={item.label}
                    onClick={() => setIcon(item.key)}
                    className={`flex h-9 items-center justify-center rounded-xl border transition ${
                      active
                        ? 'border-slate-900 bg-white text-slate-900 shadow-xs ring-1 ring-slate-900/15 dark:border-emerald-500 dark:bg-slate-900 dark:text-slate-100'
                        : 'border-slate-200 bg-white/70 text-slate-500 hover:bg-white hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <CategoryIcon
                      iconName={item.key}
                      className="h-4 w-4"
                      style={active ? { color } : undefined}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {editingName ? t('saveCategoryChanges') : t('addCategoryBtn')}
            </span>
          </button>
        </form>

        <div className="mt-5 space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('yourCustomCategories', { count: customCategories.length })}
          </h3>

          {customCategories.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {t('noCustomCategoriesYet')}
            </p>
          ) : (
            <ul className="space-y-2">
              {customCategories.map((cat) => {
                const count = usageCounts.get(cat.name) || 0;
                const isConfirming = confirmDeleteName === cat.name;

                return (
                  <li
                    key={cat.name}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CategoryBadge
                        category={cat.name}
                        customCategories={customCategories}
                      />
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        {t('entryCount', { count })}
                      </span>
                    </div>

                    {isConfirming ? (
                      <div className="inline-flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleDelete(cat.name)}
                          aria-label={`Confirm delete category ${cat.name}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {t('removeBtn')}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmDeleteName(null)}
                          aria-label="Cancel delete category"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => startEdit(cat)}
                          aria-label={`Edit category ${cat.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmDeleteName(cat.name)}
                          aria-label={`Delete category ${cat.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="pt-2">
            <p className="mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {t('builtinCategoriesTitle')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_CATEGORIES.map((builtin) => (
                <CategoryBadge key={builtin} category={builtin} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
