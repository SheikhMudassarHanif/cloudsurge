'use client';
import { useState } from 'react';
import { api } from '../../lib/api';
import { ukDateTime } from '../../lib/format';
import type { AuditEntry, Run } from '../../lib/types';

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
              <tr key={a.id}><td>{ukDateTime(a.at)}</td><td>{a.username}</td><td>{a.action}</td><td className="note">{a.detail}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
