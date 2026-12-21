import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useI18n } from '../lib/I18nContext.jsx';
import {
  applyPwaUpdate,
  dismissPwaUpdate,
  subscribePwaUpdate,
} from '../lib/pwaUpdate.js';

/**
 * Non-intrusive banner prompting the user to reload when a new PWA version
 * has finished downloading in the background.
 */
export function PwaUpdateBanner({ offsetForBottomBar = true }) {
  const { t } = useI18n();
  const [needRefresh, setNeedRefresh] = useState(false);

  useEffect(() => {
    return subscribePwaUpdate((next) => {
      setNeedRefresh(Boolean(next.needRefresh));
    });
  }, []);

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed right-4 left-4 z-40 mx-auto flex max-w-sm items-center gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-3 shadow-lg sm:left-auto sm:right-5 dark:border-emerald-800/70 dark:bg-slate-900 ${
        offsetForBottomBar ? 'bottom-24 md:bottom-5' : 'bottom-5'
      }`}
    >
      <RefreshCw
        className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
        aria-hidden="true"
      />
      <p className="flex-1 text-sm font-medium text-slate-800 dark:text-slate-100">
        {t('pwaUpdateAvailable')}
      </p>
      <button
        type="button"
        onClick={applyPwaUpdate}
        className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
      >
        {t('pwaUpdateReloadBtn')}
      </button>
      <button
        type="button"
        onClick={dismissPwaUpdate}
        aria-label={t('pwaUpdateDismissAria')}
        className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
