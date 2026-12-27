export type Role = 'DOCTOR' | 'LAB_STAFF' | 'ADMIN';
export type User = { name: string; role: Role };

/** Runs an API action and shows any failure; a failed load must never look like "no results". */
export type Run = (action: () => Promise<void>) => Promise<void>;

export type Comment = { id: number; author: string; at: string; body: string };

export type ReviewRow = {
  comments: Comment[];
  id: number; fileName: string; lab: string | null; position: number; outcome: string;
  sourceId: string; reasons: string[]; possibleFlag: string | null; raw: unknown;
  source: Record<string, string>; knownName: string | null; knownBirthDate: string | null; severityReason: string; related: string[];
};

export type Result = {
  comments: Comment[];
  id: number; lab: string; patientName: string; nhsNumber: string; birthDate: string; testName: string;
  comparator: string; value: number; unit: string; collectedAt: string; flag: string; notes: string[]; range: string;
  identityConflict: number; hasHeld: number; disputed: number; reviewedBy: string | null; reviewedAt: string | null;
};

export type ImportSummary = {
  id: number; fileName: string; at: string; uploadedBy: string; total: number;
  imported: number; held: number; duplicates: number; error: string | null;
};

export type AuditEntry = { id: number; at: string; username: string; action: string; detail: string };

export type LabConfig = {
  code: string; name: string; format: 'csv' | 'json'; dateOrder: 'DMY' | 'MDY' | 'ISO'; fastingGlucose: boolean;
  columns: Record<string, string>; csvHeader?: string[];
  json?: { matchPath: string; matchValue: string; recordsPath: string; itemsPath: string };
  testAliases: Record<string, string>; unitAliases: Record<string, string>;
};
export type LabVersion = { version: number; publishedBy?: string; publishedAt?: string; config: LabConfig };
export type LabOptions = {
  columns: string[]; units: string[];
  tests: { test_code: string; test_name: string; unit: string; normal: Limits; critical: Limits }[];
};
type Limits = { low: number | null; high: number | null };
export type Preview = {
  total: number; imported: number; held: number; duplicates: number; error: string | null;
  rows: (Pick<Result, 'patientName' | 'birthDate' | 'testName' | 'comparator' | 'value' | 'unit' | 'collectedAt' | 'flag'> & { sourceId: string })[];
  problems: ReviewRow[];
};
