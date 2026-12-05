import { MonthlyRate, NATIONAL_REGION } from './Deflator';
import { IpcaNode } from './IpcaTree';

export type IpcaTableId = MonthlyRate['tableId'];

/** IPCA (7060) monthly variation. */
export const IPCA_TABLE: IpcaTableId = '7060';
/** IPCA-15 (7062) monthly variation, published before the IPCA of the same month. */
export const IPCA15_TABLE: IpcaTableId = '7062';

/** What a table publishes and how to query it, read from its own metadata. */
export interface IpcaClassification {
  readonly tableId: IpcaTableId;
  /** Variable holding the monthly variation (%). */
  readonly variableId: string;
  /** Classification "general, group, subgroup, item and subitem". */
  readonly classificationId: string;
  readonly nodes: ReadonlyArray<IpcaNode>;
}

export interface IpcaRegion {
  /** {@link NATIONAL_REGION} or `<territorial level>:<locality id>`, e.g. `N7:3501`. */
  readonly id: string;
  readonly name: string;
}

export interface MonthlyRateQuery {
  readonly classification: IpcaClassification;
  /** Category ids of `classification` to download. */
  readonly categoryIds: ReadonlyArray<string>;
  /** {@link NATIONAL_REGION} or a regional id; the national series always comes too. */
  readonly region: string;
  /** How many of the latest published months to download. */
  readonly months: number;
}

export type InflationFailureReason = 'offline' | 'provider_unavailable' | 'invalid_response';

export class InflationProviderError extends Error {
  constructor(readonly reason: InflationFailureReason) {
    super(`Inflation index unavailable: ${reason}`);
    this.name = 'InflationProviderError';
  }
}

/** Source of the official consumer price index by classification node. */
export interface InflationIndexProvider {
  getClassification(tableId: IpcaTableId): Promise<IpcaClassification>;
  getMonthlyRates(query: MonthlyRateQuery): Promise<MonthlyRate[]>;
  /** Areas with their own IPCA, besides the national index. */
  getRegions(): Promise<IpcaRegion[]>;
}

/** Splits a regional id into the territorial level and locality used by IBGE. */
export function parseIpcaRegion(region: string): { readonly level: string; readonly locality: string } | null {
  if (region === NATIONAL_REGION) return null;
  const match = /^(N\d+):(\d+)$/.exec(region);
  return match ? { level: match[1] as string, locality: match[2] as string } : null;
}

/** Used when no provider is configured: every call reports being offline. */
export const OFFLINE_INFLATION_INDEX_PROVIDER: InflationIndexProvider = {
  getClassification: () => Promise.reject(new InflationProviderError('offline')),
  getMonthlyRates: () => Promise.reject(new InflationProviderError('offline')),
  getRegions: () => Promise.reject(new InflationProviderError('offline')),
};
