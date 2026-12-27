import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Limits { low: number | null; high: number | null }
export interface TestRef {
  test_code: string;
  test_name: string;
  unit: string;
  normal: Limits;
  critical: Limits;
}

const file = join(process.cwd(), 'config', 'reference_ranges.json');
const tests: TestRef[] = JSON.parse(readFileSync(file, 'utf8')).tests;
export const REFERENCE = new Map(tests.map((t) => [t.test_code, t]));

/** Names the labs use for each test. Anything not listed is held for review, never guessed. */
const ALIASES: Record<string, string> = {
  'GLU': 'GLU', 'GLUCOSE': 'GLU', 'GLUCOSE (FASTING)': 'GLU',
  'K': 'K', 'K+': 'K', 'POTASSIUM': 'K',
  'NA': 'NA', 'NA+': 'NA', 'SODIUM': 'NA',
  'CREA': 'CREA', 'CREAT': 'CREA', 'CREATININE': 'CREA',
  'HGB': 'HGB', 'HAEMOGLOBIN': 'HGB',
  'WBC': 'WBC', 'WHITE CELL COUNT': 'WBC', 'WHITE BLOOD CELL COUNT': 'WBC',
  'PLT': 'PLT', 'PLATELETS': 'PLT', 'PLATELET COUNT': 'PLT',
  'TSH': 'TSH', 'THYROID STIMULATING HORMONE': 'TSH',
  'CRP': 'CRP', 'C-REACTIVE PROTEIN': 'CRP',
  'HBA1C': 'HBA1C',
};
export const testCodeFor = (name: string): string | undefined => ALIASES[name.trim().toUpperCase()];

/** Multipliers into the canonical unit. Explicit per test: a unit is never assumed. */
const CONVERSIONS: Record<string, Record<string, number>> = {
  GLU: { 'mmol/l': 1, 'mg/dl': 1 / 18.016 },
  K: { 'mmol/l': 1, 'meq/l': 1 },
  NA: { 'mmol/l': 1, 'meq/l': 1 },
  CREA: { 'umol/l': 1, 'mg/dl': 88.4 },
  HGB: { 'g/l': 1, 'g/dl': 10 },
  WBC: { '10^9/l': 1, 'k/ul': 1 },
  PLT: { '10^9/l': 1, 'k/ul': 1 },
  TSH: { 'miu/l': 1, 'uiu/ml': 1 },
  CRP: { 'mg/l': 1, 'mg/dl': 10 },
  HBA1C: { 'mmol/mol': 1 },
};
/** NFKC turns the micro sign into Greek mu; both become a plain "u". */
export const unitKey = (unit: string) => unit.normalize('NFKC').replace(/\u03bc/g, 'u').trim().toLowerCase();
export const isKnownUnit = (unit: string) => Object.values(CONVERSIONS).some((units) => Object.hasOwn(units, unitKey(unit)));
export const SUPPORTED_UNITS = [...new Set(Object.values(CONVERSIONS).flatMap((units) => Object.keys(units)))];
export const conversionFactor = (testCode: string, unit: string): number | undefined => CONVERSIONS[testCode]?.[unitKey(unit)];

/** Outside these, a value is more likely a unit or typing error than a real result. */
export const PLAUSIBLE: Record<string, [number, number]> = {
  GLU: [0.5, 100], K: [1, 12], NA: [90, 200], CREA: [10, 3000], HGB: [25, 250],
  WBC: [0.01, 500], PLT: [1, 3000], TSH: [0, 500], CRP: [0, 700], HBA1C: [10, 200],
};
