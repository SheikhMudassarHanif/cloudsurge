export type Role = 'DOCTOR' | 'LAB_STAFF';
export type User = { name: string; role: Role };

/** Runs an API action and shows any failure; a failed load must never look like "no results". */
export type Run = (action: () => Promise<void>) => Promise<void>;

export type ReviewRow = {
  id: number; fileName: string; lab: string | null; position: number; outcome: string;
  sourceId: string; reasons: string[]; possibleFlag: string | null; raw: unknown;
  source: Record<string, string>; knownName: string | null; knownBirthDate: string | null; severityReason: string; related: string[];
};

export type Result = {
  id: number; lab: string; patientName: string; nhsNumber: string; birthDate: string; testName: string;
  comparator: string; value: number; unit: string; collectedAt: string; flag: string; notes: string[]; range: string;
  identityConflict: number; hasHeld: number; disputed: number; reviewedBy: string | null; reviewedAt: string | null;
};

export type ImportSummary = {
  id: number; fileName: string; at: string; uploadedBy: string; total: number;
  imported: number; held: number; duplicates: number; error: string | null;
};

export type AuditEntry = { id: number; at: string; username: string; action: string; detail: string };
