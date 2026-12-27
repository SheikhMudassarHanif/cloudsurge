'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import type { Result, ReviewRow, Run } from '../../lib/types';
import ReviewTable from '../shared/review-table';
import AuditLog from './audit-log';
import ResultsTable from './results-table';

export default function DoctorView({ run }: { run: Run }) {
  const [results, setResults] = useState<Result[] | null>(null);
  const [held, setHeld] = useState<ReviewRow[]>([]);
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

  const review = (id: number) =>
    run(async () => {
      await api(`/results/${id}/review`, undefined, 'POST');
      await load();
    });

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
        <ResultsTable results={results} onReview={review} />
      )}

      <AuditLog run={run} />
    </>
  );
}
