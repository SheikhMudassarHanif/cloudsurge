'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import type { Result, ReviewRow, Run } from '../../lib/types';
import ReviewTable from '../shared/review-table';
import AuditLog from './audit-log';
import ResultsTable from './results-table';
import Stats from './stats';

export default function DoctorView({ run }: { run: Run }) {
  const [results, setResults] = useState<Result[] | null>(null);
  const [held, setHeld] = useState<ReviewRow[]>([]);
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [filtered, setFiltered] = useState(false);
  const patient = useRef<HTMLInputElement>(null);

  const load = useCallback(
    () => run(async () => {
      setResults(null); // never leave the previous filter's rows on screen
      const term = patient.current?.value.trim() ?? '';
      setFiltered(criticalOnly || !!term);
      setResults(await api<Result[]>('/results/search', { criticalOnly, patient: term }));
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

  // updates the one row in place, so the list does not reload under the doctor
  const comment = async (id: number, body: string) => {
    let saved = false;
    await run(async () => {
      await api(`/results/${id}/comments`, { body });
      saved = true;
      const fresh = await api<Result[]>('/results/search', { criticalOnly, patient: patient.current?.value.trim() ?? '' });
      setResults(fresh);
    });
    return saved;
  };

  const critical = held.filter((h) => h.possibleFlag === 'critical').length;

  return (
    <>
      {results && !filtered && <Stats results={results} held={held.length} />}

      {held.length > 0 && (
        <details className="alert">
          <summary>
            {held.length} records could not be imported and are NOT in the list below ({critical} possibly critical)
          </summary>
          <ReviewTable rows={held} />
        </details>
      )}

      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); void load(); }}>
        <input ref={patient} placeholder="Patient name or NHS number" />
        <button className="primary">Search</button>
        <label className="check">
          <input type="checkbox" checked={criticalOnly} onChange={(e) => setCriticalOnly(e.target.checked)} />
          Critical only
        </label>
      </form>

      {results === null ? <p>Loading…</p> : results.length === 0 ? (
        <div className="empty">
          {filtered ? 'No results match this filter.' : 'No results yet. Lab Staff need to upload the lab files first.'}
        </div>
      ) : (
        <ResultsTable results={results} onReview={review} onComment={comment} />
      )}

      <AuditLog run={run} />
    </>
  );
}
