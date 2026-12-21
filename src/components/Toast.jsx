import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useI18n } from '../lib/I18nContext.jsx';

const ToastContext = createContext(() => {});

export function Toast({ toast, onDismiss }) {
  const { t } = useI18n();
  if (!toast) return null;

  const isError = toast.type === 'error';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 left-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg sm:left-auto dark:border-slate-700 dark:bg-slate-900"
    >
      {isError ? (
        <AlertCircle
          className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400"
          aria-hidden="true"
        />
      ) : (
        <CheckCircle2
          className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
      )}
      <p
        className={`flex-1 text-sm font-medium ${
          isError
            ? 'text-rose-800 dark:text-rose-200'
            : 'text-slate-800 dark:text-slate-100'
        }`}
      >
        {toast.message}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t('dismissNotificationAria')}
        className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function ToastHost({ subscribe }) {
  const [toast, setToast] = useState(null);

  useEffect(() => subscribe(setToast), [subscribe]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  return <Toast toast={toast} onDismiss={() => setToast(null)} />;
}

export function ToastProvider({ children }) {
  const listenerRef = useRef(null);

  const subscribe = useCallback((listener) => {
    listenerRef.current = listener;
    return () => {
      if (listenerRef.current === listener) {
        listenerRef.current = null;
      }
    };
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    listenerRef.current?.({ message, type, id: Date.now() });
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <ToastHost subscribe={subscribe} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
