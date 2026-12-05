import { HomeArea } from '../../../core/domain/MarketRanker';
import { SettingsRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { NATIONAL_REGION } from '../../../core/pricing/Deflator';

export const NEARBY_RADIUS_OPTIONS = [100, 150, 300] as const;
export type NearbyRadius = typeof NEARBY_RADIUS_OPTIONS[number];

/** Radius around the "Home" point inside which no one-tap suggestion is made. */
export const HOME_RADIUS_METERS = 60;

export interface MarketSettings {
  readonly nearbyRadiusMeters: NearbyRadius;
  /** Consent to send an approximate position to OpenStreetMap; null = never asked. */
  readonly osmConsent: boolean | null;
  readonly home: HomeArea | null;
  /** 'BR' or an IBGE area with its own IPCA, as `<level>:<id>` (e.g. `N7:3501`). */
  readonly ipcaRegion: string;
}

export const DEFAULT_MARKET_SETTINGS: MarketSettings = {
  nearbyRadiusMeters: 150,
  osmConsent: null,
  home: null,
  ipcaRegion: NATIONAL_REGION,
};

const KEYS = {
  radius: 'markets.nearbyRadiusMeters',
  osmConsent: 'markets.osmConsent',
  home: 'markets.home',
  region: 'pricing.ipcaRegion',
} as const;

function parseRadius(value: string | null): NearbyRadius {
  const radius = Number(value);
  return (NEARBY_RADIUS_OPTIONS as ReadonlyArray<number>).includes(radius) ? radius as NearbyRadius : DEFAULT_MARKET_SETTINGS.nearbyRadiusMeters;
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
    const [radius, consent, home, region] = await Promise.all([
      this.settings.get(KEYS.radius),
      this.settings.get(KEYS.osmConsent),
      this.settings.get(KEYS.home),
      this.settings.get(KEYS.region),
    ]);
    return {
      nearbyRadiusMeters: parseRadius(radius),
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
