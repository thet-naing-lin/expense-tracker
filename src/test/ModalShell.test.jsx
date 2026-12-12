import { act, fireEvent, render, screen } from '@testing-library/react';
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
});
