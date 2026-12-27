import { ukDate } from '../../lib/format';
import type { Preview } from '../../lib/types';
import ReviewTable from '../shared/review-table';

export default function PreviewResult({ preview }: { preview: Preview }) {
  if (preview.error) return <p className="error">Sample rejected: {preview.error}</p>;
  return (
    <>
      <h3>Test result (nothing saved)</h3>
      <p><strong>{preview.total} rows: {preview.imported} would import, {preview.held} held, {preview.duplicates} duplicates</strong></p>
      <p className="warn">Check names, dates and units against the sample file before publishing.</p>
      <table>
        <thead><tr><th>ID</th><th>Patient</th><th>Born</th><th>Test</th><th>Result</th><th>Collected</th><th>Flag</th></tr></thead>
        <tbody>
          {preview.rows.map((r) => (
            <tr key={r.sourceId} className={r.flag}>
              <td>{r.sourceId}</td><td>{r.patientName}</td><td>{ukDate(r.birthDate)}</td><td>{r.testName}</td>
              <td>{r.comparator}{r.value} {r.unit}</td><td>{ukDate(r.collectedAt)}</td><td><span className="badge">{r.flag}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      {preview.problems.length > 0 && <ReviewTable rows={preview.problems} />}
    </>
  );
}
