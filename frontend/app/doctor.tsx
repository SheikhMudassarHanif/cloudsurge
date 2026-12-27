'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import type { Run } from './page';
import ReviewTable, { ReviewRow } from './review-table';

type Result = {
  id: number; lab: string; patientName: string; nhsNumber: string; birthDate: string; testName: string;
  comparator: string; value: number; unit: string; collectedAt: string; flag: string; notes: string[];
  identityConflict: number; hasHeld: number; disputed: number; reviewedBy: string | null; reviewedAt: string | null;
};
type Audit = { id: number; at: string; username: string; action: string; detail: string };

const ukDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export default function DoctorView({ run }: { run: Run }) {
  const [results, setResults] = useState<Result[] | null>(null);
  const [held, setHeld] = useState<ReviewRow[]>([]);
  const [audit, setAudit] = useState<Audit[] | null>(null);
  const [criticalOnly, setCriticalOnly] = useState(false);
  const patient = useRef<HTMLInputElement>(null);

  const load = useCallback(
    () => run(async () => {
      setResults(null); // never leave the previous filter's rows on screen
      setResults(await api<Result[]>('/results/search', { criticalOnly, patient: patient.current?.value ?? '' }));
    }),
    [run, criticalOnly],
  );
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void run(async () => setHeld(await api<ReviewRow[]>('/held-results'))); }, [run]);

  const critical = held.filter((h) => h.possibleFlag === 'critical').length;

  return (
    <>
      {held.length > 0 && (
        <details className="alert">
          <summary className="warn">
            <p style={{ display: 'inline-block' }}>
              {held.length} records could not be imported and are NOT in the list below ({critical} possibly critical)
            </p>
          </summary>
          <ReviewTable rows={held} />
        </details>
      )}

      <form onSubmit={(e) => { e.preventDefault(); void load(); }}>
        <input ref={patient} placeholder="Patient name or NHS number" />
        <button>Search</button>
        <label>
          <input type="checkbox" checked={criticalOnly} onChange={(e) => setCriticalOnly(e.target.checked)} />
          Critical only
        </label>
      </form>

      {results === null ? <p>Loading…</p> : results.length === 0 ? <p>No matching results.</p> : (
        <table>
          <thead><tr><th>Patient</th><th>Test</th><th>Result</th><th>Flag</th><th>Collected</th><th>Lab</th><th>Review</th></tr></thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.id} className={r.flag}>
                <td>
                  {r.patientName}
                  <div className="note">NHS {r.nhsNumber} · born {ukDate(r.birthDate)}</div>
                  {!!r.identityConflict && <div className="warn">Identity conflict: check patient details</div>}
                  {!!r.hasHeld && <div className="warn">This patient also has held records</div>}
                </td>
                <td>{r.testName}{r.notes.map((n) => <div className="note" key={n}>{n}</div>)}</td>
                <td>
                  {r.comparator}{r.value} {r.unit}
                  {!!r.disputed && <div className="warn">Disputed: the lab later sent a different version</div>}
                </td>
                <td><span className="badge">{r.flag}</span></td>
                <td>{ukDate(r.collectedAt)}</td>
                <td>{r.lab}</td>
                <td>
                  {r.reviewedAt
                    ? `${r.reviewedBy}, ${new Date(r.reviewedAt).toLocaleString('en-GB')}`
                    : <button onClick={() => run(async () => { await api(`/results/${r.id}/review`, undefined, 'POST'); await load(); })}>Mark reviewed</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <button onClick={() => run(async () => setAudit(audit ? null : await api<Audit[]>('/audit')))}>
        {audit ? 'Hide audit log' : 'Show audit log'}
      </button>
      {audit && (
        <table>
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a.id}><td>{new Date(a.at).toLocaleString('en-GB')}</td><td>{a.username}</td><td>{a.action}</td><td className="note">{a.detail}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
