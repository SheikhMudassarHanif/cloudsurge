import type { ReviewRow } from '../../lib/types';

const LABELS = {
  nhsNumber: 'NHS number', givenName: 'Given name', familyName: 'Family name', birthDate: 'Born',
  testCode: 'Test', value: 'Result', unit: 'Unit', collected: 'Collected',
};

/** The record as the lab sent it. A row with shifted columns cannot be labelled, so its cells are listed. */
function Received({ row }: { row: ReviewRow }) {
  const fields = Object.entries(LABELS).filter(([key]) => row.source[key]);
  if (!fields.length) return <span className="note">{Array.isArray(row.raw) ? row.raw.join(' | ') : 'No fields could be read'}</span>;
  return (
    <details>
      <summary>show</summary>
      {fields.map(([key, label]) => <div className="note" key={key}>{label}: {row.source[key]}</div>)}
    </details>
  );
}

type Props = { rows: ReviewRow[]; actions?: (row: ReviewRow) => React.ReactNode };

export default function ReviewTable({ rows, actions }: Props) {
  return (
    <table>
      <thead>
        <tr><th>File / row</th><th>Record ID</th><th>Status</th><th>Why it was not imported</th><th>Possible severity</th><th>As received</th>{actions && <th>Action</th>}</tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className={r.possibleFlag ?? ''}>
            <td>{r.fileName} #{r.position}</td>
            <td>{r.sourceId || '(none)'}</td>
            <td>{r.outcome}</td>
            <td>
              {r.reasons.map((x) => <div key={x}>{x}</div>)}
              {r.related.map((x) => <div className="warn" key={x}>{x}</div>)}
            </td>
            <td>
              <span className="badge">{r.possibleFlag ?? 'unknown'}</span>
              <div className="note">{r.severityReason}</div>
            </td>
            <td><Received row={r} /></td>
            {actions && <td>{actions(r)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
