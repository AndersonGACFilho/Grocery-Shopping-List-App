import { PriceRecord } from '../../../src/core/domain/entities';
import { IpcaNode, parseIpcaNode } from '../../../src/core/pricing/IpcaTree';
import { MonthlyRate } from '../../../src/core/pricing/Deflator';
import { monthFromIndex, monthIndex } from '../../../src/core/date/LocalDate';
import { seededRandom } from '../../../src/core/pricing/RobustStats';

/** Shape of IBGE table 7060 classification 315 metadata names. */
export const IPCA_METADATA: ReadonlyArray<[string, string]> = [
  ['7169', 'Índice geral'],
  ['7170', '1.Alimentação e bebidas'],
  ['7171', '11.Alimentação no domicílio'],
  ['7172', '1101.Cereais, leguminosas e oleaginosas'],
  ['7173', '1101002.Arroz'],
  ['7175', '1101009.Feijão - carioca (rajado)'],
  ['7190', '1103.Tubérculos, raízes e legumes'],
  ['7193', '1103003.Tomate'],
  ['7195', '1103004.Batata-inglesa'],
  ['7200', '1106.Frutas'],
  ['7201', '1106001.Banana-prata'],
  ['7202', '1106002.Banana-d\'água'],
  ['7205', '1106008.Limão'],
  ['7220', '1111.Leites e derivados'],
  ['7221', '1111004.Leite longa vida'],
  ['7225', '1111006.Queijo'],
  ['7300', '1116.Enlatados e conservas'],
  ['7301', '1116005.Molho de tomate'],
  ['7600', '2.Habitação'],
  ['7610', '22.Artigos de limpeza'],
  ['7611', '2201.Artigos de limpeza'],
  ['7612', '2201004.Detergente'],
  ['8000', '6.Saúde e cuidados pessoais'],
  ['8010', '63.Higiene pessoal'],
  ['8011', '6301.Higiene pessoal'],
  ['8012', '6301001.Sabonete'],
];

export const IPCA_NODES: IpcaNode[] = IPCA_METADATA
  .map(([id, name]) => parseIpcaNode(id, name))
  .filter((node): node is IpcaNode => node !== null);

export function monthlyRates(categoryId: string, fromMonth: string, toMonth: string, ratePercent: number | ((month: string) => number), region = 'BR', tableId: '7060' | '7062' = '7060'): MonthlyRate[] {
  const rates: MonthlyRate[] = [];
  for (let index = monthIndex(fromMonth); index <= monthIndex(toMonth); index += 1) {
    const month = monthFromIndex(index);
    rates.push({ tableId, region, categoryId, month, ratePercent: typeof ratePercent === 'number' ? ratePercent : ratePercent(month) });
  }
  return rates;
}

let counter = 0;
export function priceRecord(overrides: Partial<PriceRecord> & Pick<PriceRecord, 'productId' | 'recordedOn' | 'normalizedPriceInMinorUnits'>): PriceRecord {
  counter += 1;
  return {
    id: `r${counter}`,
    marketId: 'A',
    purchaseId: null,
    source: 'purchase',
    unitPriceInMinorUnits: overrides.normalizedPriceInMinorUnits,
    currencyCode: 'BRL',
    quantity: 1,
    measureUnit: 'un',
    packageSize: null,
    packageUnit: null,
    normalizedUnit: 'un',
    promotionFlag: null,
    priceCondition: null,
    createdAt: overrides.recordedOn,
    ...overrides,
  };
}

export interface SyntheticWorld {
  readonly records: PriceRecord[];
  readonly marketLevels: Record<string, number>;
  readonly rates: MonthlyRate[];
}

/**
 * One trip a month, rotating markets, 15 of 30 products per trip, monthly
 * inflation known through the IPCA aggregate, Gaussian noise.
 */
export function syntheticWorld(options: {
  readonly months: number;
  readonly markets: Record<string, number>;
  readonly noise?: number;
  readonly interaction?: number;
  readonly inflationPercent?: number;
  readonly seed?: number;
  readonly products?: number;
  readonly perTrip?: number;
}): SyntheticWorld {
  const random = seededRandom(options.seed ?? 7);
  const gaussian = () => {
    const u = Math.max(1e-12, random());
    const v = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const productCount = options.products ?? 30;
  const perTrip = options.perTrip ?? 15;
  const marketIds = Object.keys(options.markets);
  const productLevels = Array.from({ length: productCount }, () => Math.log(300 + random() * 3000));
  const interactions = new Map<string, number>();
  const records: PriceRecord[] = [];
  const startMonth = monthIndex('2025-01');
  const inflation = (options.inflationPercent ?? 0.5) / 100;
  for (let trip = 0; trip < options.months; trip += 1) {
    const month = startMonth + trip;
    const marketId = marketIds[trip % marketIds.length] as string;
    const chosen = new Set<number>();
    while (chosen.size < perTrip) chosen.add(Math.floor(random() * productCount));
    for (const product of chosen) {
      const key = `${product}#${marketId}`;
      if (!interactions.has(key)) interactions.set(key, gaussian() * (options.interaction ?? 0.02));
      const logPrice = (productLevels[product] as number) + (options.markets[marketId] as number)
        + (interactions.get(key) as number) + trip * Math.log1p(inflation) + gaussian() * (options.noise ?? 0.03);
      records.push(priceRecord({
        productId: `p${product}`, marketId, recordedOn: `${monthFromIndex(month)}-10`,
        normalizedPriceInMinorUnits: Math.round(Math.exp(logPrice)),
      }));
    }
  }
  const lastMonth = monthFromIndex(startMonth + options.months - 1);
  return { records, marketLevels: options.markets, rates: monthlyRates('7171', '2025-01', lastMonth, options.inflationPercent ?? 0.5) };
}
