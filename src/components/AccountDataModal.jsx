import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  buildExpensesJSON,
  getTodayLocalDate,
  triggerFileDownload,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { ModalShell } from './ModalShell.jsx';

export function AccountDataModal({
  isOpen,
  userEmail,
  isDemoMode = false,
  isOnline = true,
  allExpenses = [],
  savingsGoals = [],
  incomes = [],
  goldTransactions = [],
  workspaceSettings = null,
  displayCurrency,
  exchangeRates,
  onClose,
  onBackupExported,
  onChangePassword,
  onClearData,
  onRestoreDemo,
  onDeleteAccount,
  changingPassword = false,
  clearing = false,
  deleting = false,
}) {
  const { t } = useI18n();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [clearScope, setClearScope] = useState('records');
  const [clearInput, setClearInput] = useState('');
  const [deleteInput, setDeleteInput] = useState('');
  const [actionError, setActionError] = useState('');

  const busy = changingPassword || clearing || deleting;

  useEffect(() => {
    if (!isOpen) return;
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setClearScope('records');
    setClearInput('');
    setDeleteInput('');
    setActionError('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const networkBlocked = !isDemoMode && !isOnline;
  const clearConfirmed = clearInput.trim().toUpperCase() === 'CLEAR';
  const deleteConfirmed = deleteInput.trim().toUpperCase() === 'DELETE';

  function handleDownloadBackup() {
    const json = buildExpensesJSON(
      allExpenses,
      displayCurrency,
      exchangeRates,
      savingsGoals,
      incomes,
      {
        includeFullBackup: true,
        goldTransactions,
        settings: workspaceSettings,
      }
    );
    triggerFileDownload(
      json,
      `expenses-backup-${getTodayLocalDate()}.json`,
      'application/json;charset=utf-8;'
    );
    onBackupExported?.(t('toastExportedJson', { count: allExpenses.length }));
  }

  async function handleConfirmPasswordChange(e) {
    e.preventDefault();
    if (isDemoMode || networkBlocked || busy || !onChangePassword) return;
    setActionError('');
    if (newPassword.length < 6) {
      setActionError(t('authShortPassword'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setActionError(t('passwordsMismatchError'));
      return;
    }
    try {
      await onChangePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setActionError(err?.message || 'Failed to update password.');
    }
  }

  async function handleConfirmClear(e) {
    e.preventDefault();
    if (!clearConfirmed || networkBlocked || busy) return;
    setActionError('');
    try {
      await onClearData?.({ includeSettings: clearScope === 'full' });
      setClearInput('');
    } catch (err) {
      setActionError(err?.message || 'Failed to clear workspace data.');
    }
  }

  async function handleConfirmDelete(e) {
    e.preventDefault();
    if (isDemoMode || !deleteConfirmed || networkBlocked || busy) return;
    setActionError('');
    try {
      await onDeleteAccount?.();
    } catch (err) {
      setActionError(err?.message || 'Failed to delete account.');
    }
  }

  return (
    <ModalShell
      isOpen={isOpen}
      labelledBy="account-data-modal-title"
      onClose={() => {
        if (!busy) onClose();
      }}
      disableBackdropClose={busy}
      maxWidthClass="sm:max-w-lg"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <ShieldAlert className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="account-data-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {t('accountDataModalTitle')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('accountSignedInAs')}: <span className="font-semibold text-slate-700 dark:text-slate-200">{userEmail}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!busy) onClose();
          }}
          disabled={busy}
          aria-label="Close modal"
          className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="space-y-4">
        {/* Safety Backup Recommendation */}
        <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700/80 dark:bg-slate-800/60">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {t('backupFirstTitle')}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t('backupFirstHint')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadBackup}
            disabled={busy}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('downloadJsonBackupBtn')}</span>
          </button>
        </div>

        {networkBlocked && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('offlineDangerDisabledHint')}</span>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Section 0: Change Password (authenticated accounts only) */}
        {!isDemoMode && onChangePassword && (
          <form
            onSubmit={handleConfirmPasswordChange}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900"
          >
            <div className="flex items-start gap-2.5">
              <KeyRound
                className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t('changePasswordSectionTitle')}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t('changePasswordSectionHint')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="account-new-password"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('newPasswordLabel')}
                </label>
                <div className="relative">
                  <input
                    id="account-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t('passwordPlaceholder')}
                    disabled={busy || networkBlocked}
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white py-1.5 pr-9 pl-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none disabled:opacity-50 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? t('hidePassword') : t('showPassword')}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="account-confirm-password"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('confirmPasswordLabel')}
                </label>
                <input
                  id="account-confirm-password"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('passwordPlaceholder')}
                  disabled={busy || networkBlocked}
                  className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none disabled:opacity-50 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  busy ||
                  networkBlocked ||
                  newPassword.length < 6 ||
                  confirmPassword.length < 6
                }
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                {changingPassword && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>
                  {changingPassword
                    ? t('updatingPasswordBtn')
                    : t('updatePasswordBtn')}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Section 1: Clear Workspace Data */}
        <form
          onSubmit={handleConfirmClear}
          className="space-y-3 rounded-2xl border border-amber-200/90 bg-amber-50/40 p-4 dark:border-amber-900/50 dark:bg-amber-950/20"
        >
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t('clearDataSectionTitle')}
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {t('clearDataSectionHint')}
            </p>
          </div>

          <div
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            role="radiogroup"
            aria-label={t('clearDataSectionTitle')}
          >
            <button
              type="button"
              role="radio"
              aria-checked={clearScope === 'records'}
              disabled={busy}
              onClick={() => setClearScope('records')}
              className={`rounded-xl border p-3 text-left transition ${
                clearScope === 'records'
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-500 dark:bg-amber-500 dark:text-slate-950'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <p className="text-xs font-bold">{t('clearRecordsOnlyOption')}</p>
              <p
                className={`mt-1 text-[11px] leading-snug ${
                  clearScope === 'records'
                    ? 'text-slate-300 dark:text-slate-900'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t('clearRecordsOnlyHint')}
              </p>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={clearScope === 'full'}
              disabled={busy}
              onClick={() => setClearScope('full')}
              className={`rounded-xl border p-3 text-left transition ${
                clearScope === 'full'
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-500 dark:bg-amber-500 dark:text-slate-950'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <p className="text-xs font-bold">{t('clearFullResetOption')}</p>
              <p
                className={`mt-1 text-[11px] leading-snug ${
                  clearScope === 'full'
                    ? 'text-slate-300 dark:text-slate-900'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t('clearFullResetHint')}
              </p>
            </button>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="confirm-clear-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('typeToConfirmClear')}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="confirm-clear-input"
                type="text"
                value={clearInput}
                onChange={(e) => setClearInput(e.target.value)}
                placeholder="CLEAR"
                autoComplete="off"
                disabled={busy || networkBlocked}
                className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none disabled:opacity-50 md:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-amber-400 dark:focus:bg-slate-800"
              />
              <button
                type="submit"
                disabled={!clearConfirmed || networkBlocked || busy}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                {clearing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{t('clearingDataBtn')}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>{t('clearDataConfirmBtn')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {isDemoMode && onRestoreDemo && (
            <button
              type="button"
              onClick={onRestoreDemo}
              disabled={busy}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('restoreDemoSampleBtn')}</span>
            </button>
          )}
        </form>

        {/* Section 2: Permanently Delete Account (authenticated accounts only) */}
        {!isDemoMode && (
          <form
            onSubmit={handleConfirmDelete}
            className="space-y-3 rounded-2xl border border-rose-200/90 bg-rose-50/40 p-4 dark:border-rose-900/50 dark:bg-rose-950/20"
          >
            <div>
              <h3 className="text-sm font-bold text-rose-800 dark:text-rose-300">
                {t('deleteAccountSectionTitle')}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {t('deleteAccountSectionHint')}
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="confirm-delete-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('typeToConfirmDelete')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="confirm-delete-input"
                  type="text"
                  value={deleteInput}
                  onChange={(e) => setDeleteInput(e.target.value)}
                  placeholder="DELETE"
                  autoComplete="off"
                  disabled={busy || networkBlocked}
                  className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none disabled:opacity-50 md:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-rose-400 dark:focus:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={!deleteConfirmed || networkBlocked || busy}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-rose-500 dark:text-slate-950 dark:hover:bg-rose-400"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{t('deletingAccountBtn')}</span>
                    </>
                  ) : (
                    <>
                      <UserX className="h-4 w-4" aria-hidden="true" />
                      <span>{t('deleteAccountConfirmBtn')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
}
