import { daysBetween } from '../date/LocalDate';
import { GeoFix, GeoPoint, MarketCorrection } from './entities';
import { haversineMeters } from './Geo';

/**
 * Ranks the places a purchase may have happened at with a small Bayesian
 * model: P(market | position) ∝ P(position | market) · P(market).
 *
 * - The likelihood is Gaussian in the distance, widened by the GPS accuracy.
 * - The prior is the user's own recency-weighted visit frequency, so a mini
 *   market next door that the user often uses ranks high, and an unknown
 *   OpenStreetMap shop does not override the user's history.
 * - An "unlisted place" alternative keeps the probability honest when the user
 *   is somewhere that is not in any list.
 * The result is always a suggestion: nothing is recorded without confirmation.
 */
export const MARKET_RANKING_CONFIG = {
  /** Typical spread between a shop's stored point and where people stand. */
  baseSigmaMeters: 30,
  /** GPS fixes worse than this are ignored. */
  maxAccuracyMeters: 500,
  /** Top candidate probability needed for a one-tap suggestion. */
  oneTapThreshold: 0.7,
  /** Relative likelihood of a market whose position is still unknown. */
  unknownLocationLikelihood: 0.05,
  /** Laplace pseudo-count for the user's own markets. */
  ownPriorPseudoCount: 1,
  /** Small prior for an OpenStreetMap shop the user never confirmed. */
  osmPriorPseudoCount: 0.25,
  /** Prior and likelihood of being at a place that is in no list. */
  unlistedPriorPseudoCount: 0.5,
  unlistedLikelihood: Math.exp(-2),
  /** Visits lose half their weight every this many days. */
  visitHalfLifeDays: 180,
  /**
   * A rejection applies within this distance of where it happened: it scales
   * the rejected market down and adds one pseudo-visit to "unlisted place".
   */
  correctionRadiusMeters: 75,
  correctionFactor: 0.3,
  /** OSM shops this close to an own market with the same name are duplicates. */
  duplicateRadiusMeters: 75,
} as const;

export type MarketCandidateSource = 'own' | 'osm';
export type MarketCandidateGroup = 'nearby' | 'osm' | 'frequent';

export interface RankableMarket {
  /** Market id for own markets, `osm:<element>` for OpenStreetMap shops. */
  readonly key: string;
  readonly source: MarketCandidateSource;
  readonly marketId: string | null;
  readonly osmId: string | null;
  readonly name: string;
  readonly location: GeoPoint | null;
  /** Dates (YYYY-MM-DD) of purchases confirmed at this market. */
  readonly visitDates: ReadonlyArray<string>;
}

export interface HomeArea {
  readonly center: GeoPoint;
  readonly radiusMeters: number;
}

export interface MarketRankingContext {
  readonly today: string;
  readonly position: GeoFix | null;
  /** Purchase dated today with a position read during the session. */
  readonly isLivePurchase: boolean;
  readonly home: HomeArea | null;
  readonly corrections: ReadonlyArray<MarketCorrection>;
  readonly nearbyRadiusMeters: number;
}

export interface RankedMarket extends RankableMarket {
  readonly probability: number;
  readonly distanceMeters: number | null;
  readonly group: MarketCandidateGroup;
}

export interface MarketRanking {
  /** Ordered nearby → OpenStreetMap → frequent, each by probability. */
  readonly candidates: ReadonlyArray<RankedMarket>;
  /** Present only when one candidate is clearly the place of a live purchase. */
  readonly suggestion: RankedMarket | null;
  readonly positionUsed: boolean;
  readonly atHome: boolean;
}

const GROUP_ORDER: Record<MarketCandidateGroup, number> = { nearby: 0, osm: 1, frequent: 2 };

export function normalizePlaceName(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function visitWeight(visitDates: ReadonlyArray<string>, today: string): number {
  return visitDates.reduce((total, date) => {
    const age = Math.max(0, daysBetween(date, today));
    return total + 0.5 ** (age / MARKET_RANKING_CONFIG.visitHalfLifeDays);
  }, 0);
}

export function isInsideHome(home: HomeArea | null, position: GeoFix | null): boolean {
  if (!home || !position) return false;
  return haversineMeters(home.center, position) <= home.radiusMeters + position.accuracyMeters;
}

function usablePosition(context: MarketRankingContext): GeoFix | null {
  const { position } = context;
  if (!context.isLivePurchase || !position) return null;
  return position.accuracyMeters <= MARKET_RANKING_CONFIG.maxAccuracyMeters ? position : null;
}

function withoutDuplicates(candidates: ReadonlyArray<RankableMarket>): RankableMarket[] {
  const own = candidates.filter((candidate) => candidate.source === 'own');
  return candidates.filter((candidate) => {
    if (candidate.source === 'own') return true;
    return !own.some((market) => {
      if (market.osmId && market.osmId === candidate.osmId) return true;
      if (!market.location || !candidate.location) return false;
      return normalizePlaceName(market.name) === normalizePlaceName(candidate.name)
        && haversineMeters(market.location, candidate.location) <= MARKET_RANKING_CONFIG.duplicateRadiusMeters;
    });
  });
}

function correctionPenalty(candidate: RankableMarket, position: GeoFix, corrections: ReadonlyArray<MarketCorrection>): number {
  if (!candidate.marketId) return 1;
  return corrections.reduce((factor, correction) => {
    if (correction.rejectedMarketId !== candidate.marketId) return factor;
    const distance = haversineMeters(correction, position);
    return distance <= MARKET_RANKING_CONFIG.correctionRadiusMeters ? factor * MARKET_RANKING_CONFIG.correctionFactor : factor;
  }, 1);
}

export function rankMarkets(rawCandidates: ReadonlyArray<RankableMarket>, context: MarketRankingContext): MarketRanking {
  const config = MARKET_RANKING_CONFIG;
  const position = usablePosition(context);
  const atHome = isInsideHome(context.home, context.position);
  const candidates = withoutDuplicates(rawCandidates);
  const sigma = position ? Math.sqrt(position.accuracyMeters ** 2 + config.baseSigmaMeters ** 2) : 0;

  const scored = candidates.map((candidate) => {
    const prior = visitWeight(candidate.visitDates, context.today)
      + (candidate.source === 'osm' ? config.osmPriorPseudoCount : config.ownPriorPseudoCount);
    const distanceMeters = position && candidate.location ? haversineMeters(position, candidate.location) : null;
    let likelihood = 1;
    if (position) {
      likelihood = distanceMeters === null
        ? config.unknownLocationLikelihood
        : Math.exp(-(distanceMeters ** 2) / (2 * sigma ** 2));
      likelihood *= correctionPenalty(candidate, position, context.corrections);
    }
    return { candidate, distanceMeters, score: prior * likelihood };
  });

  // Every rejection near here is also evidence for "somewhere else".
  const nearbyRejections = position
    ? context.corrections.filter((correction) => haversineMeters(correction, position) <= config.correctionRadiusMeters).length
    : 0;
  const unlistedScore = position ? (config.unlistedPriorPseudoCount + nearbyRejections) * config.unlistedLikelihood : 0;
  const total = scored.reduce((sum, item) => sum + item.score, unlistedScore);

  const ranked: RankedMarket[] = scored.map(({ candidate, distanceMeters, score }) => {
    const isNearby = candidate.source === 'own' && distanceMeters !== null
      && distanceMeters <= context.nearbyRadiusMeters + (position?.accuracyMeters ?? 0);
    const group: MarketCandidateGroup = candidate.source === 'osm' ? 'osm' : isNearby ? 'nearby' : 'frequent';
    return { ...candidate, distanceMeters, group, probability: total > 0 ? score / total : 0 };
  });

  ranked.sort((a, b) => GROUP_ORDER[a.group] - GROUP_ORDER[b.group]
    || b.probability - a.probability
    || a.name.localeCompare(b.name));

  const best = [...ranked].sort((a, b) => b.probability - a.probability)[0] ?? null;
  const suggestion = position && !atHome && best && best.group !== 'frequent' && best.probability >= config.oneTapThreshold
    ? best
    : null;

  return { candidates: ranked, suggestion, positionUsed: position !== null, atHome };
}
