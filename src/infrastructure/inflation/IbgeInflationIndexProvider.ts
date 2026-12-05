import { MonthlyRate, NATIONAL_REGION } from '../../core/pricing/Deflator';
import {
  InflationIndexProvider,
  InflationProviderError,
  IpcaClassification,
  IpcaRegion,
  IpcaTableId,
  MonthlyRateQuery,
  parseIpcaRegion,
} from '../../core/pricing/InflationIndexProvider';
import { IpcaNode, parseIpcaNode } from '../../core/pricing/IpcaTree';
import { HttpFetcher, NetworkUnavailableError, defaultHttpFetcher, requestJson } from '../http/fetchWithTimeout';

const BASE_URL = 'https://servicodados.ibge.gov.br/api/v3/agregados';
const TIMEOUT_MS = 10000;
/** Keeps query strings short: category ids per request. */
const CATEGORIES_PER_REQUEST = 40;
const MONTHLY_VARIATION = /varia[çc][ãa]o mensal/i;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asText = (value: unknown): string | null => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : null);

/**
 * IBGE aggregates API v3 (public, no key). Nothing is hard-coded but the
 * table numbers: the monthly-variation variable, the classification and its
 * categories come from each table's metadata, so a basket revision is picked
 * up from fresh metadata.
 *
 * - `GET /agregados/<table>/metadados`
 * - `GET /agregados/<table>/periodos/-<n>/variaveis/<var>?localidades=N1[all]|<level>[<id>]&classificacao=<cls>[<ids>]`
 * - `GET /agregados/7060/localidades/N7|N6`
 */
export class IbgeInflationIndexProvider implements InflationIndexProvider {
  constructor(private readonly fetcher: HttpFetcher = defaultHttpFetcher) {}

  async getClassification(tableId: IpcaTableId): Promise<IpcaClassification> {
    const body = await this.get(`${BASE_URL}/${tableId}/metadados`);
    if (!isObject(body)) throw new InflationProviderError('invalid_response');
    const variable = asArray(body.variaveis).find((candidate) => isObject(candidate) && MONTHLY_VARIATION.test(asText(candidate.nome) ?? ''));
    const variableId = isObject(variable) ? asText(variable.id) : null;
    let best: { id: string; nodes: IpcaNode[] } | null = null;
    for (const classification of asArray(body.classificacoes)) {
      if (!isObject(classification)) continue;
      const id = asText(classification.id);
      if (!id) continue;
      const nodes = asArray(classification.categorias).flatMap((category) => {
        if (!isObject(category)) return [];
        const categoryId = asText(category.id);
        const name = asText(category.nome);
        const node = categoryId && name ? parseIpcaNode(categoryId, name) : null;
        return node ? [node] : [];
      });
      if (!best || nodes.length > best.nodes.length) best = { id, nodes };
    }
    if (!variableId || !best || best.nodes.length === 0) throw new InflationProviderError('invalid_response');
    return { tableId, variableId, classificationId: best.id, nodes: best.nodes };
  }

  async getMonthlyRates(query: MonthlyRateQuery): Promise<MonthlyRate[]> {
    const { classification, categoryIds, region, months } = query;
    if (categoryIds.length === 0) return [];
    const regional = parseIpcaRegion(region);
    const localities = regional ? `N1[all]|${regional.level}[${regional.locality}]` : 'N1[all]';
    const rates: MonthlyRate[] = [];
    for (let start = 0; start < categoryIds.length; start += CATEGORIES_PER_REQUEST) {
      const ids = categoryIds.slice(start, start + CATEGORIES_PER_REQUEST).join(',');
      const url = `${BASE_URL}/${classification.tableId}/periodos/-${Math.max(1, Math.round(months))}/variaveis/${classification.variableId}`
        + `?localidades=${localities}&classificacao=${classification.classificationId}[${ids}]`;
      rates.push(...parseRates(classification.tableId, await this.get(url)));
    }
    return rates;
  }

  async getRegions(): Promise<IpcaRegion[]> {
    const body = await this.get(`${BASE_URL}/7060/localidades/N7|N6`);
    if (!Array.isArray(body)) throw new InflationProviderError('invalid_response');
    return body.flatMap((locality) => {
      if (!isObject(locality) || !isObject(locality.nivel)) return [];
      const id = asText(locality.id);
      const level = asText(locality.nivel.id);
      const name = asText(locality.nome);
      return id && level && name ? [{ id: `${level}:${id}`, name }] : [];
    }).sort((a, b) => a.name.localeCompare(b.name));
  }

  private async get(url: string): Promise<unknown> {
    let response;
    try {
      response = await requestJson(this.fetcher, url, { timeoutMs: TIMEOUT_MS });
    } catch (error) {
      if (error instanceof NetworkUnavailableError) throw new InflationProviderError('offline');
      throw error;
    }
    if (!response.ok) throw new InflationProviderError('provider_unavailable');
    if (response.body.kind !== 'json') throw new InflationProviderError('invalid_response');
    return response.body.value;
  }
}

/** `[{ resultados: [{ classificacoes: [{ categoria: { id: name } }], series: [{ localidade, serie: { YYYYMM: "0.42" } }] }] }]` */
function parseRates(tableId: IpcaTableId, body: unknown): MonthlyRate[] {
  if (!Array.isArray(body)) throw new InflationProviderError('invalid_response');
  const rates: MonthlyRate[] = [];
  for (const variable of body) {
    if (!isObject(variable)) continue;
    for (const result of asArray(variable.resultados)) {
      if (!isObject(result)) continue;
      const classification = asArray(result.classificacoes).find(isObject);
      const categoryId = isObject(classification) && isObject(classification.categoria)
        ? Object.keys(classification.categoria)[0] ?? null
        : null;
      if (!categoryId) continue;
      for (const series of asArray(result.series)) {
        if (!isObject(series) || !isObject(series.localidade) || !isObject(series.serie)) continue;
        const region = regionOf(series.localidade);
        if (!region) continue;
        for (const [period, value] of Object.entries(series.serie)) {
          const month = /^(\d{4})(\d{2})$/.exec(period);
          const text = asText(value);
          // "-", "..." and "X" mark values that are missing or withheld.
          if (!month || text === null || !/^-?\d+(\.\d+)?$/.test(text.trim())) continue;
          rates.push({ tableId, region, categoryId, month: `${month[1]}-${month[2]}`, ratePercent: Number(text) });
        }
      }
    }
  }
  return rates;
}

function regionOf(locality: Json): string | null {
  const level = isObject(locality.nivel) ? asText(locality.nivel.id) : null;
  const id = asText(locality.id);
  if (!level || !id) return null;
  return level === 'N1' ? NATIONAL_REGION : `${level}:${id}`;
}
