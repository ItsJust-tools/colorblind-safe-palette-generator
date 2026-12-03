'use client';

import React from 'react';
import { CVD_OPTIONS } from '../ui-shared';
import {
  MAX_PALETTE_SIZE,
  MIN_PALETTE_SIZE,
  analyzePalette,
  type CvdType,
  type ToolState,
} from '../types';

interface SidebarProps {
  state: ToolState;
  onChange: (next: ToolState) => void;
}

function modKey(): string {
  if (typeof navigator === 'undefined') return 'Ctrl';
  return /Mac|iPod|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
}

export const Sidebar: React.FC<SidebarProps> = ({ state, onChange }) => {
  const report = analyzePalette(state.palette, {
    minSeparation: state.minSeparation,
    types: state.enabledTypes,
  });
  const mod = modKey();

  const toggleType = (type: CvdType) => {
    const enabled = state.enabledTypes.includes(type);
    const next = enabled
      ? state.enabledTypes.filter((t) => t !== type)
      : [...state.enabledTypes, type];
    onChange({ ...state, enabledTypes: next.length > 0 ? next : [type] });
  };

  return (
    <div className="h-full space-y-6 overflow-y-auto p-4 text-sm" data-testid="palette-sidebar">
      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Simulations</h3>
        <p className="mb-3 text-xs text-gray-600 dark:text-gray-300">
          Check the palettes against these types of color vision deficiency. At least one stays
          active.
        </p>
        <ul className="space-y-1.5">
          {CVD_OPTIONS.map((option, i) => (
            <li key={option.value}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-gray-50 dark:hover:bg-gray-800">
                <input
                  type="checkbox"
                  checked={state.enabledTypes.includes(option.value)}
                  onChange={() => toggleType(option.value)}
                  data-testid={`cvd-${option.value}`}
                  aria-keyshortcuts={String(i + 1)}
                />
                <span className="flex-1">
                  <span className="block text-xs font-medium text-gray-800 dark:text-gray-100">
                    {option.label}
                  </span>
                  <span className="block text-[11px] text-gray-500 dark:text-gray-400">
                    {option.hint}
                  </span>
                </span>
                <kbd className="text-[10px] text-gray-400 dark:text-gray-500">{i + 1}</kbd>
              </label>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">
          Minimum separation: {state.minSeparation}
        </h3>
        <p className="mb-3 text-xs text-gray-600 dark:text-gray-300">
          Pairs closer than this (in simulated RGB space) are flagged as risky.
        </p>
        <input
          type="range"
          min={10}
          max={100}
          step={1}
          value={state.minSeparation}
          onChange={(e) => onChange({ ...state, minSeparation: Number(e.target.value) })}
          data-testid="min-separation-slider"
          aria-label="Minimum simulated separation between colors"
          className="w-full"
        />
      </div>

      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Result</h3>
        {state.palette.length < 2 ? (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Add at least {MIN_PALETTE_SIZE + 1} colors to run the check.
          </p>
        ) : report.pass ? (
          <p
            className="rounded-md border border-green-300 bg-green-50 p-3 text-xs text-green-800 dark:border-green-800 dark:bg-green-900/30 dark:text-green-200"
            data-testid="sidebar-pass"
          >
            ✔ All {state.palette.length} colors stay distinguishable for the enabled types
            (worst-case separation {report.minDistance.toFixed(1)}).
          </p>
        ) : (
          <div
            className="rounded-md border border-orange-300 bg-orange-50 p-3 text-xs text-orange-800 dark:border-orange-800 dark:bg-orange-900/30 dark:text-orange-200"
            data-testid="sidebar-fail"
          >
            <p className="mb-2 font-medium">
              ✖ {report.issues.length} pair{report.issues.length === 1 ? '' : 's'} at risk — try
              “Generate safe palette”.
            </p>
            <ul className="space-y-1 font-mono text-[11px]" data-testid="issue-list">
              {report.issues.slice(0, 5).map((issue) => (
                <li key={`${issue.hexA}-${issue.hexB}`}>
                  {issue.hexA} ↔ {issue.hexB}: {issue.distance.toFixed(1)} ({issue.worstType})
                </li>
              ))}
              {report.issues.length > 5 ? <li>… and {report.issues.length - 5} more</li> : null}
            </ul>
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Saved palettes</h3>
        <p className="text-xs text-gray-600 dark:text-gray-300" data-testid="sidebar-history-count">
          {state.history.length} entr{state.history.length === 1 ? 'y' : 'ies'} in history
          {state.history.length > 0 ? ' (newest first)' : ''}
        </p>
      </div>

      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Keyboard shortcuts</h3>
        <ul className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
          <li>
            <kbd>N</kbd> — add a color
          </li>
          <li>
            <kbd>Backspace</kbd> — remove the last color
          </li>
          <li>
            <kbd>1</kbd>/<kbd>2</kbd>/<kbd>3</kbd> — toggle protanopia / deuteranopia / tritanopia
          </li>
          <li>
            <kbd>{mod}+Shift+N</kbd> — generate a safe palette
          </li>
          <li>
            <kbd>{mod}+Shift+C</kbd> — copy palette as hex
          </li>
          <li>
            <kbd>{mod}+Shift+U</kbd> — copy share URL
          </li>
          <li>
            <kbd>{mod}+Z</kbd> / <kbd>{mod}+Shift+Z</kbd> — undo / redo
          </li>
          <li>
            <kbd>{mod}+B</kbd> — toggle sidebar · <kbd>{mod}+?</kbd> — all shortcuts
          </li>
        </ul>
      </div>

      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Share</h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          Use the toolbar share button to create a URL containing the current palette; open it to
          restore these colors and settings.
        </p>
      </div>

      <p className="text-[11px] text-gray-500 dark:text-gray-400">
        {MIN_PALETTE_SIZE}–{MAX_PALETTE_SIZE} colors. All color math runs locally in your browser;
        nothing is uploaded.
      </p>
    </div>
  );
};
