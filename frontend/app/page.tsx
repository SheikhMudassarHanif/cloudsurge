'use client';
import { useCallback, useEffect, useState } from 'react';
import DoctorView from '../components/doctor/doctor-view';
import LabView from '../components/lab/lab-view';
import LoginForm from '../components/shared/login-form';
import { api, SignedOut } from '../lib/api';
import type { Run, User } from '../lib/types';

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

  if (!user) return <LoginForm run={run} error={error} onSignedIn={setUser} />;

  return (
    <>
      <header className="topbar">
        <h1>Lab Results Portal</h1>
        <div>
          {user.name} · {user.role === 'DOCTOR' ? 'Doctor' : 'Lab Staff'}
          <button onClick={() => run(async () => { await api('/auth/logout', undefined, 'POST'); setUser(null); })}>Sign out</button>
        </div>
      </header>
      <main className="page">
        <p className="error" role="alert">{error}</p>
        {user.role === 'DOCTOR' ? <DoctorView run={run} /> : <LabView run={run} />}
      </main>
    </>
  );
}
