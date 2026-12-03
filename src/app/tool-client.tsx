'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { ToolShell, useTool, ImportExport } from '@itsjust/core';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { toolConfig, templateBaseVersion, Canvas, Toolbar, Sidebar, summaryText } from '@/tool';
import { colorblindSafePaletteTool } from '@/tool/tool-definition';
import {
  CVD_TYPES,
  DEFAULT_STATE,
  MAX_PALETTE_SIZE,
  MIN_PALETTE_SIZE,
  recommendPalette,
  type CvdType,
  type ToolState,
} from '@/tool/types';

export default function ToolClient() {
  const ToolShellCompat = ToolShell as unknown as ComponentType<Record<string, unknown>> & {
    Toolbar?: ComponentType<{ children?: ReactNode }>;
    Body?: ComponentType<{ children?: ReactNode }>;
    Sidebar?: ComponentType<{ children?: ReactNode }>;
    Canvas?: ComponentType<{ children?: ReactNode }>;
    StatusBar?: ComponentType<{ children?: ReactNode }>;
  };
  const canvasRef = useRef<HTMLDivElement>(null);
  const tool = useTool<ToolState>(colorblindSafePaletteTool, canvasRef);
  const setToolData = tool.state.setData;
  const showToast = tool.toast;
  const [isSharing, setIsSharing] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth > 768 && toolConfig.features.sidebar
  );
  const title = toolConfig.name;
  const state = tool.state.data;

  // Keep a fresh reference for the window-level keydown handler without
  // re-subscribing on every state change.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const handleStateChange = useCallback(
    (updater: (prev: ToolState) => ToolState) => {
      setToolData(updater);
    },
    [setToolData]
  );

  // ── URL shared state ───────────────────────────────────────────────────────
  const hasLoadedSharedState = useRef(false);
  useEffect(() => {
    if (hasLoadedSharedState.current) return;
    hasLoadedSharedState.current = true;
    const params = new URLSearchParams(window.location.search);
    const encodedState = params.get('state');
    if (!encodedState) return;
    try {
      const serialized = decompressFromEncodedURIComponent(encodedState);
      if (!serialized) throw new Error('Invalid shared URL');
      const parsed: unknown = JSON.parse(serialized);
      const deserialized = colorblindSafePaletteTool.deserialize(parsed);
      if (!deserialized.success) throw new Error(deserialized.error);
      setToolData(deserialized.data);
      showToast('Loaded state from shared URL', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load shared URL';
      showToast(message, 'error');
    }
  }, [setToolData, showToast]);

  // ── Actions ────────────────────────────────────────────────────────────────
  const buildShareUrl = useCallback((): string => {
    const serialized = colorblindSafePaletteTool.serialize(stateRef.current);
    const encodedState = compressToEncodedURIComponent(serialized);
    if (!encodedState) throw new Error('Failed to encode state for URL');
    const url = new URL(window.location.href);
    url.searchParams.set('state', encodedState);
    url.searchParams.set('tool', toolConfig.id);
    return url.toString();
  }, []);

  const handleCopyPalette = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(stateRef.current.palette.join('\n'));
      showToast('Palette copied to clipboard', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to copy palette';
      showToast(message, 'error');
    }
  }, [showToast]);

  const handleGenerate = useCallback(() => {
    setToolData((prev) => {
      const palette = recommendPalette(prev.palette.length, prev.baseHue, {
        minSeparation: prev.minSeparation,
        types: prev.enabledTypes,
      });
      return { ...prev, palette };
    });
    showToast('Generated a colorblind-safe palette', 'success');
  }, [setToolData, showToast]);

  const handleAddColor = useCallback(() => {
    setToolData((prev) => {
      if (prev.palette.length >= MAX_PALETTE_SIZE) return prev;
      const last = prev.palette[prev.palette.length - 1];
      const candidate = last ? `${last.slice(0, 3)}0000` : '#888888';
      const hex = /^#[0-9A-F]{6}$/.test(candidate) ? candidate : '#888888';
      return { ...prev, palette: [...prev.palette, hex] };
    });
  }, [setToolData]);

  const handleRemoveLast = useCallback(() => {
    setToolData((prev) => {
      if (prev.palette.length <= MIN_PALETTE_SIZE) return prev;
      return { ...prev, palette: prev.palette.slice(0, -1) };
    });
  }, [setToolData]);

  const handleToggleType = useCallback(
    (type: CvdType) => {
      setToolData((prev) => {
        const enabled = prev.enabledTypes.includes(type);
        const next = enabled
          ? prev.enabledTypes.filter((t) => t !== type)
          : [...prev.enabledTypes, type];
        return { ...prev, enabledTypes: next.length > 0 ? next : [type] };
      });
    },
    [setToolData]
  );

  const handleClear = useCallback(() => {
    setToolData(() => ({ ...DEFAULT_STATE }));
    showToast('Reset to default palette', 'success');
  }, [setToolData, showToast]);

  const handleCopyShareUrl = useCallback(async () => {
    try {
      const shareUrl = buildShareUrl();
      window.history.replaceState(null, '', shareUrl);
      await navigator.clipboard.writeText(shareUrl);
      showToast('Share URL copied to clipboard', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to copy share URL';
      showToast(message, 'error');
    }
  }, [buildShareUrl, showToast]);

  const handleShare = useCallback(async () => {
    setIsSharing(true);
    try {
      const shareUrl = buildShareUrl();
      if (navigator.share) {
        try {
          await navigator.share({ title, url: shareUrl });
          showToast('Shared URL ready', 'success');
          return;
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') return;
        }
      }
      await handleCopyShareUrl();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create share URL';
      showToast(message, 'error');
    } finally {
      setIsSharing(false);
    }
  }, [buildShareUrl, handleCopyShareUrl, showToast, title]);

  // ── Real keyboard shortcuts (no fake hotkeys) ─────────────────────────────
  useEffect(() => {
    function isTypingTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    }

    function handler(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.shiftKey) {
        const key = e.key.toLowerCase();
        if (key === 'c') {
          e.preventDefault();
          void handleCopyPalette();
          return;
        }
        if (key === 'n') {
          e.preventDefault();
          handleGenerate();
          return;
        }
        if (key === 'u') {
          e.preventDefault();
          void handleCopyShareUrl();
          return;
        }
        return;
      }
      if (isTypingTarget(e.target)) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        handleAddColor();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleRemoveLast();
        return;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        const type = CVD_TYPES[idx];
        if (type) {
          e.preventDefault();
          handleToggleType(type);
        }
      }
    }

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    handleAddColor,
    handleCopyPalette,
    handleCopyShareUrl,
    handleGenerate,
    handleRemoveLast,
    handleToggleType,
  ]);

  const toolbarActions = tool.toolbarActions;
  const statusBarContent = (
    <>
      <span
        className={`status-slot status-slot-state ${tool.state.isDirty ? 'status-unsaved' : 'status-saved'}`}
      >
        {tool.state.isDirty ? (
          <>
            <span className="status-saving-dot" />
            Unsaved
          </>
        ) : tool.state.lastSaved ? (
          <>Saved {tool.state.lastSaved}</>
        ) : (
          'Ready'
        )}
      </span>
      <span className="status-slot status-slot-mode">{state.enabledTypes.length} types</span>
      <span className="status-slot status-slot-summary">{summaryText(state)}</span>
      <span className="status-slot status-slot-history">{state.history.length} saved</span>
      <span className="status-slot status-slot-tool-version">Tool v{toolConfig.version}</span>
      <span className="status-slot status-slot-template-version">
        Template v{templateBaseVersion}
      </span>
    </>
  );

  const toolbarContent = (
    <>
      <Toolbar
        state={state}
        onChange={(next) => handleStateChange(() => next)}
        onAddColor={handleAddColor}
        onRemoveLastColor={handleRemoveLast}
        onGenerate={handleGenerate}
        onClear={handleClear}
        onCopy={() => void handleCopyPalette()}
      />
      <ImportExport
        formats={tool.supportedFormats}
        onExport={tool.handleExport}
        onImport={tool.importFromFile}
        isImporting={tool.isImporting}
        onShare={handleShare}
        isSharing={isSharing}
      />
    </>
  );

  const sidebarContent = (
    <Sidebar state={state} onChange={(next) => handleStateChange(() => next)} />
  );

  const canvasContent = (
    <div ref={canvasRef}>
      <Canvas
        state={state}
        onChange={(next) => handleStateChange(() => next)}
        onSaveHistory={(text) =>
          setToolData((prev) => ({
            ...prev,
            history: [{ text, createdAt: new Date().toISOString() }, ...prev.history].slice(0, 20),
          }))
        }
      />
    </div>
  );

  const hasLegacySections = Boolean(
    ToolShellCompat.Toolbar &&
    ToolShellCompat.Body &&
    ToolShellCompat.Sidebar &&
    ToolShellCompat.Canvas &&
    ToolShellCompat.StatusBar
  );

  return (
    <ToolShellCompat
      config={toolConfig}
      actions={toolbarActions}
      sidebarOpen={sidebarOpen}
      onSidebarChange={setSidebarOpen}
      toolbar={toolbarContent}
      sidebar={sidebarContent}
      canvas={canvasContent}
      statusBar={statusBarContent}
    >
      {hasLegacySections
        ? (() => {
            const ToolbarSection = ToolShellCompat.Toolbar as ComponentType<{
              children?: ReactNode;
            }>;
            const BodySection = ToolShellCompat.Body as ComponentType<{ children?: ReactNode }>;
            const SidebarSection = ToolShellCompat.Sidebar as ComponentType<{
              children?: ReactNode;
            }>;
            const CanvasSection = ToolShellCompat.Canvas as ComponentType<{
              children?: ReactNode;
            }>;
            const StatusBarSection = ToolShellCompat.StatusBar as ComponentType<{
              children?: ReactNode;
            }>;
            return (
              <>
                <ToolbarSection>{toolbarContent}</ToolbarSection>
                <BodySection>
                  <SidebarSection>{sidebarContent}</SidebarSection>
                  <CanvasSection>{canvasContent}</CanvasSection>
                </BodySection>
                <StatusBarSection>{statusBarContent}</StatusBarSection>
              </>
            );
          })()
        : null}
    </ToolShellCompat>
  );
}
