/**
 * Shared HTTP boundary for the optional online features (exchange rates,
 * IPCA, OpenStreetMap, app updates). It owns two policies so adapters do not
 * re-implement them:
 *
 * - a request that never produced an HTTP response (no network, DNS, socket,
 *   platform error) or that exceeded the timeout — including while the body is
 *   still streaming — is a connectivity failure ({@link NetworkUnavailableError});
 * - a body that is not valid JSON is reported as `invalid`, never thrown, so the
 *   adapter can still classify the HTTP status first.
 */
export interface HttpResponseLike {
  readonly ok: boolean;
  readonly status: number;
  readonly headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
}

export interface HttpRequestInit {
  readonly signal?: AbortSignal;
  readonly method?: 'GET' | 'POST';
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
}

export type HttpFetcher = (input: string, init?: HttpRequestInit) => Promise<HttpResponseLike>;

export type HttpJsonBody =
  | { readonly kind: 'json'; readonly value: unknown }
  | { readonly kind: 'invalid' };

export interface HttpJsonResponse {
  readonly status: number;
  readonly ok: boolean;
  readonly body: HttpJsonBody;
  header(name: string): string | null;
}

export interface HttpJsonRequest {
  readonly timeoutMs?: number;
  readonly method?: 'GET' | 'POST';
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
}

export const DEFAULT_HTTP_TIMEOUT_MS = 5000;

export class NetworkUnavailableError extends Error {
  constructor(message = 'offline') {
    super(message);
    this.name = 'NetworkUnavailableError';
  }
}

export function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}

export const defaultHttpFetcher: HttpFetcher = (input, init) =>
  fetch(input, init as RequestInit) as unknown as Promise<HttpResponseLike>;

/** Performs one request and reads its JSON body under a single timeout. */
export async function requestJson(
  fetcher: HttpFetcher,
  url: string,
  request: HttpJsonRequest = {},
): Promise<HttpJsonResponse> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), request.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS) : null;
  try {
    let response: HttpResponseLike;
    try {
      response = await fetcher(url, {
        signal: controller?.signal,
        method: request.method,
        headers: request.headers,
        body: request.body,
      });
    } catch {
      throw new NetworkUnavailableError();
    }
    const body = await readJsonBody(response);
    return {
      status: response.status,
      ok: response.ok,
      body,
      header: (name) => response.headers?.get(name) ?? null,
    };
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

async function readJsonBody(response: HttpResponseLike): Promise<HttpJsonBody> {
  try {
    return { kind: 'json', value: await response.json() };
  } catch (error) {
    if (isAbortError(error)) throw new NetworkUnavailableError();
    return { kind: 'invalid' };
  }
}
