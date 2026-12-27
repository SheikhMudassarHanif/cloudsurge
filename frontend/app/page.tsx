'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, SignedOut } from './api';
import DoctorView from './doctor';
import LabView from './lab';

export type User = { name: string; role: 'DOCTOR' | 'LAB_STAFF' };
/** Runs an API action and shows any failure; a failed load must never look like "no results". */
export type Run = (action: () => Promise<void>) => Promise<void>;

export default function Page() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<User>('/auth/me').then(setUser).catch(() => setUser(null));
  }, []);

  const run: Run = useCallback(async (action) => {
    setError('');
    try {
      await action();
    } catch (e) {
      if (e instanceof SignedOut) setUser(null); // removes patient data from the screen
      setError((e as Error).message);
    }
  }, []);

  if (!user)
    return (
      <form
        className="login"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void run(async () => setUser(await api<User>('/auth/login', { username: f.get('username'), password: f.get('password') })));
        }}
      >
        <h1>Lab Results Portal</h1>
        <input name="username" placeholder="Username" autoComplete="username" required />
        <input name="password" type="password" placeholder="Password" autoComplete="current-password" required />
        <button>Sign in</button>
        <p className="error" role="alert">{error}</p>
      </form>
    );

  return (
    <main>
      <header>
        <h1>Lab Results Portal</h1>
        <div>
          {user.name} ({user.role === 'DOCTOR' ? 'Doctor' : 'Lab Staff'}){' '}
          <button onClick={() => run(async () => { await api('/auth/logout', undefined, 'POST'); setUser(null); })}>Sign out</button>
        </div>
      </header>
      <p className="error" role="alert">{error}</p>
      {user.role === 'DOCTOR' ? <DoctorView run={run} /> : <LabView run={run} />}
    </main>
  );
}
