import type { Tool, DeserializeResult } from '@itsjust/core';
import toolConfig from './tool.config';
import {
  CVD_TYPES,
  DEFAULT_STATE,
  DEFAULT_MIN_SEPARATION,
  MAX_HISTORY,
  MAX_PALETTE_SIZE,
  PRESETS,
  parseColor,
  rgbToHex,
  type CvdType,
  type HistoryEntry,
  type ToolState,
} from './types';

const VALID_TYPES: CvdType[] = CVD_TYPES;

/** Serialize tool state into a compact JSON string for share/import. */
export function serializeState(state: ToolState): string {
  return JSON.stringify({
    palette: state.palette,
    enabledTypes: state.enabledTypes,
    minSeparation: state.minSeparation,
    baseHue: state.baseHue,
    history: state.history,
  });
}

/**
 * Coerce an unknown value into a valid uppercase hex color:
 * accepts `#RGB`/`#RRGGBB`/`rgb(...)` strings, returns null otherwise.
 */
export function hexOr(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const rgb = parseColor(value);
  return rgb ? rgbToHex(rgb) : null;
}

function validTypes(value: unknown): CvdType[] {
  if (!Array.isArray(value)) return [...DEFAULT_STATE.enabledTypes];
  const filtered = value.filter((t): t is CvdType => VALID_TYPES.includes(t as CvdType));
  return filtered.length > 0 ? filtered : [...DEFAULT_STATE.enabledTypes];
}

function numberOrDefault(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function validHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is HistoryEntry =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as HistoryEntry).text === 'string' &&
        typeof (entry as HistoryEntry).createdAt === 'string'
    )
    .slice(0, MAX_HISTORY);
}

function validPalette(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_STATE.palette];
  const palette = value
    .map(hexOr)
    .filter((h): h is string => h !== null)
    .slice(0, MAX_PALETTE_SIZE);
  return palette.length > 0 ? palette : [...DEFAULT_STATE.palette];
}

/** Validate and recover tool state from an arbitrary payload. */
export function deserializeState(data: unknown): DeserializeResult<ToolState> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {
      success: false,
      error: 'Invalid data format: expected colorblind palette generator state object',
    };
  }
  const v = data as Record<string, unknown>;
  const state: ToolState = {
    palette: validPalette(v.palette),
    enabledTypes: validTypes(v.enabledTypes),
    minSeparation: numberOrDefault(v.minSeparation, DEFAULT_MIN_SEPARATION, 10, 100),
    baseHue: numberOrDefault(v.baseHue, DEFAULT_STATE.baseHue, 0, 359),
    history: validHistory(v.history),
  };
  if (state.palette.length === 0) {
    state.palette = [...DEFAULT_STATE.palette];
  }
  return { success: true, data: state };
}

/** Append a history entry to state, capped at MAX_HISTORY, newest first. */
export function withHistory(state: ToolState, text: string, now = new Date()): ToolState {
  const entry: HistoryEntry = { text, createdAt: now.toISOString() };
  return { ...state, history: [entry, ...state.history].slice(0, MAX_HISTORY) };
}

/** True when a serialized string round-trips back to the same state. */
export function roundTrips(state: ToolState): boolean {
  try {
    const restored = deserializeState(JSON.parse(serializeState(state)));
    return restored.success && JSON.stringify(restored.data) === JSON.stringify(state);
  } catch {
    return false;
  }
}

export const colorblindSafePaletteTool: Tool<ToolState> = {
  id: toolConfig.id,
  name: toolConfig.name,
  version: toolConfig.version,
  config: toolConfig,
  initialState: { ...DEFAULT_STATE },
  serialize: serializeState,
  deserialize: deserializeState,
  exporters: [
    { format: 'png', loader: () => import('./exporters/png') },
    { format: 'jpeg', loader: () => import('./exporters/jpeg') },
    { format: 'webp', loader: () => import('./exporters/webp') },
    { format: 'pdf', loader: () => import('./exporters/pdf') },
  ],
};

export { PRESETS };
