import { TFunction } from 'i18next';
import { ComparisonVerdict, DifferenceAssessment } from '../../../core/pricing/StoreComparison';

export type VerdictTone = 'good' | 'bad' | 'neutral';

const TONE: Record<ComparisonVerdict, VerdictTone> = {
  cheaper: 'good',
  more_expensive: 'bad',
  equivalent: 'neutral',
  inconclusive: 'neutral',
  not_comparable: 'neutral',
};

/** Size of a log price difference as a whole percentage: e^|Δ| − 1. */
export function differencePercent(deltaLog: number): number {
  return Math.round((Math.exp(Math.abs(deltaLog)) - 1) * 100);
}

/** Half-width of the 90% interval of a log difference, as a whole percentage. */
export function marginPercent(assessment: Pick<DifferenceAssessment, 'low' | 'high'>): number {
  return differencePercent((assessment.high - assessment.low) / 2);
}

/** One wording for every price comparison in the app (namespace `markets`). */
export function describeComparison(assessment: DifferenceAssessment, t: TFunction): { readonly label: string; readonly tone: VerdictTone } {
  return {
    label: t(`verdict.${assessment.verdict}`, { ns: 'markets', percent: differencePercent(assessment.deltaLog) }),
    tone: TONE[assessment.verdict],
  };
}
