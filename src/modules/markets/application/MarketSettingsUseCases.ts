import { HomeArea } from '../../../core/domain/MarketRanker';
import { ComparisonRadiusKm, PROXIMITY_CONFIG, isValidComparisonRadiusKm } from '../../../core/domain/MarketProximity';
import { SettingsRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { NATIONAL_REGION } from '../../../core/pricing/Deflator';

export const NEARBY_RADIUS_OPTIONS = [100, 150, 300] as const;
export type NearbyRadius = typeof NEARBY_RADIUS_OPTIONS[number];

/** Radius around the "Home" point inside which no one-tap suggestion is made. */
export const HOME_RADIUS_METERS = 60;
/** A coarser reading (a network position far off) is not kept as Home. */
export const HOME_MAX_ACCURACY_METERS = 150;

export interface MarketSettings {
  /** Only for recognizing the shop the user is in by GPS. */
  readonly nearbyRadiusMeters: NearbyRadius;
  /**
   * Markets farther than this from the reference point are never recommended
   * (null = no limit). Display only: the price model always uses every market.
   */
  readonly comparisonRadiusKm: ComparisonRadiusKm;
  /** Consent to send an approximate position to OpenStreetMap; null = never asked. */
  readonly osmConsent: boolean | null;
  readonly home: HomeArea | null;
  /** 'BR' or an IBGE area with its own IPCA, as `<level>:<id>` (e.g. `N7:3501`). */
  readonly ipcaRegion: string;
}

export const DEFAULT_MARKET_SETTINGS: MarketSettings = {
  nearbyRadiusMeters: 150,
  comparisonRadiusKm: PROXIMITY_CONFIG.defaultRadiusKm,
  osmConsent: null,
  home: null,
  ipcaRegion: NATIONAL_REGION,
};

const KEYS = {
  radius: 'markets.nearbyRadiusMeters',
  comparisonRadius: 'markets.comparisonRadiusKm',
  osmConsent: 'markets.osmConsent',
  home: 'markets.home',
  region: 'pricing.ipcaRegion',
} as const;

function parseRadius(value: string | null): NearbyRadius {
  const radius = Number(value);
  return (NEARBY_RADIUS_OPTIONS as ReadonlyArray<number>).includes(radius) ? radius as NearbyRadius : DEFAULT_MARKET_SETTINGS.nearbyRadiusMeters;
}

const UNLIMITED = 'unlimited';

/** `unlimited`, or whole kilometers from 1 to 200; anything else is the default. */
export function parseComparisonRadius(value: string | null): ComparisonRadiusKm {
  if (value === UNLIMITED) return null;
  const km = value === null || value.trim() === '' ? Number.NaN : Math.round(Number(value));
  return isValidComparisonRadiusKm(km) ? km : DEFAULT_MARKET_SETTINGS.comparisonRadiusKm;
}

function serializeComparisonRadius(radius: ComparisonRadiusKm): string {
  return radius === null ? UNLIMITED : String(parseComparisonRadius(String(radius)));
}

function parseHome(value: string | null): HomeArea | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as { latitude?: unknown; longitude?: unknown; radiusMeters?: unknown };
    const { latitude, longitude, radiusMeters } = parsed;
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
    return { center: { latitude, longitude }, radiusMeters: typeof radiusMeters === 'number' ? radiusMeters : HOME_RADIUS_METERS };
  } catch {
    return null;
  }
}

export class GetMarketSettingsUseCase {
  constructor(private readonly settings: SettingsRepository) {}

  async execute(): Promise<MarketSettings> {
    const [radius, comparisonRadius, consent, home, region] = await Promise.all([
      this.settings.get(KEYS.radius),
      this.settings.get(KEYS.comparisonRadius),
      this.settings.get(KEYS.osmConsent),
      this.settings.get(KEYS.home),
      this.settings.get(KEYS.region),
    ]);
    return {
      nearbyRadiusMeters: parseRadius(radius),
      comparisonRadiusKm: parseComparisonRadius(comparisonRadius),
      osmConsent: consent === null ? null : consent === 'true',
      home: parseHome(home),
      ipcaRegion: region || NATIONAL_REGION,
    };
  }
}

export class UpdateMarketSettingsUseCase {
  constructor(
    private readonly settings: SettingsRepository,
    /** The IPCA region changes how prices are deflated. */
    private readonly invalidator?: { invalidate(): void },
  ) {}

  async execute(changes: Partial<MarketSettings>): Promise<void> {
    if (changes.nearbyRadiusMeters !== undefined) await this.settings.set(KEYS.radius, String(parseRadius(String(changes.nearbyRadiusMeters))));
    // Display only: the price model does not change.
    if (changes.comparisonRadiusKm !== undefined) await this.settings.set(KEYS.comparisonRadius, serializeComparisonRadius(changes.comparisonRadiusKm));
    if (changes.osmConsent !== undefined) {
      if (changes.osmConsent === null) await this.settings.remove(KEYS.osmConsent);
      else await this.settings.set(KEYS.osmConsent, String(changes.osmConsent));
    }
    if (changes.home !== undefined) {
      if (changes.home === null) await this.settings.remove(KEYS.home);
      else await this.settings.set(KEYS.home, JSON.stringify({ ...changes.home.center, radiusMeters: changes.home.radiusMeters }));
    }
    if (changes.ipcaRegion !== undefined) {
      await this.settings.set(KEYS.region, changes.ipcaRegion || NATIONAL_REGION);
      this.invalidator?.invalidate();
    }
  }
}
