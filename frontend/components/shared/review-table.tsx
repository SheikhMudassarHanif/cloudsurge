import type { ReviewRow } from '../../lib/types';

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
            <td>{r.reasons.map((x) => <div key={x}>{x}</div>)}</td>
            <td><span className="badge">{r.possibleFlag ?? 'unknown'}</span></td>
            <td><details><summary>show</summary><code className="note">{JSON.stringify(r.raw)}</code></details></td>
            {actions && <td>{actions(r)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
