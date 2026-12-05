import { OsmPlace } from '../../../src/core/domain/entities';
import { PLACES_CONFIG, lookupRetryDelayMinutes, placesSearchRadius, selectPlaceCandidates } from '../../../src/core/domain/Places';

const place = (osmId: string, kind: string, latitude: number): OsmPlace => ({ osmId, name: osmId, latitude, longitude: 0, kind });

describe('Places', () => {
  it('lists grocery shops first, nearest first, without duplicates', () => {
    const center = { latitude: 0, longitude: 0 };
    const selected = selectPlaceCandidates([
      place('clothes', 'clothes', 0.0001),
      place('far-market', 'supermarket', 0.002),
      place('near-bakery', 'bakery', 0.0005),
      place('near-bakery', 'bakery', 0.0005),
    ], center);
    expect(selected.map((entry) => entry.osmId)).toEqual(['near-bakery', 'far-market', 'clothes']);
  });

  it('keeps at most the configured number of candidates', () => {
    const many = Array.from({ length: 30 }, (_, index) => place(`p${index}`, 'convenience', index / 10000));
    expect(selectPlaceCandidates(many, { latitude: 0, longitude: 0 })).toHaveLength(PLACES_CONFIG.maxCandidates);
  });

  it('widens the search by the GPS accuracy and the privacy margin', () => {
    expect(placesSearchRadius({ latitude: 0, longitude: 0, accuracyMeters: 25, capturedAt: 'x' }, 150)).toBe(225);
    expect(placesSearchRadius({ latitude: 0, longitude: 0, accuracyMeters: 5000, capturedAt: 'x' }, 150)).toBe(700);
  });

  it('backs off exponentially up to a cap', () => {
    expect([1, 2, 3, 10].map(lookupRetryDelayMinutes)).toEqual([5, 10, 20, 360]);
  });
});
