'use client';
import { useCallback, useEffect, useState } from 'react';
import AdminView from '../components/admin/admin-view';
import DoctorView from '../components/doctor/doctor-view';
import LabView from '../components/lab/lab-view';
import LoginForm from '../components/shared/login-form';
import { api, SignedOut } from '../lib/api';
import type { Run, User } from '../lib/types';

const ROLE_NAMES = { DOCTOR: 'Doctor', LAB_STAFF: 'Lab Staff', ADMIN: 'Admin' };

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
          {user.name} · {ROLE_NAMES[user.role]}
          <button onClick={() => run(async () => { await api('/auth/logout', undefined, 'POST'); setUser(null); })}>Sign out</button>
        </div>
      </header>
      <main className="page">
        <p className="error" role="alert">{error}</p>
        {user.role === 'DOCTOR' && <DoctorView run={run} />}
        {user.role === 'LAB_STAFF' && <LabView run={run} />}
        {user.role === 'ADMIN' && <AdminView run={run} />}
      </main>
    </>
  );
}
