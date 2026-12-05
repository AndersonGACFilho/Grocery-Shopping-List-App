import { TFunction } from 'i18next';
import { ComparisonArea } from '../../../core/domain/MarketProximity';

/** Which markets are compared, in one sentence (namespace `markets`). */
export function describeComparisonArea(area: ComparisonArea, t: TFunction): string {
  if (area.radiusKm === null) return t('proximity.unlimited', { ns: 'markets' });
  if (!area.reference) return t('proximity.noReference', { ns: 'markets' });
  return t(`proximity.area.${area.reference.source}`, { ns: 'markets', radius: area.radiusKm });
}
