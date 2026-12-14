import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api, apiRequest, ApiError, clearCsrfTokenCache, formatApiError, getApiUrl } from '../api';

describe('API error formatting used by mutation handlers', () => {
  it.each([
    [{ rank: ['Already assigned'] }, 'rank: Already assigned'],
    [{ non_field_errors: ['Invalid credentials'] }, 'Invalid credentials'],
    [{ detail: 'Membership unavailable' }, 'Membership unavailable'],
  ])('preserves structured API error messages', (data, expected) => {
    expect(formatApiError(new ApiError(400, 'Bad Request', data))).toBe(expected);
  });
  it('handles network errors and unknown thrown values', () => {
    expect(formatApiError(new Error('Connection lost'))).toBe('Connection lost');
    expect(formatApiError(null)).toBe('An unexpected error occurred.');
  });
});

describe('cookie-authenticated API transport', () => {
  beforeEach(() => {
    clearCsrfTokenCache();
    vi.unstubAllGlobals();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(
      url.endsWith('/auth/csrf/') ? { csrfToken: 'masked-token' } : { success: true },
    ), { status: 200 })));
    localStorage.clear();
  });
  it('formats endpoint URLs', () => {
    expect(getApiUrl('/users')).toBe(getApiUrl('users'));
    expect(getApiUrl('/users')).toMatch(/\/api\/users$/);
  });
  it('uses cookies for reads and discards legacy bearer credentials', async () => {
    localStorage.setItem('authToken', 'stolen-token');
    await apiRequest('/auth/me/', { headers: { Authorization: 'Token old-token' } });
    const [, options] = vi.mocked(fetch).mock.calls[0];
    expect(options.credentials).toBe('include');
    expect(new Headers(options.headers).has('Authorization')).toBe(false);
    expect(localStorage.getItem('authToken')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('preserves organization scoping', async () => {
    localStorage.setItem('activeOrganizationId', '111');
    await api.get('/users/');
    expect(new Headers(vi.mocked(fetch).mock.calls[0][1].headers).get('X-Organization-Id')).toBe('111');
  });
  it('bootstraps login CSRF without reading cookies or sending an organization', async () => {
    localStorage.setItem('activeOrganizationId', '111');
    await api.post('/auth/login/', { email: 'user@cit.edu', password: 'password' });
    expect(fetch).toHaveBeenNthCalledWith(1, getApiUrl('/auth/csrf/'), {
      credentials: 'include', cache: 'no-store',
    });
    const headers = new Headers(vi.mocked(fetch).mock.calls[1][1].headers);
    expect(headers.get('X-CSRFToken')).toBe('masked-token');
    expect(headers.has('X-Organization-Id')).toBe(false);
    expect(vi.mocked(fetch).mock.calls[1][1].credentials).toBe('include');
  });
  it('sends multipart uploads unchanged with cookies and CSRF', async () => {
    const body = new FormData();
    body.append('display_picture', new File(['image'], 'avatar.png', { type: 'image/png' }));
    await api.patch('/auth/me/', body);
    const [, options] = vi.mocked(fetch).mock.calls[1];
    expect(options.body).toBe(body);
    const headers = new Headers(options.headers);
    expect(headers.has('Content-Type')).toBe(false);
    expect(headers.get('X-CSRFToken')).toBe('masked-token');
    expect(options.credentials).toBe('include');
  });
  it('shares concurrent bootstraps, caches token across mutations, and retries once on CSRF rotation', async () => {
    await Promise.all([api.post('/one/', {}), api.post('/two/', {})]);
    // Sequential mutation reuses cached token without an extra /auth/csrf/ round-trip
    await api.delete('/three/');
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/auth/csrf/'))).toHaveLength(1);

    // If another tab rotates the CSRF cookie, a 403 CSRF failure refreshes and retries once
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: 'CSRF Failed: CSRF token incorrect.' }), { status: 403 })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'rotated-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }));

    await api.delete('/four/');
    const calls = vi.mocked(fetch).mock.calls;
    expect(new Headers(calls[calls.length - 1][1].headers).get('X-CSRFToken')).toBe('rotated-token');
  });

  it('clears cached CSRF token after auth transitions (login/logout)', async () => {
    await api.post('/auth/login/', { email: 'user@cit.edu', password: 'password' });
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'post-login-token' })));
    await api.post('/after-login/', {});
    const calls = vi.mocked(fetch).mock.calls;
    expect(new Headers(calls[calls.length - 1][1].headers).get('X-CSRFToken')).toBe('post-login-token');
  });
  it('does not send or replay mutations when CSRF initialization fails', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(api.post('/auth/login/', {})).rejects.toMatchObject({ status: 503 });
    expect(fetch).toHaveBeenCalledTimes(1);
    await api.post('/auth/login/', {});
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('preserves API validation errors without retrying the mutation', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'masked-token' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Forbidden' }), { status: 403 }));
    await expect(api.post('/test/', {})).rejects.toMatchObject({ status: 403, data: { detail: 'Forbidden' } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
