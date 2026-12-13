import { GeoPoint, OsmPlace } from '../../core/domain/entities';
import { PlacesProvider, PlacesProviderError } from '../../core/domain/Places';
import { HttpFetcher, NetworkUnavailableError, defaultHttpFetcher, requestJson } from '../http/fetchWithTimeout';

const ENDPOINT = 'https://overpass-api.de/api/interpreter';
const TIMEOUT_MS = 12000;
const MAX_ELEMENTS = 60;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const coordinate = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** Any named shop and any named marketplace around the point, with way/relation centers. */
export function overpassQuery(center: GeoPoint, radiusMeters: number): string {
  const around = `around:${Math.round(radiusMeters)},${center.latitude},${center.longitude}`;
  return [
    '[out:json][timeout:10];',
    '(',
    `  nwr["shop"]["name"](${around});`,
    `  nwr["amenity"="marketplace"]["name"](${around});`,
    ');',
    `out center tags ${MAX_ELEMENTS};`,
  ].join('\n');
}

/**
 * OpenStreetMap shops through the public Overpass API. The caller sends an
 * already coarsened position; requests identify the app generically.
 */
export class OverpassPlacesProvider implements PlacesProvider {
  constructor(
    private readonly userAgent: string,
    private readonly fetcher: HttpFetcher = defaultHttpFetcher,
    private readonly endpoint: string = ENDPOINT,
  ) {}

  async findNearbyShops(center: GeoPoint, radiusMeters: number): Promise<OsmPlace[]> {
    let response;
    try {
      response = await requestJson(this.fetcher, this.endpoint, {
        method: 'POST',
        timeoutMs: TIMEOUT_MS,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': this.userAgent },
        body: `data=${encodeURIComponent(overpassQuery(center, radiusMeters))}`,
      });
    } catch (error) {
      if (error instanceof NetworkUnavailableError) throw new PlacesProviderError('offline');
      throw error;
    }
    if (!response.ok) throw new PlacesProviderError('provider_unavailable');
    if (response.body.kind !== 'json' || !isObject(response.body.value) || !Array.isArray(response.body.value.elements)) {
      throw new PlacesProviderError('invalid_response');
    }
    return response.body.value.elements.flatMap(parseElement);
  }
}

function parseElement(element: unknown): OsmPlace[] {
  if (!isObject(element) || !isObject(element.tags)) return [];
  const { type, id, tags } = element;
  const name = typeof tags.name === 'string' ? tags.name.trim() : '';
  const kind = typeof tags.shop === 'string' ? tags.shop : typeof tags.amenity === 'string' ? tags.amenity : null;
  const point = isObject(element.center) ? element.center : element;
  const latitude = coordinate(point.lat);
  const longitude = coordinate(point.lon);
  if (typeof type !== 'string' || (typeof id !== 'number' && typeof id !== 'string') || !name || !kind || latitude === null || longitude === null) return [];
  return [{ osmId: `${type}/${id}`, name, latitude, longitude, kind }];
}
