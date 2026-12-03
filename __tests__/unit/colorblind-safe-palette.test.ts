import { describe, it, expect } from 'vitest';
import {
  CVD_TYPES,
  CVD_MATRICES,
  DEFAULT_STATE,
  DEFAULT_MIN_SEPARATION,
  MAX_PALETTE_SIZE,
  MIN_PALETTE_SIZE,
  PRESETS,
  analyzePalette,
  hslToRgb,
  parseColor,
  recommendPalette,
  rgbDistance,
  rgbToCssString,
  rgbToHex,
  rgbToHsl,
  simulateCvd,
  simulateHex,
  summaryText,
  type CvdType,
  type Rgb,
  type ToolState,
} from '@/tool/types';
import {
  colorblindSafePaletteTool,
  deserializeState,
  hexOr,
  roundTrips,
  serializeState,
  withHistory,
} from '@/tool/tool-definition';

const state = (patch: Partial<ToolState> = {}): ToolState => ({ ...DEFAULT_STATE, ...patch });

describe('parseColor', () => {
  it('parses 6-digit hex with and without leading #', () => {
    expect(parseColor('#ff0000')).toEqual({ r: 255, g: 0, b: 0 });
    expect(parseColor('ff0000')).toEqual({ r: 255, g: 0, b: 0 });
    expect(parseColor('#0a141e')).toEqual({ r: 10, g: 20, b: 30 });
  });

  it('expands 3-digit hex', () => {
    expect(parseColor('#f00')).toEqual({ r: 255, g: 0, b: 0 });
    expect(parseColor('abc')).toEqual({ r: 170, g: 187, b: 204 });
  });

  it('parses rgb() strings', () => {
    expect(parseColor('rgb(255, 128, 0)')).toEqual({ r: 255, g: 128, b: 0 });
    expect(parseColor('rgb(1,2,3)')).toEqual({ r: 1, g: 2, b: 3 });
  });

  it('rejects invalid input', () => {
    expect(parseColor('')).toBeNull();
    expect(parseColor('  ')).toBeNull();
    expect(parseColor('not-a-color')).toBeNull();
    expect(parseColor('#12345')).toBeNull();
    expect(parseColor('#1234567')).toBeNull();
    expect(parseColor('rgb(256, 0, 0)')).toBeNull();
    expect(parseColor('rgb(-1, 0, 0)')).toBeNull();
  });
});

describe('conversion round-trips', () => {
  const samples: Array<[string, Rgb]> = [
    ['#FF0000', { r: 255, g: 0, b: 0 }],
    ['#00FF00', { r: 0, g: 255, b: 0 }],
    ['#0000FF', { r: 0, g: 0, b: 255 }],
    ['#808080', { r: 128, g: 128, b: 128 }],
    ['#000000', { r: 0, g: 0, b: 0 }],
    ['#FFFFFF', { r: 255, g: 255, b: 255 }],
  ];

  it('hex → rgb → hex is stable', () => {
    for (const [hex, rgb] of samples) {
      expect(parseColor(hex)).toEqual(rgb);
      expect(rgbToHex(rgb)).toBe(hex);
    }
  });

  it('hsl → rgb → hsl round-trips for saturated hues', () => {
    for (const h of [0, 30, 90, 150, 200, 270, 330]) {
      const rgb = hslToRgb(h, 0.8, 0.55);
      const back = rgbToHsl(rgb);
      expect(back.h).toBeCloseTo(h, 0);
      expect(back.s).toBeGreaterThan(0.5);
      expect(back.l).toBeGreaterThan(0.3);
      expect(back.l).toBeLessThan(0.8);
    }
  });

  it('clamps out-of-range channels in rgbToHex', () => {
    expect(rgbToHex({ r: 300, g: -10, b: 127.4 })).toBe('#FF007F');
  });

  it('rgbToCssString renders integers', () => {
    expect(rgbToCssString({ r: 1, g: 2, b: 3 })).toBe('rgb(1, 2, 3)');
  });
});

describe('simulateCvd', () => {
  it('keeps achromatic colors unchanged', () => {
    for (const v of [0, 64, 128, 255]) {
      for (const type of CVD_TYPES) {
        const out = simulateCvd({ r: v, g: v, b: v }, type);
        expect(out.r).toBeCloseTo(v, 0);
        expect(out.g).toBeCloseTo(v, 0);
        expect(out.b).toBeCloseTo(v, 0);
      }
    }
  });

  it('shifts pure red toward yellow-green for red/green blindness', () => {
    const red: Rgb = { r: 255, g: 0, b: 0 };
    for (const type of ['protanopia', 'deuteranopia'] as CvdType[]) {
      const out = simulateCvd(red, type);
      // Simulated red loses its red dominance: red channel drops a lot.
      expect(out.r).toBeLessThan(red.r * 0.7);
      // ...and gains green.
      expect(out.g).toBeGreaterThan(100);
      // Blue is untouched by these two matrices.
      expect(out.b).toBe(0);
    }
  });

  it('clamps output channels to 0-255', () => {
    const out = simulateCvd({ r: 255, g: 255, b: 255 }, 'tritanopia');
    for (const v of [out.r, out.g, out.b]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(255);
    }
  });

  it('produces exactly the documented Dalton matrices', () => {
    const red: Rgb = { r: 255, g: 0, b: 0 };
    const proto = simulateCvd(red, 'protanopia');
    expect(proto.r).toBeCloseTo(255 * 0.567, 0);
    expect(proto.g).toBeCloseTo(255 * 0.558, 0);
    expect(proto.b).toBe(0);
    const M = CVD_MATRICES.deuteranopia;
    expect(M).toEqual([
      [0.625, 0.375, 0.0],
      [0.7, 0.3, 0.0],
      [0.0, 0.3, 0.7],
    ]);
  });

  it('simulateHex matches rgbToHex(simulateCvd(...))', () => {
    expect(simulateHex('#FF0000', 'protanopia')).toBe(
      rgbToHex(simulateCvd(parseColor('#FF0000') as Rgb, 'protanopia'))
    );
    expect(simulateHex('#FFFFFF', 'deuteranopia')).toBe('#FFFFFF');
    expect(simulateHex('garbage', 'tritanopia')).toBeNull();
  });
});

describe('analyzePalette', () => {
  it('flags similar-red pairs that merge under protanopia', () => {
    // Two close reds keep a large gap for tritanopia but nearly vanish for
    // protanopia (worst case), so they fail at a modest threshold.
    const palette = ['#FF0000', '#E60000'];
    const report = analyzePalette(palette, { minSeparation: 30, types: CVD_TYPES });
    expect(report.pass).toBe(false);
    expect(report.issues).toHaveLength(1);
    const issue = report.issues[0];
    expect(issue?.worstType).toBe('protanopia');
    expect(issue?.distance).toBeLessThan(30);
    expect(issue?.distance).toBeGreaterThan(15);
  });

  it('passes for well-separated palettes', () => {
    const report = analyzePalette(['#FFFFFF', '#000000'], { minSeparation: 50 });
    expect(report.pass).toBe(true);
    expect(report.issues).toEqual([]);
    expect(report.minDistance).toBeCloseTo(255 * Math.sqrt(3), 0);
  });

  it('handles degenerate palettes', () => {
    expect(analyzePalette([]).minDistance).toBe(Number.POSITIVE_INFINITY);
    expect(analyzePalette(['#FF0000']).minDistance).toBe(Number.POSITIVE_INFINITY);
    expect(analyzePalette(['#FF0000']).pass).toBe(true);
  });

  it('reports only the worst (lowest) distance per pair', () => {
    // Two identical colors: distance 0 in every type.
    const report = analyzePalette(['#ABCDEF', '#ABCDEF'], { minSeparation: 10 });
    expect(report.pass).toBe(false);
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]?.distance).toBe(0);
    expect(report.minDistance).toBe(0);
  });

  it('ignores colors that fail to parse', () => {
    const report = analyzePalette(['#FF0000', 'nope', '#0000FF'], { minSeparation: 10 });
    // Only the valid pair is evaluated.
    expect(report.minDistance).toBeGreaterThan(100);
  });

  it('sorts issues by distance ascending', () => {
    const palette = ['#000000', '#000010', '#FFFFFF'];
    const report = analyzePalette(palette, { minSeparation: 5 });
    const distances = report.issues.map((i) => i.distance);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it('respects enabled-type filtering', () => {
    // The two close reds: 19.9 apart under protanopia but 23.5 under
    // deuteranopia, so a 22 threshold fails only one of the two types.
    const palette = ['#FF0000', '#E60000'];
    const strict = analyzePalette(palette, { minSeparation: 22, types: ['protanopia'] });
    expect(strict.pass).toBe(false);
    const loose = analyzePalette(palette, { minSeparation: 22, types: ['deuteranopia'] });
    expect(loose.pass).toBe(true);
  });

  it('defaults to all types and the default threshold', () => {
    const report = analyzePalette(['#FF0000', '#E60000']);
    expect(report.pass).toBe(false);
    expect(DEFAULT_MIN_SEPARATION).toBeGreaterThan(0);
  });
});

describe('recommendPalette', () => {
  it('returns the requested count of valid hex colors', () => {
    for (const n of [2, 3, 5, 8]) {
      const out = recommendPalette(n, 200);
      expect(out).toHaveLength(n);
      for (const hex of out) {
        expect(hex).toMatch(/^#[0-9A-F]{6}$/);
        expect(parseColor(hex)).not.toBeNull();
      }
    }
  });

  it('clamps the count into the allowed range', () => {
    expect(recommendPalette(1, 0)).toHaveLength(MIN_PALETTE_SIZE);
    expect(recommendPalette(100, 0)).toHaveLength(MAX_PALETTE_SIZE);
  });

  it('is deterministic for identical inputs', () => {
    expect(recommendPalette(6, 200, { minSeparation: 30 })).toEqual(
      recommendPalette(6, 200, { minSeparation: 30 })
    );
  });

  it('reaches the separation threshold for small palettes', () => {
    for (const n of [3, 4, 5, 6, 7]) {
      const out = recommendPalette(n, 200, { minSeparation: 32 });
      const report = analyzePalette(out, { minSeparation: 32, types: CVD_TYPES });
      expect(report.minDistance).toBeGreaterThanOrEqual(32 - 0.5);
    }
  });

  it('respects the base hue seed (different seeds, different palettes)', () => {
    const a = recommendPalette(4, 0, { minSeparation: 30 });
    const b = recommendPalette(4, 180, { minSeparation: 30 });
    expect(a).not.toEqual(b);
  });

  it('considers only enabled CVD types', () => {
    const out = recommendPalette(4, 200, { minSeparation: 30, types: ['protanopia'] });
    expect(analyzePalette(out, { minSeparation: 30, types: ['protanopia'] }).pass).toBe(true);
  });
});

describe('serialize / deserialize / round-trip', () => {
  it('round-trips the default state', () => {
    expect(roundTrips(DEFAULT_STATE)).toBe(true);
  });

  it('round-trips a fully custom state', () => {
    const s: ToolState = {
      palette: ['#FF0000', '#00FF00', '#0000FF'],
      enabledTypes: ['deuteranopia'],
      minSeparation: 42,
      baseHue: 90,
      history: [{ text: 'a b c', createdAt: '2026-12-03T12:00:00.000Z' }],
    };
    const restored = deserializeState(JSON.parse(serializeState(s)));
    expect(restored.success).toBe(true);
    if (restored.success) expect(restored.data).toEqual(s);
  });

  it('serializes with the expected keys', () => {
    const json = JSON.parse(serializeState(DEFAULT_STATE));
    expect(json).toHaveProperty('palette');
    expect(json).toHaveProperty('enabledTypes');
    expect(json).toHaveProperty('minSeparation');
    expect(json).toHaveProperty('baseHue');
    expect(json).toHaveProperty('history');
    expect(json.palette).toEqual(DEFAULT_STATE.palette);
  });

  it('recovers from invalid payloads', () => {
    expect(deserializeState(null)).toEqual({
      success: false,
      error: 'Invalid data format: expected colorblind palette generator state object',
    });
    expect(deserializeState('string').success).toBe(false);
    expect(deserializeState([1, 2]).success).toBe(false);

    const repaired = deserializeState({ nope: true });
    expect(repaired.success).toBe(true);
    if (repaired.success) {
      expect(repaired.data).toEqual(DEFAULT_STATE);
    }
  });

  it('repairs partial and malformed fields', () => {
    const repaired = deserializeState({
      palette: ['#ff0000', 'nope', '#00FF00'],
      enabledTypes: ['bogus'],
      minSeparation: 9999,
      baseHue: -50,
      history: [{ text: 'x' }, 'junk', { text: 'ok', createdAt: '2026-01-01T00:00:00Z' }],
    });
    expect(repaired.success).toBe(true);
    if (repaired.success) {
      expect(repaired.data.palette).toEqual(['#FF0000', '#00FF00']);
      expect(repaired.data.enabledTypes).toEqual(DEFAULT_STATE.enabledTypes);
      expect(repaired.data.minSeparation).toBe(100); // clamped
      expect(repaired.data.baseHue).toBe(0); // clamped
      expect(repaired.data.history).toEqual([{ text: 'ok', createdAt: '2026-01-01T00:00:00Z' }]);
    }
  });

  it('normalizes 3-digit hex to 6-digit on import', () => {
    const repaired = deserializeState({ palette: ['#f00', '#0f0'] });
    expect(repaired.success).toBe(true);
    if (repaired.success) expect(repaired.data.palette).toEqual(['#FF0000', '#00FF00']);
  });

  it('falls back to the default palette when the palette is empty', () => {
    const repaired = deserializeState({ palette: [] });
    expect(repaired.success).toBe(true);
    if (repaired.success) expect(repaired.data.palette).toEqual(DEFAULT_STATE.palette);
  });

  it('withHistory prepends and caps history', () => {
    const now = new Date('2026-12-03T12:00:00Z');
    let s = DEFAULT_STATE;
    for (let i = 0; i < 25; i += 1) s = withHistory(s, `entry ${i}`, now);
    expect(s.history).toHaveLength(20);
    expect(s.history[0]?.text).toBe('entry 24');
  });
});

describe('hexOr', () => {
  it('accepts hex and rgb strings, normalizes casing', () => {
    expect(hexOr('#ff0000')).toBe('#FF0000');
    expect(hexOr('rgb(255, 0, 0)')).toBe('#FF0000');
    expect(hexOr('#f00')).toBe('#FF0000');
  });
  it('rejects anything else', () => {
    expect(hexOr(null)).toBeNull();
    expect(hexOr(42)).toBeNull();
    expect(hexOr('red')).toBeNull();
  });
});

describe('summaryText', () => {
  it('describes sub-minimum palettes', () => {
    const s = state({ palette: ['#FF0000'] });
    expect(summaryText(s)).toContain('add one more');
  });
  it('reports pass and fail states', () => {
    const safe = state({ palette: ['#FFFFFF', '#000000'] });
    expect(summaryText(safe)).toContain('Safe');
    const risky = state({ palette: ['#FF0000', '#E60000'] });
    expect(summaryText(risky)).toContain('At risk');
  });
});

describe('PRESETS sanity', () => {
  it('all preset colors parse', () => {
    for (const preset of PRESETS) {
      for (const hex of preset.colors) {
        expect(parseColor(hex), `${preset.label}: ${hex}`).not.toBeNull();
      }
    }
  });
});

describe('colorblindSafePaletteTool contract', () => {
  it('exposes id/name/version from config', () => {
    expect(colorblindSafePaletteTool.id).toBe('colorblind-safe-palette-generator');
    expect(colorblindSafePaletteTool.serialize(DEFAULT_STATE)).toContain('"palette"');
  });

  it('registers 4 canvas exporters', () => {
    const exporters = colorblindSafePaletteTool.exporters ?? [];
    expect(exporters.map((e) => e.format)).toEqual(['png', 'jpeg', 'webp', 'pdf']);
  });

  it('rgbDistance is a true metric-ish distance', () => {
    const a: Rgb = { r: 0, g: 0, b: 0 };
    const b: Rgb = { r: 3, g: 4, b: 0 };
    expect(rgbDistance(a, b)).toBe(5);
    expect(rgbDistance(a, a)).toBe(0);
  });
});
