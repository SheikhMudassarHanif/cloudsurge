export type Lab = 'A' | 'B' | 'C';
export type Flag = 'normal' | 'abnormal' | 'critical';

/** One row exactly as a lab sent it, mapped to common field names but not yet trusted. */
export interface SourceRow {
  lab: Lab;
  position: number; // 1-based position in the uploaded file
  sourceId: string;
  nhsNumber: string;
  givenName: string;
  familyName: string;
  birthDate: string;
  testCode: string;
  testName: string;
  value: string;
  unit: string;
  collected: string;
  labFlag: string;
  raw: unknown;
  shapeError?: string;
}

/** A row in the single common format. */
export interface CleanResult {
  lab: Lab;
  sourceId: string;
  nhsNumber: string;
  patientName: string;
  birthDate: string; // YYYY-MM-DD
  testCode: string;
  testName: string;
  comparator: '' | '<' | '<=' | '>' | '>=';
  value: number; // canonical unit
  unit: string;
  originalValue: string;
  originalUnit: string;
  collectedAt: string; // YYYY-MM-DD or ISO timestamp
  flag: Flag;
  labFlag: string;
  notes: string[];
}

export interface Checked {
  result?: CleanResult; // present only when the row is safe to import
  reasons: string[];
  possibleFlag?: Flag; // best-effort severity for a held row, so critical values are not hidden
}
