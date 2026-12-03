'use client';

import React from 'react';
import { PRESETS } from '../tool-definition';
import {
  CVD_TYPES,
  MAX_PALETTE_SIZE,
  analyzePalette,
  parseColor,
  rgbToCssString,
  rgbToHex,
  simulateCvd,
  type PairIssue,
  type ToolState,
} from '../types';

interface CanvasProps {
  state: ToolState;
  onChange?: (state: ToolState) => void;
  onSaveHistory?: (text: string) => void;
}

/** Pick readable text color for a hex background. */
function textFor(hex: string): string {
  const rgb = parseColor(hex);
  if (!rgb) return 'rgba(0,0,0,0.8)';
  const lum = 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;
  return lum > 150 ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.95)';
}

function CopyChip({ value, testid, label }: { value: string; testid?: string; label: string }) {
  const [copied, setCopied] = React.useState(false);
  const handleCopy = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // clipboard unavailable; ignore
    }
  }, [value]);
  return (
    <button
      type="button"
      onClick={handleCopy}
      data-testid={testid}
      aria-label={`Copy ${label}`}
      className="min-h-11 rounded border border-black/10 px-2 font-mono text-[10px] hover:bg-black/10"
    >
      {copied ? 'Copied!' : value}
    </button>
  );
}

function ColorRow({
  hex,
  index,
  flagged,
  worstType,
  onHexChange,
  onRemove,
}: {
  hex: string;
  index: number;
  flagged: boolean;
  worstType?: string;
  onHexChange: (index: number, hex: string) => void;
  onRemove: (index: number) => void;
}) {
  const validHex = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#000000';
  return (
    <div
      data-testid={`color-row-${index}`}
      className={`flex items-center justify-between gap-3 rounded-lg px-4 py-3 ${
        flagged ? 'ring-2 ring-red-500' : ''
      }`}
      style={{ backgroundColor: hex, color: textFor(hex) }}
    >
      <div className="flex min-w-0 items-baseline gap-3">
        <input
          type="color"
          value={validHex}
          onChange={(e) => onHexChange(index, e.target.value.toUpperCase())}
          data-testid={`color-input-${index}`}
          aria-label={`Pick color ${index + 1}`}
          className="h-11 w-12 shrink-0 cursor-pointer rounded border border-black/20 bg-transparent p-0.5"
        />
        <span className="font-mono text-sm font-bold">{hex}</span>
        <span className="hidden font-mono text-[11px] opacity-75 sm:inline">
          {rgbToCssString(parseColor(hex) ?? { r: 0, g: 0, b: 0 })}
        </span>
        {flagged ? (
          <span className="shrink-0 rounded-full border border-current px-2 py-0.5 text-[10px] uppercase tracking-wider">
            at risk · {worstType}
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <CopyChip value={hex} testid={`copy-hex-${index}`} label={`hex of color ${index + 1}`} />
        <button
          type="button"
          onClick={() => onRemove(index)}
          data-testid={`remove-color-${index}`}
          aria-label={`Remove color ${index + 1}`}
          className="min-h-11 min-w-11 rounded border border-current/40 text-sm hover:bg-black/10"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

export const Canvas: React.FC<CanvasProps> = ({ state, onChange, onSaveHistory }) => {
  const update = (patch: Partial<ToolState>) => onChange?.({ ...state, ...patch });

  const report = React.useMemo(
    () =>
      analyzePalette(state.palette, {
        minSeparation: state.minSeparation,
        types: state.enabledTypes,
      }),
    [state.palette, state.minSeparation, state.enabledTypes]
  );

  const flaggedByIndex = React.useMemo(() => {
    const map = new Map<number, PairIssue>();
    for (const issue of report.issues) {
      map.set(issue.indexA, issue);
      map.set(issue.indexB, issue);
    }
    return map;
  }, [report]);

  const setHexAt = (index: number, hex: string) => {
    const palette = [...state.palette];
    palette[index] = hex;
    update({ palette });
  };

  const removeAt = (index: number) => {
    const palette = state.palette.filter((_, i) => i !== index);
    update({ palette });
  };

  const addColor = () => {
    if (state.palette.length >= MAX_PALETTE_SIZE) return;
    const last = state.palette[state.palette.length - 1];
    const lastRgb = last ? parseColor(last) : null;
    const nextHex = lastRgb ? rgbToHex(simulateCvd(lastRgb, 'deuteranopia')) : '#888888';
    update({ palette: [...state.palette, nextHex] });
  };

  const saveSnapshot = () => {
    if (!onSaveHistory) return;
    onSaveHistory(state.palette.join(' '));
  };

  return (
    <div className="h-full space-y-6 overflow-y-auto p-4" data-testid="palette-canvas">
      {/* Palette strip — full-width, live output */}
      <section aria-label="Current palette">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Palette ({state.palette.length} colors)
          </h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sample presets">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  update({ palette: [...preset.colors] });
                  saveSnapshot();
                }}
                data-testid={`preset-${preset.label}`}
                className="min-h-11 rounded-md border border-gray-300 bg-white px-3 text-xs text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        <div
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
          data-testid="palette-strip"
        >
          {state.palette.map((hex, i) => {
            const issue = flaggedByIndex.get(i);
            return (
              <ColorRow
                key={`${hex}-${i}`}
                hex={hex}
                index={i}
                flagged={Boolean(issue)}
                worstType={issue?.worstType}
                onHexChange={setHexAt}
                onRemove={removeAt}
              />
            );
          })}
          {state.palette.length < MAX_PALETTE_SIZE ? (
            <button
              type="button"
              onClick={addColor}
              data-testid="add-color-tile"
              aria-label="Add color"
              className="flex min-h-16 min-w-16 items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-2xl text-gray-400 hover:border-gray-400 hover:text-gray-500 dark:border-gray-700 dark:text-gray-500"
            >
              +
            </button>
          ) : null}
        </div>
      </section>

      {/* Verdict banner */}
      <section aria-label="Palette verdict">
        {state.palette.length < 2 ? (
          <p className="rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600 dark:border-gray-800 dark:bg-gray-900/50 dark:text-gray-300">
            Add at least 2 colors to see the colorblind-safety check.
          </p>
        ) : report.pass ? (
          <div
            className="rounded-md border border-green-300 bg-green-50 p-4 text-sm text-green-800 dark:border-green-800 dark:bg-green-900/30 dark:text-green-200"
            data-testid="verdict-pass"
            role="status"
          >
            <p className="font-semibold">✔ Colorblind safe</p>
            <p className="text-xs">
              Every pair stays at least {state.minSeparation} apart in simulated RGB space across{' '}
              {state.enabledTypes.length} enabled type{state.enabledTypes.length === 1 ? '' : 's'}
              (worst case: {report.minDistance.toFixed(1)}).
            </p>
          </div>
        ) : (
          <div
            className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/30 dark:text-red-200"
            data-testid="verdict-fail"
            role="alert"
          >
            <p className="font-semibold">
              ✖ {report.issues.length} pair{report.issues.length === 1 ? '' : 's'} fall below the
              {state.minSeparation} separation threshold
            </p>
            <p className="text-xs">
              Colors flagged on the rows above merge for some viewers. Use “Generate safe palette”
              or nudge the flagged colors apart.
            </p>
          </div>
        )}
      </section>

      {/* Simulated views */}
      <section aria-label="Simulated colors">
        <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Simulated views
        </h2>
        <div className="space-y-3" data-testid="sim-view-group">
          {CVD_TYPES.map((type) => {
            const enabled = state.enabledTypes.includes(type);
            return (
              <div
                key={type}
                data-testid={`sim-view-${type}`}
                className={`rounded-lg border p-3 ${
                  enabled
                    ? 'border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900'
                    : 'border-dashed border-gray-200 bg-gray-50 opacity-60 dark:border-gray-800 dark:bg-gray-900/40'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-700 dark:text-gray-200">
                    {type}
                  </span>
                  {!enabled ? (
                    <span className="text-[10px] uppercase tracking-wider text-gray-400">
                      not checked
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {state.palette.map((hex, i) => {
                    const sim = rgbToHex(
                      simulateCvd(parseColor(hex) ?? { r: 0, g: 0, b: 0 }, type)
                    );
                    return (
                      <div
                        key={`${type}-${i}`}
                        data-testid={`sim-${type}-${i}`}
                        title={`${hex} → ${sim}`}
                        className="h-11 w-16 rounded"
                        style={{ backgroundColor: sim }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <p className="text-center text-xs text-gray-500 dark:text-gray-400">
        100% client-side — your palette never leaves this browser tab.
      </p>
    </div>
  );
};
