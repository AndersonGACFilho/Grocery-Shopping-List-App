import { GeoFix, MarketCorrection } from '../../../src/core/domain/entities';
import { MarketRankingContext, RankableMarket, rankMarkets } from '../../../src/core/domain/MarketRanker';

// ~111 m per 0.001 degree of latitude.
const HOME = { latitude: -23.56, longitude: -46.65 };
const at = (metersNorth: number, accuracyMeters = 15): GeoFix => ({
  latitude: HOME.latitude + metersNorth / 111_320,
  longitude: HOME.longitude,
  accuracyMeters,
  capturedAt: '2026-12-05T10:00:00.000Z',
});

const own = (id: string, name: string, metersNorth: number | null, visitDates: string[] = []): RankableMarket => ({
  key: id, source: 'own', marketId: id, osmId: null, name,
  location: metersNorth === null ? null : { latitude: at(metersNorth).latitude, longitude: at(metersNorth).longitude },
  visitDates,
});

const osm = (osmId: string, name: string, metersNorth: number): RankableMarket => ({
  key: `osm:${osmId}`, source: 'osm', marketId: null, osmId, name,
  location: { latitude: at(metersNorth).latitude, longitude: at(metersNorth).longitude },
  visitDates: [],
});

const context = (overrides: Partial<MarketRankingContext> = {}): MarketRankingContext => ({
  today: '2026-12-05',
  position: at(0),
  isLivePurchase: true,
  home: null,
  corrections: [],
  nearbyRadiusMeters: 150,
  ...overrides,
});

const monthlyVisits = ['2026-11-03', '2026-10-02', '2026-09-05', '2026-08-04'];

describe('rankMarkets', () => {
  const miniMarket = own('mini', 'Minimercado do prédio', 5, monthlyVisits);
  const supermarket = own('super', 'Supermercado Dia', 2500, ['2026-11-20', '2026-10-21']);

  it('suggests the frequent mini market with one tap during a live purchase there', () => {
    const ranking = rankMarkets([miniMarket, supermarket], context());
    expect(ranking.suggestion?.marketId).toBe('mini');
    expect(ranking.candidates[0]?.group).toBe('nearby');
    expect(ranking.candidates.find((candidate) => candidate.marketId === 'super')?.group).toBe('frequent');
  });

  it('never suggests with one tap inside the home area, but keeps the mini market on top', () => {
    const ranking = rankMarkets([miniMarket, supermarket], context({ home: { center: HOME, radiusMeters: 60 } }));
    expect(ranking.atHome).toBe(true);
    expect(ranking.suggestion).toBeNull();
    expect(ranking.candidates[0]?.marketId).toBe('mini');
  });

  it('ignores the GPS for a purchase registered with a past date', () => {
    const ranking = rankMarkets([miniMarket, supermarket], context({ isLivePurchase: false }));
    expect(ranking.positionUsed).toBe(false);
    expect(ranking.suggestion).toBeNull();
    expect(ranking.candidates.every((candidate) => candidate.group === 'frequent')).toBe(true);
    // ordered by recency-weighted frequency: 4 visits beat 2
    expect(ranking.candidates.map((candidate) => candidate.marketId)).toEqual(['mini', 'super']);
  });

  it('ignores a fix with accuracy worse than 500 m', () => {
    expect(rankMarkets([miniMarket], context({ position: at(0, 800) })).positionUsed).toBe(false);
  });

  it('lists OpenStreetMap shops without history and suggests only a clearly close one', () => {
    const close = rankMarkets([osm('node/1', 'Mercadinho Bom Preço', 10)], context());
    expect(close.suggestion?.osmId).toBe('node/1');

    const farther = rankMarkets([osm('node/1', 'Mercadinho Bom Preço', 120)], context());
    expect(farther.suggestion).toBeNull();
    expect(farther.candidates[0]?.group).toBe('osm');
  });

  it('does not let an unknown OSM shop override the user history next to it', () => {
    const ranking = rankMarkets([miniMarket, osm('node/2', 'Padaria Central', 20)], context());
    expect(ranking.suggestion?.marketId).toBe('mini');
  });

  it('does not suggest when two places are equally likely', () => {
    const a = own('a', 'Mercado A', 10, ['2026-11-01']);
    const b = own('b', 'Mercado B', 12, ['2026-11-02']);
    expect(rankMarkets([a, b], context()).suggestion).toBeNull();
  });

  it('penalizes a market the user rejected at this spot', () => {
    const corrections: MarketCorrection[] = [1, 2].map((index) => ({
      id: `c${index}`, latitude: HOME.latitude, longitude: HOME.longitude, rejectedMarketId: 'mini', createdAt: '2026-11-01',
    }));
    const ranking = rankMarkets([miniMarket], context({ corrections }));
    expect(ranking.suggestion).toBeNull();
    const elsewhere = rankMarkets([miniMarket], context({ corrections, position: at(5) }));
    expect(elsewhere.candidates[0]?.probability).toBeLessThan(rankMarkets([miniMarket], context()).candidates[0]?.probability ?? 0);
  });

  it('drops an OSM shop already saved as an own market', () => {
    const saved: RankableMarket = { ...own('saved', 'Mercadinho Bom Preço', 10, ['2026-11-01']), osmId: 'node/1' };
    const sameName = osm('node/9', 'Mercadinho Bom Preco', 15);
    const ranking = rankMarkets([saved, osm('node/1', 'Mercadinho Bom Preço', 10), sameName], context());
    expect(ranking.candidates.map((candidate) => candidate.key)).toEqual(['saved']);
  });

  it('keeps a market without coordinates as a weak candidate', () => {
    const unknown = own('manual', 'Feira de sábado', null, ['2026-11-28']);
    const ranking = rankMarkets([unknown, miniMarket], context());
    expect(ranking.candidates.map((candidate) => candidate.marketId)).toEqual(['mini', 'manual']);
    expect(ranking.candidates[1]?.distanceMeters).toBeNull();
  });
});
