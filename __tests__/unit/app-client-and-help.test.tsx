import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import ToolClient from '@/app/tool-client';
import ToolClientWrapper from '@/app/tool-client-wrapper';
import { compressToEncodedURIComponent } from 'lz-string';
import { DEFAULT_STATE } from '@/tool/types';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('next/dynamic', () => ({
  default: () => () => <div data-testid="dynamic-tool-client">dynamic-tool-client</div>,
}));

const mockSetData = vi.fn();
const mockToast = vi.fn();
const mockHandleExport = vi.fn();
const mockImport = vi.fn();
const mockToolbarActions = { canUndo: true, canRedo: true, onUndo: vi.fn(), onRedo: vi.fn() };

let mockState: Record<string, unknown>;

vi.mock('@itsjust/core', () => ({
  ToolShell: ({
    toolbar,
    sidebar,
    canvas,
    statusBar,
    actions,
  }: Record<string, unknown> & {
    actions?: Record<string, unknown>;
  }) => (
    <div>
      <div data-testid="shell-toolbar">{toolbar as ReactNode}</div>
      <div data-testid="shell-sidebar">{sidebar as ReactNode}</div>
      <div data-testid="shell-canvas">{canvas as ReactNode}</div>
      <div data-testid="shell-statusbar">{statusBar as ReactNode}</div>
      <button
        type="button"
        data-testid="mock-undo"
        onClick={() => (actions as { onUndo?: () => void } | undefined)?.onUndo?.()}
      >
        mock-undo
      </button>
    </div>
  ),
  ImportExport: ({ onShare }: { onShare?: () => void }) => (
    <button type="button" onClick={() => onShare?.()}>
      trigger-share
    </button>
  ),
  useTool: () => ({
    state: {
      data: mockState,
      setData: mockSetData,
      isDirty: false,
      lastSaved: 'just now',
    },
    toast: mockToast,
    supportedFormats: ['json'],
    handleExport: mockHandleExport,
    importFromFile: mockImport,
    isImporting: false,
    toolbarActions: mockToolbarActions,
  }),
}));

vi.mock('@/tool', () => ({
  toolConfig: {
    id: 'colorblind-safe-palette-generator',
    name: 'Colorblind Safe Palette Generator',
    version: '1.0.0',
    features: { sidebar: true },
    theme: { brand: 'Colorblind Safe Palette Generator' },
  },
  templateBaseVersion: '1.4.0',
  Canvas: ({
    state,
    onChange,
  }: {
    state: Record<string, unknown>;
    onChange: (s: unknown) => void;
  }) => (
    <div data-testid="mock-canvas">
      <span data-testid="mock-palette">{(state.palette as string[]).join(',')}</span>
      <button
        type="button"
        data-testid="mock-add"
        onClick={() =>
          onChange({ ...(state as object), palette: [...(state.palette as string[]), '#AABBCC'] })
        }
      >
        mock-add
      </button>
      <button
        type="button"
        data-testid="mock-remove"
        onClick={() =>
          onChange({
            ...(state as object),
            palette: (state.palette as string[]).slice(0, -1),
          })
        }
      >
        mock-remove
      </button>
    </div>
  ),
  Toolbar: () => <div data-testid="mock-toolbar">toolbar</div>,
  Sidebar: () => <div data-testid="mock-sidebar">sidebar</div>,
  summaryText: () => 'summary',
}));

vi.mock('@/tool/tool-definition', () => ({
  colorblindSafePaletteTool: {
    serialize: (state: unknown) => JSON.stringify(state),
    deserialize: (data: unknown) => ({
      success: true,
      data: {
        ...DEFAULT_STATE,
        ...((data as Record<string, unknown>) ?? {}),
      },
    }),
  },
}));

vi.mock('@/tool/types', async () => {
  const actual = await vi.importActual<typeof import('@/tool/types')>('@/tool/types');
  return {
    ...actual,
    // Keep tests fast and deterministic: the recommender is covered in its
    // dedicated unit test file.
    recommendPalette: (count: number) =>
      Array.from({ length: count }, (_, i) => `#0000${(i + 1).toString(16).padStart(1, '0')}`),
  };
});

describe('app client and tool behavior', () => {
  beforeEach(() => {
    mockSetData.mockReset();
    mockToast.mockReset();
    mockState = { ...DEFAULT_STATE };
    // Mimic React's setData(prev) accumulation so successive updaters chain.
    mockSetData.mockImplementation((updater: unknown) => {
      const next =
        typeof updater === 'function'
          ? (updater as (p: Record<string, unknown>) => Record<string, unknown>)(mockState)
          : (updater as Record<string, unknown>);
      mockState = next;
      return next;
    });
    Object.defineProperty(navigator, 'clipboard', {
      writable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    Object.defineProperty(navigator, 'share', {
      writable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
    window.history.replaceState(null, '', 'http://localhost:3000/');
  });

  const lastSetDataArg = () => mockState;

  it('renders the dynamic tool client wrapper', () => {
    render(<ToolClientWrapper />);
    expect(screen.getByTestId('dynamic-tool-client')).toBeInTheDocument();
  });

  it('renders toolbar, sidebar, canvas and status bar in the shell', () => {
    render(<ToolClient />);
    expect(screen.getByTestId('mock-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('mock-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('mock-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('shell-statusbar')).toBeInTheDocument();
    expect(screen.getByTestId('mock-palette')).toHaveTextContent(DEFAULT_STATE.palette.join(','));
  });

  it('copies the palette with Ctrl+Shift+C', async () => {
    render(<ToolClient />);
    await act(async () => {
      fireEvent.keyDown(window, { key: 'C', ctrlKey: true, shiftKey: true, bubbles: true });
    });
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(DEFAULT_STATE.palette.join('\n'));
    expect(mockToast).toHaveBeenCalledWith('Palette copied to clipboard', 'success');
  });

  it('generates a palette with Ctrl+Shift+N', () => {
    render(<ToolClient />);
    fireEvent.keyDown(window, { key: 'N', ctrlKey: true, shiftKey: true, bubbles: true });
    expect(mockSetData).toHaveBeenCalled();
    const next = lastSetDataArg() as Record<string, unknown>;
    expect((next.palette as string[]).join()).not.toBe('');
    expect(mockToast).toHaveBeenCalledWith('Generated a colorblind-safe palette', 'success');
  });

  it('copies the share URL with Ctrl+Shift+U', async () => {
    render(<ToolClient />);
    await act(async () => {
      fireEvent.keyDown(window, { key: 'U', ctrlKey: true, shiftKey: true, bubbles: true });
    });
    expect(navigator.clipboard.writeText).toHaveBeenCalled();
    const written = ((navigator.clipboard.writeText as ReturnType<typeof vi.fn>).mock
      .calls[0]?.[0] ?? '') as string;
    expect(written).toContain('state=');
    expect(written).toContain('tool=colorblind-safe-palette-generator');
    expect(mockToast).toHaveBeenCalledWith('Share URL copied to clipboard', 'success');
  });

  it('adds a color with N and removes the last with Backspace', () => {
    render(<ToolClient />);
    fireEvent.keyDown(window, { key: 'n', bubbles: true });
    expect(mockSetData).toHaveBeenCalledTimes(1);
    let next = lastSetDataArg() as Record<string, unknown>;
    expect(next.palette).toHaveLength(DEFAULT_STATE.palette.length + 1);

    fireEvent.keyDown(window, { key: 'Backspace', bubbles: true });
    expect(mockSetData).toHaveBeenCalledTimes(2);
    next = lastSetDataArg() as Record<string, unknown>;
    expect(next.palette).toHaveLength(DEFAULT_STATE.palette.length);
  });

  it('does not trigger plain-letter shortcuts while typing in inputs', () => {
    render(<ToolClient />);
    const input = document.createElement('input');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: 'n', bubbles: true });
    expect(mockSetData).not.toHaveBeenCalled();
    input.remove();
  });

  it('toggles CVD types with 1 / 2 / 3', () => {
    render(<ToolClient />);
    const first = DEFAULT_STATE.enabledTypes.length;
    fireEvent.keyDown(window, { key: '1', bubbles: true });
    expect(mockSetData).toHaveBeenCalledTimes(1);
    let next = lastSetDataArg() as Record<string, unknown>;
    expect(next.enabledTypes).toHaveLength(first - 1); // protanopia off

    fireEvent.keyDown(window, { key: '1', bubbles: true });
    next = lastSetDataArg() as Record<string, unknown>;
    expect(next.enabledTypes).toHaveLength(first); // protanopia back on

    fireEvent.keyDown(window, { key: '2', bubbles: true });
    fireEvent.keyDown(window, { key: '3', bubbles: true });
    next = lastSetDataArg() as Record<string, unknown>;
    expect(next.enabledTypes).toEqual(['protanopia']); // 2 and 3 off
  });

  it('never disables the last remaining CVD type', () => {
    render(<ToolClient />);
    fireEvent.keyDown(window, { key: '1', bubbles: true });
    fireEvent.keyDown(window, { key: '2', bubbles: true });
    let next = lastSetDataArg() as Record<string, unknown>;
    expect(next.enabledTypes).toEqual(['tritanopia']);
    fireEvent.keyDown(window, { key: '3', bubbles: true });
    next = lastSetDataArg() as Record<string, unknown>;
    expect(next.enabledTypes).toEqual(['tritanopia']); // stays on
  });

  it('loads state from a shared ?state= URL', () => {
    const shared = { ...DEFAULT_STATE, palette: ['#111111', '#222222'], baseHue: 123 };
    const encoded = compressToEncodedURIComponent(JSON.stringify(shared));
    window.history.replaceState(null, '', `http://localhost:3000/?state=${encoded}`);
    render(<ToolClient />);
    expect(mockSetData).toHaveBeenCalledWith(
      expect.objectContaining({ palette: ['#111111', '#222222'], baseHue: 123 })
    );
    expect(mockToast).toHaveBeenCalledWith('Loaded state from shared URL', 'success');
  });

  it('toasts an error for a corrupt shared URL', () => {
    window.history.replaceState(null, '', 'http://localhost:3000/?state=!!!notbase64!!!');
    render(<ToolClient />);
    expect(mockSetData).not.toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(expect.any(String), 'error');
  });

  it('shares via navigator.share when available', async () => {
    render(<ToolClient />);
    await act(async () => {
      fireEvent.click(screen.getByText('trigger-share'));
    });
    expect(navigator.share).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Colorblind Safe Palette Generator' })
    );
    const shareCall = ((navigator.share as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] ?? {
      url: '',
    }) as { url: string };
    expect(shareCall.url).toContain('state=');
  });
});
