import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PwaUpdateBanner } from '../components/PwaUpdateBanner.jsx';
import { I18nProvider } from '../lib/I18nContext.jsx';
import {
  dismissPwaUpdate,
  notifyPwaUpdateAvailable,
} from '../lib/pwaUpdate.js';

function renderBanner(props = {}) {
  return render(
    <I18nProvider>
      <PwaUpdateBanner {...props} />
    </I18nProvider>
  );
}

describe('PwaUpdateBanner', () => {
  beforeEach(() => {
    window.localStorage.clear();
    dismissPwaUpdate();
  });

  it('stays hidden until an update is available', () => {
    renderBanner();
    expect(
      screen.queryByText(/a new version is available/i)
    ).not.toBeInTheDocument();
  });

  it('shows update banner and triggers reload callback only when user clicks Update', async () => {
    const user = userEvent.setup();
    const applySpy = vi.fn();

    renderBanner();

    act(() => {
      notifyPwaUpdateAvailable(applySpy);
    });

    expect(screen.getByText(/a new version is available/i)).toBeInTheDocument();
    expect(applySpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^update$/i }));

    expect(applySpy).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByText(/a new version is available/i)
    ).not.toBeInTheDocument();
  });

  it('dismisses without triggering reload when user clicks dismiss', async () => {
    const user = userEvent.setup();
    const applySpy = vi.fn();

    renderBanner();

    act(() => {
      notifyPwaUpdateAvailable(applySpy);
    });

    await user.click(
      screen.getByRole('button', { name: /dismiss update notification/i })
    );

    expect(applySpy).not.toHaveBeenCalled();
    expect(
      screen.queryByText(/a new version is available/i)
    ).not.toBeInTheDocument();
  });
});
