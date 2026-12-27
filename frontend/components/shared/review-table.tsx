import type { ReviewRow } from '../../lib/types';
import Comments from './comments';

const LABELS = {
  nhsNumber: 'NHS number', givenName: 'Given name', familyName: 'Family name', birthDate: 'Born',
  testCode: 'Test', value: 'Result', unit: 'Unit', collected: 'Collected',
};

type Props = {
  rows: ReviewRow[];
  actions?: (row: ReviewRow) => React.ReactNode;
  onComment?: (id: number, body: string) => Promise<boolean>;
};

/** One card per held record: who and what first, then why, then what can be done. */
export default function ReviewTable({ rows, actions, onComment }: Props) {
  if (!rows.length) return <div className="empty">Nothing to review.</div>;

  return (
    <div className="records">
      {rows.map((r) => {
        const s = r.source;
        const patient = [s.givenName, s.familyName].filter(Boolean).join(' ');
        const result = [s.testName || s.testCode, s.value, s.unit].filter(Boolean).join(' ');
        const fields = Object.entries(LABELS).filter(([key]) => s[key]);

        return (
          <article key={r.id} className={`record ${r.possibleFlag ?? ''}`}>
            <header>
              <span className="badge">{r.outcome === 'duplicate' ? 'duplicate' : r.possibleFlag ?? 'severity unknown'}</span>
              <strong>{patient || 'Patient not readable'}</strong>
              <span>{result}</span>
              <span className="note source">{r.fileName}, row {r.position} · ID {r.sourceId || 'none'}</span>
            </header>

            {r.reasons.map((x) => <p className="reason" key={x}>{x}</p>)}
            {r.related.map((x) => <p className="warn" key={x}>{x}</p>)}
            {r.severityReason && <p className="note">{r.severityReason}</p>}

            <details>
              <summary>Record as received</summary>
              {fields.length
                ? <dl>{fields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{s[key]}</dd></div>)}</dl>
                : <p className="note">{Array.isArray(r.raw) ? r.raw.join(' | ') : 'No fields could be read'}</p>}
            </details>

            <footer>
              {actions?.(r)}
              {onComment
                ? <Comments comments={r.comments} onAdd={(body) => onComment(r.id, body)} />
                : r.comments.map((c) => <div key={c.id}>{c.body}<div className="note">{c.author}</div></div>)}
            </footer>
          </article>
        );
      })}
    </div>
  );
}
