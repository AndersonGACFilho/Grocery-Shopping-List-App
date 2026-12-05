import { HttpFetcher, NetworkUnavailableError, requestJson } from '../../src/infrastructure/http/fetchWithTimeout';

const hangingFetcher: HttpFetcher = (_input, init) => new Promise((_resolve, reject) => {
  init?.signal?.addEventListener('abort', () => {
    const error = new Error('Aborted');
    error.name = 'AbortError';
    reject(error);
  });
});

describe('requestJson', () => {
  it('returns status, JSON body and headers', async () => {
    const fetcher = jest.fn<ReturnType<HttpFetcher>, Parameters<HttpFetcher>>(async () => ({
      ok: true,
      status: 200,
      headers: { get: (name: string) => (name === 'x-ratelimit-remaining' ? '59' : null) },
      json: async () => ({ hello: 'world' }),
    }));

    const response = await requestJson(fetcher, 'https://example.test/a', {
      method: 'POST', headers: { 'User-Agent': 'YurMarket/1.0' }, body: 'data=1',
    });

    expect(response).toMatchObject({ status: 200, ok: true, body: { kind: 'json', value: { hello: 'world' } } });
    expect(response.header('x-ratelimit-remaining')).toBe('59');
    expect(response.header('missing')).toBeNull();
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', headers: { 'User-Agent': 'YurMarket/1.0' }, body: 'data=1' });
  });

  it('turns any rejection before a response into NetworkUnavailableError', async () => {
    const fetcher: HttpFetcher = async () => { throw new TypeError('Network request failed'); };
    await expect(requestJson(fetcher, 'https://example.test')).rejects.toBeInstanceOf(NetworkUnavailableError);
  });

  it('times out while waiting for the response or the body', async () => {
    await expect(requestJson(hangingFetcher, 'https://example.test', { timeoutMs: 10 })).rejects.toBeInstanceOf(NetworkUnavailableError);
    const slowBody: HttpFetcher = async (_input, init) => ({ ok: true, status: 200, json: () => hangingFetcher('', init) });
    await expect(requestJson(slowBody, 'https://example.test', { timeoutMs: 10 })).rejects.toBeInstanceOf(NetworkUnavailableError);
  });

  it('reports a malformed body without hiding the HTTP status', async () => {
    const fetcher: HttpFetcher = async () => ({ ok: false, status: 404, json: async () => { throw new SyntaxError('<html>'); } });
    const response = await requestJson(fetcher, 'https://example.test');
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ kind: 'invalid' });
  });
});
