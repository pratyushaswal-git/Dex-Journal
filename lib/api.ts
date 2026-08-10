/**
 * Fetch helpers for the online-only path. Every screen and every mutation goes
 * through here; there is no other store.
 *
 * Errors are normalised to `ApiError` so callers can catch one type and read
 * `.status` and `.message` without unwrapping a Response.
 */

const DEFAULT_TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

async function withTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  ms: number
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fn(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function unwrap<T>(response: Response): Promise<T> {
  if (response.ok) return (await response.json()) as T;

  let message = `${response.status} ${response.statusText}`;
  try {
    const body = (await response.json()) as { error?: string };
    if (body?.error) message = body.error;
  } catch {
    // Body wasn't JSON — the status line is enough.
  }
  throw new ApiError(message, response.status);
}

/** SWR fetcher. `key` is a URL string; the caller supplies the row shape. */
export function fetcher<T>(key: string): Promise<T> {
  return withTimeout(
    (signal) => fetch(key, { signal, headers: { accept: 'application/json' } }),
    DEFAULT_TIMEOUT_MS
  ).then((r) => unwrap<T>(r));
}

async function jsonRequest<T>(
  method: 'POST' | 'PATCH' | 'DELETE',
  url: string,
  body?: unknown
): Promise<T> {
  return withTimeout(
    (signal) =>
      fetch(url, {
        method,
        signal,
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      }),
    DEFAULT_TIMEOUT_MS
  ).then((r) => unwrap<T>(r));
}

export const postJson = <T>(url: string, body: unknown) =>
  jsonRequest<T>('POST', url, body);

export const patchJson = <T>(url: string, body: unknown) =>
  jsonRequest<T>('PATCH', url, body);

export const del = <T>(url: string) => jsonRequest<T>('DELETE', url);
