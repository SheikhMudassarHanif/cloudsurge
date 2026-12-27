import { parse } from 'csv-parse/sync';
import type { Column, LabConfig } from '../lab-config';
import type { SourceRow } from '../types';

export class FileRejected extends Error {}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Reads "a.b.c" from parsed JSON, own properties only. */
const at = (source: any, path: string): unknown =>
  path.split('.').reduce<any>((value, key) => (value && Object.hasOwn(value, key) ? value[key] : undefined), source);

function splitName(full: string): [string, string] {
  if (full.includes(',')) {
    const [family, ...given] = full.split(',');
    return [given.join(' ').trim(), family.trim()];
  }
  const parts = full.trim().split(/\s+/);
  return [parts.slice(0, -1).join(' '), parts.at(-1) ?? ''];
}

function toRow(lab: LabConfig, position: number, read: (column: string) => unknown, raw: unknown): SourceRow {
  const field = (name: Column) => text(lab.columns[name] ? read(lab.columns[name]!) : '');
  const [givenName, familyName] = lab.columns.fullName
    ? splitName(field('fullName'))
    : [field('givenName'), field('familyName')];
  return {
    lab: lab.code, position, givenName, familyName, raw,
    sourceId: field('sourceId'), nhsNumber: field('nhsNumber'), birthDate: field('birthDate'),
    testCode: field('testCode'), testName: field('testName'), value: field('value'),
    unit: field('unit'), collected: field('collected'), labFlag: field('labFlag'),
  };
}

/** Detects the lab from the file's structure and maps every row. No row is filtered out here. */
export function parseFile(buffer: Buffer, labs: LabConfig[]): { lab: LabConfig; rows: SourceRow[] } {
  let content: string;
  try {
    // fatal: a wrongly encoded file must not quietly corrupt names like "Zoë"
    content = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new FileRejected('File is not valid UTF-8');
  }
  content = content.replace(/^\uFEFF/, '');
  return content.trimStart().startsWith('{') ? parseJson(content, labs) : parseCsv(content, labs);
}

/** A file that fits two configurations is rejected rather than guessed. */
function only(matches: LabConfig[]): LabConfig {
  if (!matches.length) throw new FileRejected('Unknown file layout: it matches no configured lab');
  if (matches.length > 1) throw new FileRejected('File matches more than one lab configuration');
  return matches[0];
}

function parseCsv(content: string, labs: LabConfig[]) {
  let records: string[][];
  try {
    records = parse(content, { skip_empty_lines: true, relax_column_count: true });
  } catch {
    throw new FileRejected('CSV could not be parsed');
  }
  const header = records[0] ?? [];
  const lab = only(labs.filter((l) => l.format === 'csv' && JSON.stringify(l.csvHeader) === JSON.stringify(header)));

  const rows = records.slice(1).map((cells, i) => {
    const badShape = cells.length !== header.length; // shifted columns are never interpreted
    const row = toRow(lab, i + 1, (column) => (badShape ? '' : cells[header.indexOf(column)]), cells);
    if (!badShape) return row;
    return {
      ...row,
      sourceId: cells[0] ?? '',
      shapeError: `Row has ${cells.length} columns, expected ${header.length} (likely an unquoted comma); fields not interpreted`,
    };
  });
  return { lab, rows };
}

function parseJson(content: string, labs: LabConfig[]) {
  let doc: any;
  try {
    doc = JSON.parse(content);
  } catch {
    throw new FileRejected('File is not valid JSON');
  }
  const lab = only(labs.filter((l) => l.json && text(at(doc, l.json.matchPath)) === l.json.matchValue));
  const { recordsPath, itemsPath } = lab.json!;
  const records = at(doc, recordsPath);
  if (!Array.isArray(records)) throw new FileRejected(`"${recordsPath}" is not a list`);

  const rows: SourceRow[] = [];
  for (const record of records) {
    const items = at(record, itemsPath);
    // A record with no results still produces one row, so it shows up in the review list
    for (const item of Array.isArray(items) && items.length ? items : [null]) {
      // a field path is looked up on the result first, then on the record around it
      const read = (path: string) => at(item, path) ?? at(record, path);
      const raw = { ...record, [itemsPath]: undefined, result: item };
      rows.push(toRow(lab, rows.length + 1, read, raw));
    }
  }
  return { lab, rows };
}
