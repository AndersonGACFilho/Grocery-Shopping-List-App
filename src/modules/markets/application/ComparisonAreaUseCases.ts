import { AppClock } from '../../../core/date/AppClock';
import { GeoFix } from '../../../core/domain/entities';
import { ComparisonArea, chooseReferencePoint } from '../../../core/domain/MarketProximity';
import { PurchaseRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { MarketSettings } from './MarketSettingsUseCases';

/**
 * The markets that may be recommended: within the comparison radius of the
 * reference point (recent session position, Home, or where the user bought in
 * the last six months). Only filters what is shown; never changes the model.
 */
export class GetComparisonAreaUseCase {
  constructor(
    private readonly settings: { execute(): Promise<MarketSettings> },
    private readonly purchaseRepo: Pick<PurchaseRepository, 'getAllPurchases'>,
    private readonly clock: AppClock,
  ) {}

  async execute(input: { readonly sessionPosition: GeoFix | null }): Promise<ComparisonArea> {
    const [settings, purchases] = await Promise.all([this.settings.execute(), this.purchaseRepo.getAllPurchases()]);
    const reference = chooseReferencePoint({
      sessionPosition: input.sessionPosition,
      home: settings.home?.center ?? null,
      purchases,
      now: this.clock.now(),
      today: this.clock.today().toString(),
    });
    return { reference, radiusKm: settings.comparisonRadiusKm };
  }
}
