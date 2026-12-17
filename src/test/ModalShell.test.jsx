import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModalShell } from '../components/ModalShell.jsx';

function createMockVisualViewport(initial) {
  const listeners = { resize: new Set(), scroll: new Set() };
  return {
    width: initial.width,
    height: initial.height,
    offsetTop: initial.offsetTop ?? 0,
    offsetLeft: initial.offsetLeft ?? 0,
    scale: initial.scale ?? 1,
    addEventListener(type, fn) {
      listeners[type]?.add(fn);
    },
    removeEventListener(type, fn) {
      listeners[type]?.delete(fn);
    },
    emit(type) {
      listeners[type]?.forEach((fn) => fn(new Event(type)));
    },
  };
}

describe('ModalShell', () => {
  const origInnerHeight = window.innerHeight;
  const origVisualViewport = Object.getOwnPropertyDescriptor(
    window,
    'visualViewport'
  );

  beforeEach(() => {
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 852,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: origInnerHeight,
    });
    if (origVisualViewport) {
      Object.defineProperty(window, 'visualViewport', origVisualViewport);
    } else {
      delete window.visualViewport;
    }
    document.documentElement.style.overflow = '';
    document.documentElement.style.overscrollBehavior = '';
    document.body.style.overscrollBehavior = '';
    document.body.style.paddingRight = '';
  });

  it('bounds the modal above the software keyboard using visualViewport and restores on dismiss', () => {
    const vv = createMockVisualViewport({ width: 393, height: 852 });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: vv,
    });

    render(
      <ModalShell isOpen labelledBy="test-title" onClose={vi.fn()}>
        <h2 id="test-title">Add Expense</h2>
        <input aria-label="Amount" />
        <textarea aria-label="Note" />
      </ModalShell>
    );

    const dialog = screen.getByRole('dialog');
    const panel = dialog.firstElementChild;

    expect(dialog.style.height).toBe('');
    expect(panel).toHaveClass('max-h-[92dvh]', 'touch-pan-y', 'overflow-y-auto');

    // Simulate iOS/Android keyboard opening (visualViewport shrinks + pans)
    act(() => {
      vv.height = 480;
      vv.offsetTop = 24;
      vv.emit('resize');
    });

    expect(dialog.style.height).toBe('480px');
    expect(dialog.style.top).toBe('24px');
    expect(dialog.style.bottom).toBe('auto');
    expect(panel).toHaveClass('max-h-full');
    expect(panel).not.toHaveClass('max-h-[92dvh]');

    // Simulate keyboard dismissing
    act(() => {
      vv.height = 852;
      vv.offsetTop = 0;
      vv.emit('resize');
    });

    expect(dialog.style.height).toBe('');
    expect(dialog.style.top).toBe('');
    expect(panel).toHaveClass('max-h-[92dvh]');
  });

  it('scrolls a focused lower field into view inside the modal panel when the keyboard opens', () => {
    const vv = createMockVisualViewport({ width: 393, height: 852 });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: vv,
    });

    render(
      <ModalShell isOpen labelledBy="test-title" onClose={vi.fn()}>
        <h2 id="test-title">Add Expense</h2>
        <input aria-label="Amount" />
        <textarea aria-label="Note" />
      </ModalShell>
    );

    const dialog = screen.getByRole('dialog');
    const panel = dialog.firstElementChild;
    const note = screen.getByLabelText('Note');

    panel.scrollTop = 0;
    panel.getBoundingClientRect = () => ({
      top: 60,
      bottom: 480,
      height: 420,
      left: 0,
      right: 393,
      width: 393,
    });
    note.getBoundingClientRect = () => ({
      top: 540,
      bottom: 610,
      height: 70,
      left: 20,
      right: 373,
      width: 353,
    });

    note.focus();

    act(() => {
      vv.height = 480;
      vv.emit('resize');
    });

    // Bottom (610) was below panel bottom - margin (480 - 12 = 468) -> scrolled by 142px
    expect(panel.scrollTop).toBe(142);

    // Touch drag upward inside overflowing modal panel is allowed while keyboard is open
    panel.style.overflowY = 'auto';
    Object.defineProperty(panel, 'clientHeight', {
      configurable: true,
      value: 420,
    });
    Object.defineProperty(panel, 'scrollHeight', {
      configurable: true,
      value: 720,
    });

    fireEvent.touchStart(note, {
      touches: [{ clientX: 150, clientY: 320 }],
    });
    const touchMove = new Event('touchmove', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(touchMove, 'touches', {
      value: [{ clientX: 150, clientY: 260 }],
    });
    note.dispatchEvent(touchMove);
    expect(touchMove.defaultPrevented).toBe(false);
  });

  it('closes only the topmost stacked modal on Escape, even if the base modal re-renders', async () => {
    const user = userEvent.setup();
    const onCloseBase = vi.fn();
    const onCloseTop = vi.fn();

    function StackedHarness() {
      const [baseOpen, setBaseOpen] = useState(true);
      const [topOpen, setTopOpen] = useState(true);
      const [tick, setTick] = useState(0);

      return (
        <div>
          <ModalShell
            isOpen={baseOpen}
            labelledBy="base-title"
            onClose={() => {
              onCloseBase();
              setBaseOpen(false);
            }}
          >
            <h2 id="base-title">Base Modal ({tick})</h2>
            <button type="button" onClick={() => setTick((t) => t + 1)}>
              Rerender Base
            </button>
          </ModalShell>

          <ModalShell
            isOpen={topOpen}
            labelledBy="top-title"
            onClose={() => {
              onCloseTop();
              setTopOpen(false);
            }}
          >
            <h2 id="top-title">Top Modal</h2>
            <button type="button" onClick={() => setTick((t) => t + 1)}>
              Trigger Base Rerender
            </button>
          </ModalShell>
        </div>
      );
    }

    render(<StackedHarness />);
    expect(screen.getAllByRole('dialog')).toHaveLength(2);

    // Re-rendering the base modal while top modal is open must not steal topmost order
    await user.click(screen.getByRole('button', { name: /trigger base rerender/i }));

    await user.keyboard('{Escape}');
    expect(onCloseTop).toHaveBeenCalledTimes(1);
    expect(onCloseBase).not.toHaveBeenCalled();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: /base modal/i })).toBeInTheDocument();

    // Second Escape closes the now-topmost base modal
    await user.keyboard('{Escape}');
    expect(onCloseBase).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('respects disableBackdropClose / disableEscapeClose when Escape is pressed', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { rerender } = render(
      <ModalShell isOpen disableBackdropClose labelledBy="busy-title" onClose={onClose}>
        <h2 id="busy-title">Saving Modal</h2>
        <button type="button">Action</button>
      </ModalShell>
    );

    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <ModalShell isOpen disableBackdropClose={false} labelledBy="busy-title" onClose={onClose}>
        <h2 id="busy-title">Saving Modal</h2>
        <button type="button">Action</button>
      </ModalShell>
    );

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('traps Tab and Shift+Tab focus inside the topmost modal and skips disabled controls', async () => {
    const user = userEvent.setup();

    render(
      <div>
        <button type="button">Outside Before</button>
        <ModalShell isOpen labelledBy="trap-title" onClose={vi.fn()}>
          <h2 id="trap-title">Focus Trap Modal</h2>
          <button type="button">First Control</button>
          <input aria-label="Middle Field" />
          <button type="button" disabled>
            Disabled Control
          </button>
          <button type="button">Last Control</button>
        </ModalShell>
        <button type="button">Outside After</button>
      </div>
    );

    const first = screen.getByRole('button', { name: 'First Control' });
    const middle = screen.getByLabelText('Middle Field');
    const last = screen.getByRole('button', { name: 'Last Control' });

    expect(first).toHaveFocus();

    await user.tab();
    expect(middle).toHaveFocus();

    await user.tab();
    expect(last).toHaveFocus();

    // Tab from last wraps back to first
    await user.tab();
    expect(first).toHaveFocus();

    // Shift+Tab from first wraps back to last
    await user.tab({ shift: true });
    expect(last).toHaveFocus();
  });

  it('restores focus to the triggering element across stacked modals on close', async () => {
    const user = userEvent.setup();

    function FocusRestoreHarness() {
      const [baseOpen, setBaseOpen] = useState(false);
      const [topOpen, setTopOpen] = useState(false);

      return (
        <div>
          <button type="button" onClick={() => setBaseOpen(true)}>
            Open Base Modal
          </button>

          {baseOpen && (
            <ModalShell
              isOpen
              labelledBy="base-restore-title"
              onClose={() => setBaseOpen(false)}
            >
              <h2 id="base-restore-title">Base Modal</h2>
              <input aria-label="Amount" autoFocus />
              <button type="button" onClick={() => setTopOpen(true)}>
                Open Stacked Modal
              </button>
            </ModalShell>
          )}

          {topOpen && (
            <ModalShell
              isOpen
              labelledBy="top-restore-title"
              onClose={() => setTopOpen(false)}
            >
              <h2 id="top-restore-title">Stacked Modal</h2>
              <input aria-label="Category Name" autoFocus />
            </ModalShell>
          )}
        </div>
      );
    }

    render(<FocusRestoreHarness />);

    const openBaseBtn = screen.getByRole('button', { name: 'Open Base Modal' });
    openBaseBtn.focus();
    await user.click(openBaseBtn);

    // autoFocus inside Base Modal is preserved
    expect(screen.getByLabelText('Amount')).toHaveFocus();

    const openStackedBtn = screen.getByRole('button', { name: 'Open Stacked Modal' });
    await user.click(openStackedBtn);

    // autoFocus inside Stacked Modal is preserved
    expect(screen.getByLabelText('Category Name')).toHaveFocus();

    // Closing Stacked Modal restores focus to Open Stacked Modal button inside Base Modal
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('heading', { name: 'Stacked Modal' })).not.toBeInTheDocument();
    expect(openStackedBtn).toHaveFocus();

    // Closing Base Modal restores focus to Open Base Modal trigger
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(openBaseBtn).toHaveFocus();
  });
});
