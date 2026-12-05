import { SettingsRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { PromotionAnswer, PromotionThresholds, calibrateThresholds } from '../../../core/pricing/PromotionDetector';

const ANSWERS_KEY = 'promotion.answers';
const PROBABLE_KEY = 'promotion.probable';
const MAX_ANSWERS = 200;

function readJsonArray<T>(value: string | null, isValid: (item: unknown) => item is T): T[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter(isValid) : [];
  } catch {
    return [];
  }
}

const isAnswer = (item: unknown): item is PromotionAnswer => {
  const answer = item as Partial<PromotionAnswer> | null;
  return !!answer && typeof answer.score === 'number' && typeof answer.centeredLogRelative === 'number' && typeof answer.wasPromotion === 'boolean';
};

/** The user's "Was it on sale?" answers, used to recalibrate the thresholds. */
export class PromotionAnswerStore {
  constructor(private readonly settings: SettingsRepository) {}

  async getAll(): Promise<PromotionAnswer[]> {
    return readJsonArray(await this.settings.get(ANSWERS_KEY), isAnswer);
  }

  async add(answer: PromotionAnswer): Promise<void> {
    const answers = [...await this.getAll(), answer].slice(-MAX_ANSWERS);
    await this.settings.set(ANSWERS_KEY, JSON.stringify(answers));
  }

  async thresholds(): Promise<PromotionThresholds> {
    return calibrateThresholds(await this.getAll());
  }
}

/** A low price flagged as a probable promotion, awaiting the next visit (V filter). */
export interface ProbablePromotion {
  readonly recordId: string;
  readonly productId: string;
  readonly marketId: string;
  readonly recordedOn: string;
  readonly lowLogPrice: number;
  readonly referenceLogPrice: number;
}

const isProbable = (item: unknown): item is ProbablePromotion => {
  const value = item as Partial<ProbablePromotion> | null;
  return !!value && typeof value.recordId === 'string' && typeof value.productId === 'string' && typeof value.marketId === 'string'
    && typeof value.recordedOn === 'string' && typeof value.lowLogPrice === 'number' && typeof value.referenceLogPrice === 'number';
};

export class ProbablePromotionStore {
  constructor(private readonly settings: SettingsRepository) {}

  async getAll(): Promise<ProbablePromotion[]> {
    return readJsonArray(await this.settings.get(PROBABLE_KEY), isProbable);
  }

  async replaceAll(entries: ReadonlyArray<ProbablePromotion>): Promise<void> {
    if (entries.length === 0) await this.settings.remove(PROBABLE_KEY);
    else await this.settings.set(PROBABLE_KEY, JSON.stringify(entries));
  }
}
