'use client';

import React from 'react';
import type { ToolState } from '../types';

interface ToolbarProps {
  state: ToolState;
  onChange: (next: ToolState) => void;
  onAddColor: () => void;
  onRemoveLastColor: () => void;
  onGenerate: () => void;
  onClear: () => void;
  onCopy?: () => void;
}

const btnBase =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors';

export const Toolbar: React.FC<ToolbarProps> = ({
  state,
  onChange,
  onAddColor,
  onRemoveLastColor,
  onGenerate,
  onClear,
  onCopy,
}) => {
  const lastHex = state.palette[state.palette.length - 1];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Palette controls">
        <button
          type="button"
          onClick={onAddColor}
          data-testid="btn-add-color"
          aria-keyshortcuts="N"
          className={`${btnBase} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700`}
        >
          + Add color
        </button>
        <button
          type="button"
          onClick={onRemoveLastColor}
          disabled={!lastHex}
          data-testid="btn-remove-last"
          aria-keyshortcuts="Backspace"
          className={`${btnBase} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700`}
        >
          − Last
        </button>
        <button
          type="button"
          onClick={onGenerate}
          data-testid="btn-generate"
          aria-keyshortcuts="Control+Shift+N"
          className={`${btnBase} border border-teal-600 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-500 dark:bg-teal-900/40 dark:text-teal-100 dark:hover:bg-teal-900/70`}
        >
          ⚡ Generate safe palette
        </button>
        <label className="flex min-h-11 items-center gap-2 text-xs text-gray-700 dark:text-gray-200">
          <span className="whitespace-nowrap">Base hue</span>
          <input
            type="range"
            min={0}
            max={359}
            step={1}
            value={state.baseHue}
            onChange={(e) => onChange({ ...state, baseHue: Number(e.target.value) })}
            data-testid="base-hue-slider"
            aria-label="Base hue for generated palettes"
            className="w-28"
          />
          <span className="w-8 font-mono text-[11px] text-gray-500 dark:text-gray-400">
            {Math.round(state.baseHue)}°
          </span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onClear}
          data-testid="btn-clear"
          className={`${btnBase} border border-gray-300 bg-gray-100 text-gray-700 hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700`}
        >
          Reset
        </button>
        {onCopy ? (
          <button
            type="button"
            onClick={onCopy}
            data-testid="btn-copy-palette"
            aria-keyshortcuts="Control+Shift+C"
            className={`${btnBase} bg-teal-600 text-white hover:bg-teal-700`}
          >
            Copy palette
          </button>
        ) : null}
      </div>
    </div>
  );
};
