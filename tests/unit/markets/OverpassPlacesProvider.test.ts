import { PlacesProviderError } from '../../../src/core/domain/Places';
import { OverpassPlacesProvider, overpassQuery } from '../../../src/infrastructure/places/OverpassPlacesProvider';

type FetchInit = { method?: string; headers?: Record<string, string>; body?: string };
const jsonResponse = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

async function reasonOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(PlacesProviderError);
    return (error as PlacesProviderError).reason;
  }
  throw new Error('expected the provider to fail');
}

describe('OverpassPlacesProvider', () => {
  it('asks for any named shop or marketplace around the point', () => {
    const query = overpassQuery({ latitude: -23.5505, longitude: -46.6333 }, 250.4);
    expect(query).toContain('nwr["shop"]["name"](around:250,-23.5505,-46.6333);');
    expect(query).toContain('nwr["amenity"="marketplace"]["name"](around:250,-23.5505,-46.6333);');
    expect(query).toContain('out center tags');
  });

  it('posts the query with a generic user agent and reads nodes and way centers', async () => {
    const fetcher = jest.fn(async (_url: string, _init?: FetchInit) => jsonResponse(200, {
      elements: [
        { type: 'node', id: 1, lat: -23.55, lon: -46.63, tags: { name: 'Minimercado do Prédio', shop: 'convenience' } },
        { type: 'way', id: 2, center: { lat: -23.551, lon: -46.631 }, tags: { name: 'Feira Livre', amenity: 'marketplace' } },
        { type: 'node', id: 3, lat: -23.552, lon: -46.632, tags: { shop: 'bakery' } },
        { type: 'way', id: 4, tags: { name: 'Sem centro', shop: 'supermarket' } },
      ],
    }));
    const places = await new OverpassPlacesProvider('YurMarket/1.1.0', fetcher).findNearbyShops({ latitude: -23.55, longitude: -46.63 }, 200);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe('https://overpass-api.de/api/interpreter');
    expect(init).toMatchObject({ method: 'POST', headers: { 'User-Agent': 'YurMarket/1.1.0' } });
    expect(decodeURIComponent(init?.body?.replace(/^data=/, '') ?? '')).toContain('around:200,-23.55,-46.63');
    expect(places).toEqual([
      { osmId: 'node/1', name: 'Minimercado do Prédio', latitude: -23.55, longitude: -46.63, kind: 'convenience' },
      { osmId: 'way/2', name: 'Feira Livre', latitude: -23.551, longitude: -46.631, kind: 'marketplace' },
    ]);
  });

  it('classifies failures', async () => {
    const center = { latitude: 0, longitude: 0 };
    expect(await reasonOf(new OverpassPlacesProvider('ua', async () => { throw new TypeError('Network request failed'); }).findNearbyShops(center, 100))).toBe('offline');
    expect(await reasonOf(new OverpassPlacesProvider('ua', async () => jsonResponse(429, {})).findNearbyShops(center, 100))).toBe('provider_unavailable');
    expect(await reasonOf(new OverpassPlacesProvider('ua', async () => jsonResponse(200, { remark: 'x' })).findNearbyShops(center, 100))).toBe('invalid_response');
  });
});
