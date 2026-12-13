import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import { LANGUAGE_STORAGE_KEY } from '../lib/i18n.js';

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

describe('Gold Vault integration (Demo mode)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    document.documentElement.classList.remove('dark');
    document.documentElement.lang = 'en';
  });

  it('buys gold with Monthly Savings vs Gold Only, sells to Income, and updates Gold Settings', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Enter demo mode
    await user.click(
      await screen.findByRole('button', { name: /Preview Local Demo/i })
    );

    const goldSection = await screen.findByRole('region', {
      name: /Gold Vault/i,
    });
    expect(
      within(goldSection).getAllByText(/4 Pae/i).length
    ).toBeGreaterThan(0);

    // 1. Buy 1 Kyat 2 Pae of custom purity "22K (916)" counting as Monthly Savings
    await user.click(
      within(goldSection).getByRole('button', { name: /Buy Gold/i })
    );

    const buyDialog = await screen.findByRole('dialog');
    await user.type(within(buyDialog).getByLabelText('Kyat'), '1');
    await user.type(within(buyDialog).getByLabelText('Pae'), '2');

    // Select Custom purity
    const purityCombo = within(buyDialog).getByRole('combobox', {
      name: /Purity/i,
    });
    await user.click(purityCombo);
    const purityListbox = await screen.findByRole('listbox');
    await user.click(
      within(purityListbox).getByRole('option', { name: /Custom purity/i })
    );
    await user.type(
      within(buyDialog).getByPlaceholderText(/e\.g\. 22K/i),
      '22K (916)'
    );

    await user.type(within(buyDialog).getByLabelText(/Gold Amount/i), '4500000');

    // Funding source defaults to "Count as Monthly Savings"
    await user.click(
      within(buyDialog).getByRole('button', { name: /Save Gold Entry/i })
    );

    // Total weight should now be 4 Pae + 1 Kyat 2 Pae = 1 Kyat 6 Pae
    expect(
      (await within(goldSection).findAllByText(/1 Kyat 6 Pae/i)).length
    ).toBeGreaterThan(0);

    // Linked Savings entry should appear in Expenses list (mobile + desktop layouts)
    expect(
      screen.getAllByText(/Gold Buy: 1 Kyat 2 Pae \(22K \(916\)\)/i).length
    ).toBeGreaterThan(0);

    // 2. Open Prices & Target modal and set market price for 22K (916) and target 3 Kyat
    await user.click(
      within(goldSection).getByRole('button', { name: /Prices & Target/i })
    );
    const settingsDialog = await screen.findByRole('dialog');
    const kyatTargetInput = within(settingsDialog).getByLabelText('Kyat');
    await user.clear(kyatTargetInput);
    await user.type(kyatTargetInput, '3');

    const marketPrice22k = within(settingsDialog).getByLabelText(
      'Market price for 22K (916)'
    );
    await user.clear(marketPrice22k);
    await user.type(marketPrice22k, '4400000');

    await user.click(
      within(settingsDialog).getByRole('button', { name: /Save Gold Settings/i })
    );

    // Target should reflect 3 Kyat
    expect(
      await within(goldSection).findByText(/1 Kyat 6 Pae \/ 3 Kyat/i)
    ).toBeInTheDocument();

    // 3. Sell 2 Pae of 22K (916) and record proceeds as Income
    await user.click(
      within(goldSection).getByRole('button', { name: /Sell Gold/i })
    );
    const sellDialog = await screen.findByRole('dialog');
    await user.type(within(sellDialog).getByLabelText('Pae'), '2');

    const sellPurityCombo = within(sellDialog).getByRole('combobox', {
      name: /Purity/i,
    });
    await user.click(sellPurityCombo);
    const sellListbox = await screen.findByRole('listbox');
    await user.click(
      within(sellListbox).getByRole('option', { name: '22K (916)' })
    );

    await user.type(within(sellDialog).getByLabelText(/Sale Value/i), '600000');
    await user.click(
      within(sellDialog).getByRole('button', { name: /Record as Income/i })
    );
    await user.click(
      within(sellDialog).getByRole('button', { name: /Save Gold Entry/i })
    );

    // Total weight reduced back to 1 Kyat 4 Pae
    expect(
      (await within(goldSection).findAllByText(/1 Kyat 4 Pae/i)).length
    ).toBeGreaterThan(0);
    // Income entry "Gold Sale" created
    expect(screen.getAllByText(/Gold Sale/i).length).toBeGreaterThan(0);
  });
});
