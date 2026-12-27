'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { ImportSummary, ReviewRow, Run } from '../../lib/types';
import ReviewTable from '../shared/review-table';
import ResolveRow from './resolve-row';

export default function LabView({ run }: { run: Run }) {
  const [imports, setImports] = useState<ImportSummary[]>([]);
  const [review, setReview] = useState<ReviewRow[]>([]);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setImports(await api<ImportSummary[]>('/imports'));
    setReview(await api<ReviewRow[]>('/imports/review-list'));
  }, []);
  useEffect(() => { void run(load); }, [run, load]);

  const comment = async (id: number, body: string) => {
    let saved = false;
    await run(async () => {
      await api(`/imports/rows/${id}/comments`, { body });
      saved = true;
      await load();
    });
    return saved;
  };

  return (
    <>
      <h2>Upload a lab file</h2>
      <form
        className="toolbar card"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          setMessage('');
          void run(async () => {
            const s = await api<ImportSummary>('/imports', new FormData(form));
            setMessage(s.error
              ? `File rejected, nothing imported: ${s.error}`
              : `${s.total} rows: ${s.imported} imported, ${s.held} held for review, ${s.duplicates} duplicates`);
            form.reset();
            await load();
          });
        }}
      >
        <input type="file" name="file" accept=".csv,.json" required />
        <button className="primary">Upload</button>
      </form>
      <p role="status"><strong>{message}</strong></p>

      <h2>Imports</h2>
      <table>
        <thead><tr><th>File</th><th>When</th><th>By</th><th>Rows</th><th>Imported</th><th>Held</th><th>Duplicates</th><th>Error</th></tr></thead>
        <tbody>
          {imports.map((i) => (
            <tr key={i.id}>
              <td>{i.fileName}</td><td>{new Date(i.at).toLocaleString('en-GB')}</td><td>{i.uploadedBy}</td>
              <td>{i.total}</td><td>{i.imported}</td><td>{i.held}</td><td>{i.duplicates}</td><td className="error">{i.error}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Review list ({review.length})</h2>
      <ReviewTable
        rows={review}
        onComment={comment}
        actions={(row) => row.outcome === 'held' && <ResolveRow row={row} run={run} onDone={load} />}
      />
    </>
  );
}
