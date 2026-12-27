import { api } from '../../lib/api';
import type { Run, User } from '../../lib/types';

export default function LoginForm({ run, error, onSignedIn }: { run: Run; error: string; onSignedIn: (user: User) => void }) {
  return (
    <form
      className="login"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void run(async () => onSignedIn(await api<User>('/auth/login', { username: f.get('username'), password: f.get('password') })));
      }}
    >
      <h1>Lab Results Portal</h1>
      <input name="username" placeholder="Username" autoComplete="username" required />
      <input name="password" type="password" placeholder="Password" autoComplete="current-password" required />
      <button className="primary">Sign in</button>
      <p className="error" role="alert">{error}</p>
    </form>
  );
}
