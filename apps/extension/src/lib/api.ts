import { getApiToken, getApiBase } from './storage';
import type { JobResponse, MeResponse } from '@aqp/shared';

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const [token, base] = await Promise.all([getApiToken(), getApiBase()]);
  return fetch(`${base}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token ?? ''}`,
      ...(init?.headers ?? {}),
    },
  });
}

export async function sendArticle(url: string): Promise<{ jobId: string }> {
  const res = await apiFetch('/v1/send', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<{ jobId: string }>;
}

export async function pollJob(jobId: string): Promise<JobResponse> {
  const res = await apiFetch(`/v1/jobs/${jobId}`);
  if (!res.ok) throw new Error(`Poll failed: ${res.status}`);
  return res.json() as Promise<JobResponse>;
}

export async function getMe(): Promise<MeResponse> {
  const res = await apiFetch('/v1/me');
  if (!res.ok) throw new Error(`/me failed: ${res.status}`);
  return res.json() as Promise<MeResponse>;
}

export async function updateMe(kindleEmail: string): Promise<void> {
  const res = await apiFetch('/v1/me', {
    method: 'PUT',
    body: JSON.stringify({ kindleEmail }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }
}

export async function sendProbe(): Promise<void> {
  const res = await apiFetch('/v1/onboarding/probe', { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }
}
