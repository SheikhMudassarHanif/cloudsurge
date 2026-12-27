import { parseValue } from './fields';
import { conversionFactor, REFERENCE, testCodeFor, type Limits } from './reference';

const normalText = ({ low, high }: Limits) => (low === null ? `up to ${high}` : `${low} to ${high}`);
const criticalText = ({ low, high }: Limits) =>
  [low === null ? '' : `${low} or lower`, high === null ? '' : `${high} or higher`].filter(Boolean).join(', or ');

/** The limits behind a flag, in words. */
export function rangeText(testCode: string): string {
  const ref = REFERENCE.get(testCode);
  if (!ref) return '';
  const critical = criticalText(ref.critical);
  return `Normal ${normalText(ref.normal)} ${ref.unit}${critical ? `; critical ${critical}` : ''}`;
}

/** Explains the possible severity of a held record, when its value and unit can be read. */
export function explainHeld(testName: string, value: string, unit: string): string {
  const code = testCodeFor(testName);
  const parsed = parseValue(value);
  const factor = code ? conversionFactor(code, unit) : undefined;
  if (!code || !parsed || factor === undefined) return '';
  const converted = Math.round(parsed.value * factor * 1000) / 1000;
  return `${REFERENCE.get(code)!.test_name} ${parsed.comparator}${converted} ${REFERENCE.get(code)!.unit}. ${rangeText(code)}`;
}
