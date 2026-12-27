import { ukDate, ukDateTime } from '../../lib/format';
import type { Result } from '../../lib/types';
import Comments from '../shared/comments';

type Props = {
  results: Result[];
  onReview: (id: number) => void;
  onComment: (id: number, body: string) => Promise<boolean>;
};

export default function ResultsTable({ results, onReview, onComment }: Props) {
  return (
    <table>
      <thead><tr><th>Patient</th><th>Test</th><th>Result</th><th>Flag</th><th>Collected</th><th>Lab</th><th>Comments</th><th>Review</th></tr></thead>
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
              <div className="value">{r.comparator}{r.value} {r.unit}</div>
              {!!r.disputed && <div className="warn">Disputed: the lab later sent a different version</div>}
            </td>
            <td><span className="badge">{r.flag}</span><div className="note">{r.range}</div></td>
            <td>{ukDate(r.collectedAt)}</td>
            <td>{r.lab}</td>
            <td><Comments comments={r.comments} onAdd={(body) => onComment(r.id, body)} /></td>
            <td>
              {r.reviewedAt
                ? <><span className="badge done">Reviewed</span><div className="note">{r.reviewedBy}, {ukDateTime(r.reviewedAt)}</div></>
                : <button className="primary" onClick={() => onReview(r.id)}>Mark reviewed</button>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
