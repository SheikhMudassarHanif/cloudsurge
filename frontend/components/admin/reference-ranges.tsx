import type { LabOptions } from '../../lib/types';

const range = ({ low, high }: { low: number | null; high: number | null }) => `${low ?? '–'} to ${high ?? '–'}`;

export default function ReferenceRanges({ tests }: { tests: LabOptions['tests'] }) {
  return (
    <details>
      <summary>Reference ranges (read-only)</summary>
      <table>
        <thead><tr><th>Code</th><th>Test</th><th>Unit</th><th>Normal</th><th>Critical at or beyond</th></tr></thead>
        <tbody>
          {tests.map((t) => (
            <tr key={t.test_code}><td>{t.test_code}</td><td>{t.test_name}</td><td>{t.unit}</td><td>{range(t.normal)}</td><td>{range(t.critical)}</td></tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
