'use client';
import { useState } from 'react';
import { api } from '../../lib/api';
import { ukDateTime } from '../../lib/format';
import type { AuditEntry, Run } from '../../lib/types';

const readable = (action: string) => action.charAt(0) + action.slice(1).toLowerCase().replaceAll('_', ' ');

/** {"resultIds":[1,2],"searched":true} becomes "resultIds: 1, 2 · searched: true". */
const describe = (detail: string) =>
  Object.entries(JSON.parse(detail))
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') || 'none' : value}`)
    .join(' · ');

export default function AuditLog({ run }: { run: Run }) {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const toggle = () => run(async () => setEntries(entries ? null : await api<AuditEntry[]>('/audit')));

  return (
    <>
      <button onClick={toggle}>{entries ? 'Hide audit log' : 'Show audit log'}</button>
      {entries && (
        <table>
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead>
          <tbody>
            {entries.map((a) => (
              <tr key={a.id}><td>{ukDateTime(a.at)}</td><td>{a.username}</td><td>{readable(a.action)}</td><td className="note">{describe(a.detail)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
