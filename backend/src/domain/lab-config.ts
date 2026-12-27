import type { DateOrder } from './validation/fields';
import { isKnownUnit, REFERENCE, testCodeFor, unitKey } from './validation/reference';

/** Everything that differs between labs. Data only: no code is ever stored or run. */
export interface LabConfig {
  code: string;
  name: string;
  format: 'csv' | 'json';
  dateOrder: DateOrder;
  fastingGlucose: boolean; // false adds a note that fasting status was not stated
  columns: Partial<Record<Column, string>>; // our field -> their column name (CSV) or path (JSON)
  csvHeader?: string[]; // exact header line, used to recognise the file
  json?: { matchPath: string; matchValue: string; recordsPath: string; itemsPath: string };
  testAliases: Record<string, string>; // their test name -> our test code
  unitAliases: Record<string, string>; // their spelling -> a unit we already convert
}

const REQUIRED = ['sourceId', 'nhsNumber', 'birthDate', 'testCode', 'value', 'unit', 'collected'] as const;
const OPTIONAL = ['fullName', 'givenName', 'familyName', 'testName', 'labFlag'] as const;
export const COLUMNS = [...REQUIRED, ...OPTIONAL];
export type Column = (typeof COLUMNS)[number];

export class InvalidLabConfig extends Error {}

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new InvalidLabConfig(message);
}
const text = (v: unknown, label: string): string => {
  check(typeof v === 'string' && v.trim() && v.length <= 100, `${label} is required (up to 100 characters)`);
  return v.trim();
};
const entries = (v: unknown) => Object.entries(v && typeof v === 'object' ? v : {});

/** Validates untrusted input and returns a clean copy containing only known fields. */
export function parseLabConfig(input: any): LabConfig {
  check(input && typeof input === 'object', 'Missing lab configuration');
  const code = text(input.code, 'Lab code').toUpperCase();
  check(/^[A-Z0-9]{1,8}$/.test(code), 'Lab code must be 1 to 8 letters or digits');
  check(input.format === 'csv' || input.format === 'json', 'Format must be csv or json');
  check(['DMY', 'MDY', 'ISO'].includes(input.dateOrder), 'Choose a date order');

  const columns: LabConfig['columns'] = {};
  for (const column of COLUMNS) if (input.columns?.[column]) columns[column] = text(input.columns[column], column);
  for (const column of REQUIRED) check(columns[column], `Map a column for ${column}`);
  check(columns.fullName || (columns.givenName && columns.familyName), 'Map a full name, or both given and family name');

  const config: LabConfig = {
    code, name: text(input.name, 'Lab name'), format: input.format, dateOrder: input.dateOrder,
    fastingGlucose: input.fastingGlucose === true, columns, testAliases: {}, unitAliases: {},
  };

  if (config.format === 'csv') {
    check(Array.isArray(input.csvHeader) && input.csvHeader.length <= 100, 'CSV header is required');
    config.csvHeader = input.csvHeader.map((h: unknown) => text(h, 'Header column'));
    check(new Set(config.csvHeader).size === config.csvHeader!.length, 'Header columns must be unique');
    for (const column of Object.values(columns))
      check(config.csvHeader!.includes(column), `"${column}" is not in the CSV header`);
  } else {
    config.json = {
      matchPath: text(input.json?.matchPath, 'Identifying field'),
      matchValue: text(input.json?.matchValue, 'Identifying value'),
      recordsPath: text(input.json?.recordsPath, 'Records path'),
      itemsPath: text(input.json?.itemsPath, 'Results path'),
    };
  }

  // An alias may only ADD a spelling. Redefining a known one could silently change results.
  for (const [name, target] of entries(input.testAliases)) {
    check(!testCodeFor(name), `"${name}" is already a known test name`);
    check(typeof target === 'string' && REFERENCE.has(target), `"${target}" is not a test code in the reference ranges`);
    config.testAliases[name.trim().toUpperCase()] = target;
  }
  for (const [name, target] of entries(input.unitAliases)) {
    check(!isKnownUnit(name), `"${name}" is already a known unit`);
    check(typeof target === 'string' && isKnownUnit(target), `"${target}" is not a supported unit`);
    config.unitAliases[unitKey(name)] = unitKey(target);
  }
  return config;
}
