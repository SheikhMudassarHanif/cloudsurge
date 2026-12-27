'use client';
import { useState } from 'react';
import { api } from '../../lib/api';
import { ukDate } from '../../lib/format';
import type { ReviewRow, Run } from '../../lib/types';

const FIELDS = [
  ['nhsNumber', 'NHS number'], ['givenName', 'Given name'], ['familyName', 'Family name'], ['birthDate', 'Date of birth'],
  ['testCode', 'Test'], ['value', 'Result'], ['unit', 'Unit'], ['collected', 'Collected'],
] as const;

export default function ResolveRow({ row, run, onDone }: { row: ReviewRow; run: Run; onDone: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  if (!open) return <button onClick={() => setOpen(true)}>Resolve</button>;

  // errors are shown beside the form, since the page banner may be off screen
  const send = (action: 'correct' | 'dismiss', form: HTMLFormElement) =>
    run(async () => {
      setError('');
      const { reason, ...changes } = Object.fromEntries(new FormData(form)) as Record<string, string>;
      try {
        await api(`/imports/rows/${row.id}/${action}`, { changes, reason });
      } catch (e) {
        setError((e as Error).message);
        throw e;
      }
      await onDone();
    });

  return (
    <form className="resolve" onSubmit={(e) => { e.preventDefault(); void send('correct', e.currentTarget); }}>
      {row.knownName && <p className="note">On file for this NHS number: {row.knownName}, born {ukDate(row.knownBirthDate!)}</p>}
      {FIELDS.map(([name, label]) => (
        <label key={name}>{label}<input name={name} defaultValue={row.source[name]} /></label>
      ))}
      <label>Reason (required)<input name="reason" /></label>
      <p className="note">Change a field only after confirming it with the lab. If the record is right as it stands, just give a reason. Keep dates in the format the lab sent.</p>
      {error && <p className="warn" role="alert">{error}</p>}
      <button className="primary">Correct and import</button>
      <button type="button" onClick={(e) => void send('dismiss', e.currentTarget.form!)}>Dismiss</button>
      <button type="button" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  );
}
