import { parse } from 'csv-parse/sync';
import { Lab, SourceRow } from '../types';

export class FileRejected extends Error {}

const A_HEADER = 'result_id,nhs_number,patient_name,date_of_birth,test_code,test_name,result,unit,collected_date';
const C_HEADER = 'Accession No,Patient,DOB,NHS No,Analyte,Value,Units,Collected';

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));

function splitName(full: string): [string, string] {
  if (full.includes(',')) {
    const [family, ...given] = full.split(',');
    return [given.join(' ').trim(), family.trim()];
  }
  const parts = full.trim().split(/\s+/);
  return [parts.slice(0, -1).join(' '), parts.at(-1) ?? ''];
}

/** Detects the lab from the file's structure and maps every row. No row is filtered out here. */
export function parseFile(buffer: Buffer): { lab: Lab; rows: SourceRow[] } {
  let content: string;
  try {
    // fatal: a wrongly encoded file must not quietly corrupt names like "Zoë"
    content = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new FileRejected('File is not valid UTF-8');
  }
  content = content.replace(/^\uFEFF/, '');
  if (content.trimStart().startsWith('{')) return { lab: 'B', rows: parseLabB(content) };

  let records: string[][];
  try {
    records = parse(content, { skip_empty_lines: true, relax_column_count: true });
  } catch {
    throw new FileRejected('CSV could not be parsed');
  }
  const header = records[0]?.join(',');
  const lab = header === A_HEADER ? 'A' : header === C_HEADER ? 'C' : null;
  if (!lab) throw new FileRejected('Unknown file layout: the header matches no configured lab');

  const rows = records.slice(1).map((cells, i): SourceRow => {
    const badShape = cells.length !== records[0].length;
    const c = badShape ? [] : cells; // shifted columns are never interpreted
    const shapeError = badShape
      ? `Row has ${cells.length} columns, expected ${records[0].length} (likely an unquoted comma); fields not interpreted`
      : undefined;
    const base = { lab, position: i + 1, labFlag: '', raw: cells, shapeError } as const;
    if (lab === 'A') {
      const [givenName, familyName] = splitName(c[2] ?? '');
      return {
        ...base, sourceId: cells[0] ?? '', nhsNumber: c[1] ?? '', givenName, familyName,
        birthDate: c[3] ?? '', testCode: c[4] ?? '', testName: c[5] ?? '', value: c[6] ?? '',
        unit: c[7] ?? '', collected: c[8] ?? '',
      };
    }
    const [givenName, familyName] = splitName(c[1] ?? '');
    return {
      ...base, sourceId: cells[0] ?? '', givenName, familyName, birthDate: c[2] ?? '',
      nhsNumber: c[3] ?? '', testCode: c[4] ?? '', testName: '', value: c[5] ?? '',
      unit: c[6] ?? '', collected: c[7] ?? '',
    };
  });
  return { lab, rows };
}

function parseLabB(content: string): SourceRow[] {
  let doc: any;
  try {
    doc = JSON.parse(content);
  } catch {
    throw new FileRejected('File is not valid JSON');
  }
  if (doc?.laboratory !== 'Lab B' || !Array.isArray(doc.reports)) throw new FileRejected('Not a Lab B export');
  const rows: SourceRow[] = [];
  for (const report of doc.reports) {
    // A report with no observations still produces one row, so it shows up in the review list
    const observations = Array.isArray(report?.observations) && report.observations.length ? report.observations : [null];
    for (const o of observations) {
      rows.push({
        lab: 'B',
        position: rows.length + 1,
        sourceId: text(o?.observationId),
        nhsNumber: text(report?.patient?.nhsNumber),
        givenName: text(report?.patient?.givenName),
        familyName: text(report?.patient?.familyName),
        birthDate: text(report?.patient?.birthDate),
        testCode: text(o?.test),
        testName: '',
        value: text(o?.value),
        unit: text(o?.units),
        collected: text(report?.collectedAt),
        labFlag: text(o?.labFlag),
        raw: { reportId: report?.reportId, patient: report?.patient, collectedAt: report?.collectedAt, observation: o },
      });
    }
  }
  return rows;
}
