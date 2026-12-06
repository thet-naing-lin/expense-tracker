import { useI18n } from '../lib/I18nContext.jsx';
import { MonthlyTargetModal } from './MonthlyTargetModal.jsx';

export function MonthlyGoalModal({
  isOpen,
  monthlyGoal,
  monthlyGoalCurrency,
  displayCurrency,
  exchangeRates,
  onClose,
  onSave,
  saving,
}) {
  const { t } = useI18n();

  return (
    <MonthlyTargetModal
      isOpen={isOpen}
      initialAmount={monthlyGoal}
      initialCurrency={monthlyGoalCurrency}
      displayCurrency={displayCurrency}
      exchangeRates={exchangeRates}
      idPrefix="monthly-goal"
      title={t('monthlySavingsGoalTitle')}
      subtitle={t('monthlyGoalSubtitle')}
      amountLabel={t('monthlyTargetLabel')}
      amountPlaceholder={t('monthlyTargetPlaceholder')}
      saveLabel={t('saveMonthlyGoalBtn')}
      invalidErrorMessage={t('monthlyGoalInvalidError')}
      closeAriaLabel="Close monthly goal modal"
      fallbackErrorMessage="Failed to save monthly goal."
      onClose={onClose}
      onSubmitAmount={({ amount, currency }) =>
        onSave({
          monthly_savings_goal: amount,
          monthly_savings_goal_currency: currency,
        })
      }
      saving={saving}
    />
  );
}
