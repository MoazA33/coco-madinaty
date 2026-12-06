let cachedCsrfToken: string | null = null;
let pendingFetch: Promise<string> | null = null;

export function setCsrfToken(token: string): void {
  if (typeof token === 'string' && token) {
    cachedCsrfToken = token;
  }
}

export async function getCsrfToken(forceRefresh = false): Promise<string> {
  if (cachedCsrfToken && !forceRefresh) {
    return cachedCsrfToken;
  }
  if (pendingFetch && !forceRefresh) {
    return pendingFetch;
  }
  pendingFetch = (async () => {
    try {
      const res = await fetch('/api/csrf-token', {
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (typeof data?.csrfToken === 'string' && data.csrfToken) {
        cachedCsrfToken = data.csrfToken;
        return data.csrfToken;
      }
      return '';
    } finally {
      pendingFetch = null;
    }
  })();
  return pendingFetch;
}

export async function fetchWithCsrf(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = await getCsrfToken(false);
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('X-CSRF-Token', token);
  }

  const res = await fetch(input, {
    ...init,
    credentials: 'same-origin',
    headers,
  });

  // If CSRF token expired or rotated, refresh once and retry
  if (res.status === 403) {
    const freshToken = await getCsrfToken(true);
    if (freshToken && freshToken !== token) {
      const retryHeaders = new Headers(init.headers);
      retryHeaders.set('X-CSRF-Token', freshToken);
      return fetch(input, {
        ...init,
        credentials: 'same-origin',
        headers: retryHeaders,
      });
    }
  }

  return res;
}
