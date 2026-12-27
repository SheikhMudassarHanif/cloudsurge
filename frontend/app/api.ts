export class SignedOut extends Error {}

export async function api<T = unknown>(path: string, body?: object | FormData, method = body ? 'POST' : 'GET'): Promise<T> {
  const json = body && !(body instanceof FormData);
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'x-requested-with': 'lab-portal', ...(json ? { 'content-type': 'application/json' } : {}) },
    body: json ? JSON.stringify(body) : (body as FormData | undefined),
  });
  if (res.status === 401 && path !== '/auth/login') throw new SignedOut('Your session ended. Please sign in again.');
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message ?? 'Something went wrong');
  return data as T;
}
