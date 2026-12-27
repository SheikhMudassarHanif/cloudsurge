import type { Result } from '../../lib/types';

export default function Stats({ results, held }: { results: Result[]; held: number }) {
  const waiting = (flag: string) => results.filter((r) => r.flag === flag && (!r.reviewedAt || r.disputed)).length;

  return (
    <div className="stats">
      <div className="stat critical"><strong>{waiting('critical')}</strong>Critical awaiting review</div>
      <div className="stat abnormal"><strong>{waiting('abnormal')}</strong>Abnormal awaiting review</div>
      <div className="stat"><strong>{results.length}</strong>Imported results</div>
      <div className="stat"><strong>{held}</strong>Held, not imported</div>
    </div>
  );
}
