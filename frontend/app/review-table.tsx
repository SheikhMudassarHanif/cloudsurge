export type ReviewRow = {
  id: number; fileName: string; lab: string | null; position: number; outcome: string;
  sourceId: string; reasons: string[]; possibleFlag: string | null; raw: unknown;
};

export default function ReviewTable({ rows }: { rows: ReviewRow[] }) {
  return (
    <table>
      <thead>
        <tr><th>File / row</th><th>Record ID</th><th>Status</th><th>Why it was not imported</th><th>Possible severity</th><th>As received</th></tr>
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
          </tr>
        ))}
      </tbody>
    </table>
  );
}
