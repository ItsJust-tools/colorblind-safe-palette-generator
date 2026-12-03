/**
 * Colorblind Safe Palette Generator — domain types and pure logic.
 *
 * All color math runs 100% client-side:
 *  - Color space conversions (hex, rgb, hsl)
 *  - Dalton CVD simulation matrices (protanopia / deuteranopia / tritanopia)
 *  - Pairwise simulated-distance checks and a heuristic palette recommender
 */

export type CvdType = 'protanopia' | 'deuteranopia' | 'tritanopia';

/** RGB triple with 0–255 channel values (not necessarily integer). */
export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface HistoryEntry {
  text: string;
  createdAt: string;
}

export interface ToolState {
  /** Colors in the current palette (uppercase `#RRGGBB`). */
  palette: string[];
  /** CVD types that must stay distinguishable. */
  enabledTypes: CvdType[];
  /** Minimum acceptable simulated RGB distance between any pair. */
  minSeparation: number;
  /** Starting hue used by the recommended-palette generator. */
  baseHue: number;
  history: HistoryEntry[];
}

export const CVD_TYPES: CvdType[] = ['protanopia', 'deuteranopia', 'tritanopia'];

/** Dalton-style simulation matrices applied to linear sRGB (0–255 range). */
export const CVD_MATRICES: Record<CvdType, number[][]> = {
  protanopia: [
    [0.567, 0.433, 0.0],
    [0.558, 0.442, 0.0],
    [0.0, 0.242, 0.758],
  ],
  deuteranopia: [
    [0.625, 0.375, 0.0],
    [0.7, 0.3, 0.0],
    [0.0, 0.3, 0.7],
  ],
  tritanopia: [
    [1.0, 0.0, 0.0],
    [0.0, 0.955, 0.045],
    [0.0, 0.095, 0.905],
  ],
};

export const CVD_LABELS: Record<CvdType, { label: string; hint: string }> = {
  protanopia: { label: 'Protanopia', hint: 'red-blind · ~1% of men' },
  deuteranopia: { label: 'Deuteranopia', hint: 'green-blind · ~1% of men' },
  tritanopia: { label: 'Tritanopia', hint: 'blue-blind · very rare' },
};

export const PRESETS: { label: string; colors: string[] }[] = [
  {
    label: 'Okabe-Ito',
    colors: [
      '#E69F00',
      '#56B4E9',
      '#009E73',
      '#F0E442',
      '#0072B2',
      '#D55E00',
      '#CC79A7',
      '#999999',
    ],
  },
  { label: 'Red-Yellow-Green-Blu', colors: ['#FF0000', '#FFFF00', '#008000', '#0000FF'] },
  { label: 'Traffic Light', colors: ['#FF0000', '#FFA500', '#008000'] },
  { label: 'Chart Basics', colors: ['#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6'] },
];

export const MIN_PALETTE_SIZE = 1;
export const MAX_PALETTE_SIZE = 12;
export const DEFAULT_MIN_SEPARATION = 40;
export const MAX_HISTORY = 20;

export const DEFAULT_STATE: ToolState = {
  palette: PRESETS[0]?.colors.slice(0, 4) ?? ['#E69F00', '#56B4E9'],
  enabledTypes: ['protanopia', 'deuteranopia', 'tritanopia'],
  minSeparation: DEFAULT_MIN_SEPARATION,
  baseHue: 200,
  history: [],
};

// ─── Color parsing / conversion ─────────────────────────────────────────────

const HEX_RE = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Parse `#RGB`, `#RRGGBB` or `rgb(r, g, b)` into an Rgb triple, or null. */
export function parseColor(value: string): Rgb | null {
  const v = value.trim().toLowerCase();
  const hexMatch = v.match(HEX_RE);
  if (hexMatch) {
    const h = hexMatch[1] ?? '';
    if (h.length === 3) {
      return {
        r: parseInt(h.charAt(0) + h.charAt(0), 16),
        g: parseInt(h.charAt(1) + h.charAt(1), 16),
        b: parseInt(h.charAt(2) + h.charAt(2), 16),
      };
    }
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }
  const rgbMatch = v.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    if (r > 255 || g > 255 || b > 255) return null;
    return { r, g, b };
  }
  return null;
}

const clampChannel = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

/** Convert an Rgb triple to an uppercase `#RRGGBB` string. */
export function rgbToHex({ r, g, b }: Rgb): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => clampChannel(v).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** Convert an Rgb triple to a CSS `rgb(r, g, b)` string. */
export function rgbToCssString({ r, g, b }: Rgb): string {
  return `rgb(${clampChannel(r)}, ${clampChannel(g)}, ${clampChannel(b)})`;
}

/** Relative HSL with h in [0, 360), s and l in [0, 1]. */
export function rgbToHsl({ r, g, b }: Rgb): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h * 60, s, l };
}

/** Convert HSL (h in degrees, s/l in [0,1]) to an Rgb triple. */
export function hslToRgb(h: number, s: number, l: number): Rgb {
  const hh = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) {
    r = c;
    g = x;
  } else if (hh < 120) {
    r = x;
    g = c;
  } else if (hh < 180) {
    g = c;
    b = x;
  } else if (hh < 240) {
    g = x;
    b = c;
  } else if (hh < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

// ─── CVD simulation ─────────────────────────────────────────────────────────

/** Apply a CVD simulation matrix to an Rgb triple (channels stay 0–255). */
export function simulateCvd(rgb: Rgb, type: CvdType): Rgb {
  const M = CVD_MATRICES[type];
  const [r, g, b] = [rgb.r, rgb.g, rgb.b];
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  return {
    r: clamp((M[0]?.[0] ?? 0) * r + (M[0]?.[1] ?? 0) * g + (M[0]?.[2] ?? 0) * b),
    g: clamp((M[1]?.[0] ?? 0) * r + (M[1]?.[1] ?? 0) * g + (M[1]?.[2] ?? 0) * b),
    b: clamp((M[2]?.[0] ?? 0) * r + (M[2]?.[1] ?? 0) * g + (M[2]?.[2] ?? 0) * b),
  };
}

/** Simulated hex for a color under a CVD type. */
export function simulateHex(hex: string, type: CvdType): string | null {
  const rgb = parseColor(hex);
  if (!rgb) return null;
  return rgbToHex(simulateCvd(rgb, type));
}

/** Euclidean distance between two Rgb triples in simulated space. */
export function rgbDistance(a: Rgb, b: Rgb): number {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

// ─── Palette analysis ───────────────────────────────────────────────────────

export interface PairIssue {
  indexA: number;
  indexB: number;
  hexA: string;
  hexB: string;
  /** Worst (lowest) simulated distance across the enabled CVD types. */
  distance: number;
  /** The enabled CVD type that produces the worst case. */
  worstType: CvdType;
}

export interface PaletteReport {
  /** True when every pair keeps at least `minSeparation` in all enabled types. */
  pass: boolean;
  /** Lowest simulated distance across all pairs and enabled types. */
  minDistance: number;
  issues: PairIssue[];
}

export interface AnalyzeOptions {
  minSeparation?: number;
  types?: CvdType[];
}

/**
 * Analyze a palette: for every pair, simulate both colors under every enabled
 * CVD type and collect the pairs whose worst distance falls below the
 * separation threshold. `minDistance` is the global minimum over all pairs
 * (Infinity for palettes with fewer than 2 colors).
 */
export function analyzePalette(palette: string[], options: AnalyzeOptions = {}): PaletteReport {
  const minSeparation = options.minSeparation ?? DEFAULT_MIN_SEPARATION;
  const types = options.types && options.types.length > 0 ? options.types : CVD_TYPES;
  const colors = palette.map((h) => parseColor(h)).filter((c): c is Rgb => c !== null);
  const issues: PairIssue[] = [];
  let minDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < colors.length; i += 1) {
    for (let j = i + 1; j < colors.length; j += 1) {
      let worst = Number.POSITIVE_INFINITY;
      let worstType: CvdType = types[0] ?? 'protanopia';
      for (const type of types) {
        const dist = rgbDistance(
          simulateCvd(colors[i] as Rgb, type),
          simulateCvd(colors[j] as Rgb, type)
        );
        if (dist < worst) {
          worst = dist;
          worstType = type;
        }
      }
      if (Number.isFinite(worst)) minDistance = Math.min(minDistance, worst);
      if (worst < minSeparation) {
        issues.push({
          indexA: i,
          indexB: j,
          hexA: palette[i] ?? '',
          hexB: palette[j] ?? '',
          distance: worst,
          worstType,
        });
      }
    }
  }

  issues.sort((a, b) => a.distance - b.distance);
  return {
    pass: issues.length === 0,
    minDistance,
    issues,
  };
}

// ─── Recommended palette generator ──────────────────────────────────────────

export interface RecommendOptions {
  minSeparation?: number;
  types?: CvdType[];
  maxPasses?: number;
}

/**
 * Heuristic generator for a palette of `count` colors:
 *  1. Seed `count` colors evenly around the color wheel starting at `baseHue`,
 *     alternating lightness within a readability band.
 *  2. Repeatedly find the pair with the lowest simulated distance across the
 *     enabled CVD types and nudge one of the pair (lightness or hue step) to
 *     improve the worst distance.
 *
 * Deterministic for identical inputs. Returns uppercase `#RRGGBB` values.
 * For large palettes the best achievable separation may fall below the
 * requested threshold — callers should surface the actual minimum distance.
 */
export function recommendPalette(
  count: number,
  baseHue: number,
  options: RecommendOptions = {}
): string[] {
  const n = Math.max(MIN_PALETTE_SIZE, Math.min(MAX_PALETTE_SIZE, Math.round(count)));
  const minSeparation = options.minSeparation ?? DEFAULT_MIN_SEPARATION;
  const types = options.types && options.types.length > 0 ? options.types : CVD_TYPES;
  const maxPasses = options.maxPasses ?? 1200;
  const wide = n >= 8;
  const saturation = wide ? 0.75 : 0.8;
  const lMin = wide ? 0.25 : 0.32;
  const lMax = wide ? 0.75 : 0.68;

  interface Slot {
    h: number;
    l: number;
  }

  const hexFor = (slot: Slot): string => rgbToHex(hslToRgb(slot.h, saturation, slot.l));

  const minDistanceOf = (cols: Slot[]): { mn: number; wi: number; wj: number } => {
    const hexes = cols.map(hexFor);
    const rgbs = hexes.map((h) => parseColor(h) as Rgb);
    let mn = Number.POSITIVE_INFINITY;
    let wi = 0;
    let wj = 1;
    for (const type of types) {
      const sim = rgbs.map((c) => simulateCvd(c, type));
      for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
          const dist = rgbDistance(sim[i] as Rgb, sim[j] as Rgb);
          if (dist < mn) {
            mn = dist;
            wi = i;
            wj = j;
          }
        }
      }
    }
    return { mn, wi, wj };
  };

  const cols: Slot[] = [];
  for (let i = 0; i < n; i += 1) {
    cols.push({
      h: (baseHue + i * (360 / n)) % 360,
      l: lMax - (i % 2) * ((lMax - lMin) * 0.5),
    });
  }

  const candidatesFor = (c: Slot): Slot[] => {
    const mid = (lMin + lMax) / 2;
    const out: Slot[] = [
      { h: c.h, l: Math.max(lMin, Math.min(lMax, c.l + 0.05)) },
      { h: c.h, l: Math.max(lMin, Math.min(lMax, c.l - 0.05)) },
      { h: (c.h + 12) % 360, l: c.l },
      { h: (c.h + 348) % 360, l: c.l },
      { h: c.h, l: Math.max(lMin, Math.min(lMax, c.l + (c.l < mid ? 0.1 : -0.1))) },
    ];
    if (wide) {
      out.push({ h: (c.h + 24) % 360, l: c.l });
      out.push({ h: (c.h + 336) % 360, l: c.l });
    }
    return out;
  };

  let stuck = 0;
  for (let pass = 0; pass < maxPasses; pass += 1) {
    const { mn, wi, wj } = minDistanceOf(cols);
    if (mn >= minSeparation) break;
    let best: { mn: number; ci: Slot; cj: Slot } | null = null;
    for (const ci of candidatesFor(cols[wi] as Slot)) {
      for (const cj of candidatesFor(cols[wj] as Slot)) {
        const trial = cols.map((c, k) => (k === wi ? ci : k === wj ? cj : c));
        const t = minDistanceOf(trial);
        if (!best || t.mn > best.mn) {
          best = { mn: t.mn, ci, cj };
        }
      }
    }
    cols[wi] = (best as { ci: Slot }).ci;
    cols[wj] = (best as { cj: Slot }).cj;
    if ((best?.mn ?? 0) - mn < 0.01) {
      stuck += 1;
      if (stuck > 60) break;
    } else {
      stuck = 0;
    }
  }

  return cols.map(hexFor);
}

// ─── Text helpers ───────────────────────────────────────────────────────────

/** Human-readable status line for the status bar. */
export function summaryText(state: ToolState): string {
  const report = analyzePalette(state.palette, {
    minSeparation: state.minSeparation,
    types: state.enabledTypes,
  });
  const n = state.palette.length;
  if (n < 2) return `${n} color — add one more to analyze`;
  const min = Number.isFinite(report.minDistance) ? report.minDistance.toFixed(0) : '—';
  return report.pass
    ? `Safe: ${n} colors, min separation ${min}`
    : `At risk: ${report.issues.length} pair${report.issues.length === 1 ? '' : 's'} below ${state.minSeparation} (min ${min})`;
}
