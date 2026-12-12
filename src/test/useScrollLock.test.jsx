import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useScrollLock } from '../lib/useScrollLock.js';

function ModalHarness({ open, children }) {
  useScrollLock(open);
  if (!open) return null;
  return (
    <div data-testid="backdrop">
      <div
        data-testid="panel"
        style={{ overflowY: 'auto', height: '200px' }}
      >
        {children}
      </div>
    </div>
  );
}

describe('useScrollLock', () => {
  afterEach(() => {
    document.documentElement.style.overflow = '';
    document.documentElement.style.overscrollBehavior = '';
    document.body.style.overscrollBehavior = '';
    document.body.style.paddingRight = '';
  });

  it('locks html overflow and compensates scrollbar width when active, then restores on close', () => {
    const origInnerWidth = window.innerWidth;
    const origClientWidth = Object.getOwnPropertyDescriptor(
      document.documentElement,
      'clientWidth'
    );

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 1200,
    });
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: 1185,
    });

    try {
      const { rerender } = render(<ModalHarness open={false} />);
      expect(document.documentElement.style.overflow).toBe('');

      rerender(<ModalHarness open={true} />);
      expect(document.documentElement.style.overflow).toBe('hidden');
      expect(document.documentElement.style.overscrollBehavior).toBe('none');
      expect(document.body.style.overscrollBehavior).toBe('none');
      expect(document.body.style.paddingRight).toBe('15px');

      rerender(<ModalHarness open={false} />);
      expect(document.documentElement.style.overflow).toBe('');
      expect(document.documentElement.style.overscrollBehavior).toBe('');
      expect(document.body.style.overscrollBehavior).toBe('');
      expect(document.body.style.paddingRight).toBe('');
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: origInnerWidth,
      });
      if (origClientWidth) {
        Object.defineProperty(
          document.documentElement,
          'clientWidth',
          origClientWidth
        );
      } else {
        delete document.documentElement.clientWidth;
      }
    }
  });

  it('keeps scroll locked across stacked modals until the final lock is released', () => {
    const { rerender } = render(
      <>
        <ModalHarness open={true} />
        <ModalHarness open={true} />
      </>
    );
    expect(document.documentElement.style.overflow).toBe('hidden');

    // Close the top stacked modal while the parent modal stays open
    rerender(
      <>
        <ModalHarness open={true} />
        <ModalHarness open={false} />
      </>
    );
    expect(document.documentElement.style.overflow).toBe('hidden');

    // Close the parent modal
    rerender(
      <>
        <ModalHarness open={false} />
        <ModalHarness open={false} />
      </>
    );
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('prevents background touchmove on backdrops/edges while allowing internal modal scrolling', () => {
    render(
      <ModalHarness open={true}>
        <div data-testid="inner">Content</div>
      </ModalHarness>
    );

    const backdrop = screen.getByTestId('backdrop');
    const panel = screen.getByTestId('panel');
    const inner = screen.getByTestId('inner');

    // Mock overflowing panel scrolled mid-way (scrollTop = 50, clientHeight = 200, scrollHeight = 500)
    Object.defineProperty(panel, 'clientHeight', {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(panel, 'scrollHeight', {
      configurable: true,
      value: 500,
    });
    panel.scrollTop = 50;

    // 1. Touch drag on backdrop -> prevented
    fireEvent.touchStart(backdrop, {
      touches: [{ clientX: 100, clientY: 200 }],
    });
    const backdropMove = new Event('touchmove', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(backdropMove, 'touches', {
      value: [{ clientX: 100, clientY: 150 }],
    });
    backdrop.dispatchEvent(backdropMove);
    expect(backdropMove.defaultPrevented).toBe(true);

    // 2. Touch drag inside scrollable panel with room to scroll -> NOT prevented
    fireEvent.touchStart(inner, {
      touches: [{ clientX: 100, clientY: 200 }],
    });
    const innerMove = new Event('touchmove', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(innerMove, 'touches', {
      value: [{ clientX: 100, clientY: 160 }],
    });
    inner.dispatchEvent(innerMove);
    expect(innerMove.defaultPrevented).toBe(false);

    // 3. Touch drag pulling down at scrollTop === 0 -> prevented (no scroll chaining / pull-to-refresh)
    panel.scrollTop = 0;
    fireEvent.touchStart(inner, {
      touches: [{ clientX: 100, clientY: 150 }],
    });
    const topEdgePullDown = new Event('touchmove', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(topEdgePullDown, 'touches', {
      value: [{ clientX: 100, clientY: 220 }],
    });
    inner.dispatchEvent(topEdgePullDown);
    expect(topEdgePullDown.defaultPrevented).toBe(true);

    // 4. Initial zero-delta touchmove inside scrollable panel -> NOT prevented
    panel.scrollTop = 0;
    fireEvent.touchStart(inner, {
      touches: [{ clientX: 100, clientY: 150 }],
    });
    const zeroDeltaMove = new Event('touchmove', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(zeroDeltaMove, 'touches', {
      value: [{ clientX: 102, clientY: 150 }],
    });
    inner.dispatchEvent(zeroDeltaMove);
    expect(zeroDeltaMove.defaultPrevented).toBe(false);

    // 5. Multi-touch pinch zoom -> NOT prevented
    const pinchMove = new Event('touchmove', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(pinchMove, 'touches', {
      value: [
        { clientX: 80, clientY: 150 },
        { clientX: 180, clientY: 150 },
      ],
    });
    backdrop.dispatchEvent(pinchMove);
    expect(pinchMove.defaultPrevented).toBe(false);
  });
});
