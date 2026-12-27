import { TestRef } from './reference';
import { CleanResult, Flag } from '../types';

export function flagValue(v: number, ref: TestRef): Flag {
  const { normal, critical } = ref;
  if ((critical.low !== null && v <= critical.low) || (critical.high !== null && v >= critical.high)) return 'critical';
  if ((normal.low !== null && v < normal.low) || (normal.high !== null && v > normal.high)) return 'abnormal';
  return 'normal';
}

/**
 * Flags a result such as "<0.1" or ">300". It returns a flag only if every value the
 * expression could stand for gets the same flag; otherwise null (a person must decide).
 */
export function flagResult(value: number, comparator: CleanResult['comparator'], ref: TestRef): Flag | null {
  if (!comparator) return flagValue(value, ref);
  const eps = 1e-9;
  const low = comparator.startsWith('>') ? value + (comparator === '>' ? eps : 0) : 0;
  const high = comparator.startsWith('<') ? value - (comparator === '<' ? eps : 0) : Number.MAX_SAFE_INTEGER;
  const limits = [ref.normal.low, ref.normal.high, ref.critical.low, ref.critical.high].filter(
    (l): l is number => l !== null,
  );
  const probes = [low, high, ...limits.flatMap((l) => [l - eps, l, l + eps]).filter((p) => p > low && p < high)];
  const flags = new Set(probes.map((p) => flagValue(p, ref)));
  return flags.size === 1 ? [...flags][0] : null;
}
