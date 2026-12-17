import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast } from '../components/Toast.jsx';

describe('Toast isolation', () => {
  it('shows and auto-dismisses toasts after 4 seconds without re-rendering consumer children', () => {
    vi.useFakeTimers();
    try {
      let childRenderCount = 0;

      function DashboardChild() {
        childRenderCount += 1;
        const showToast = useToast();
        return (
          <button type="button" onClick={() => showToast('Saved entry')}>
            Trigger Toast
          </button>
        );
      }

      render(
        <ToastProvider>
          <DashboardChild />
        </ToastProvider>
      );

      expect(childRenderCount).toBe(1);

      fireEvent.click(screen.getByRole('button', { name: 'Trigger Toast' }));
      expect(screen.getByRole('status')).toHaveTextContent('Saved entry');
      expect(childRenderCount).toBe(1);

      act(() => {
        vi.advanceTimersByTime(4000);
      });

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(childRenderCount).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
