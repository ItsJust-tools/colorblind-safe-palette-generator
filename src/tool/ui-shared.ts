import { CVD_LABELS, CVD_TYPES, type CvdType, type ToolState } from './types';

export const CVD_OPTIONS: { value: CvdType; label: string; hint: string }[] = CVD_TYPES.map(
  (value) => ({ value, label: CVD_LABELS[value].label, hint: CVD_LABELS[value].hint })
);

export function isState(value: unknown): value is ToolState {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<ToolState>;
  return (
    Array.isArray(v.palette) &&
    Array.isArray(v.enabledTypes) &&
    typeof v.minSeparation === 'number' &&
    typeof v.baseHue === 'number' &&
    Array.isArray(v.history)
  );
}
