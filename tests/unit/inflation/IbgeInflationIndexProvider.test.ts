import { InflationProviderError, IpcaClassification } from '../../../src/core/pricing/InflationIndexProvider';
import { IbgeInflationIndexProvider } from '../../../src/infrastructure/inflation/IbgeInflationIndexProvider';

type FetchResponse = { ok: boolean; status: number; json(): Promise<unknown> };

const jsonResponse = (status: number, body: unknown): FetchResponse => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const fetcherReturning = (body: unknown) => jest.fn(async (_url: string) => jsonResponse(200, body));

/** Shape of `GET /api/v3/agregados/7060/metadados`, trimmed. */
const METADATA = {
  id: 7060,
  nome: 'IPCA - Variação mensal, acumulada no ano, acumulada em 12 meses e peso mensal',
  variaveis: [
    { id: 66, nome: 'IPCA - Peso mensal', unidade: '%' },
    { id: 63, nome: 'IPCA - Variação mensal', unidade: '%' },
    { id: 2265, nome: 'IPCA - Variação acumulada em 12 meses', unidade: '%' },
  ],
  classificacoes: [
    {
      id: 315,
      nome: 'Geral, grupo, subgrupo, item e subitem',
      categorias: [
        { id: 7169, nome: 'Índice geral', unidade: null, nivel: -1 },
        { id: 7170, nome: '1.Alimentação e bebidas', unidade: null, nivel: 1 },
        { id: 7171, nome: '11.Alimentação no domicílio', unidade: null, nivel: 2 },
        { id: 7202, nome: '1103.Tubérculos, raízes e legumes', unidade: null, nivel: 3 },
        { id: 7205, nome: '1103003.Tomate', unidade: null, nivel: 4 },
      ],
    },
  ],
};

/** Shape of a values query for one national and one regional series. */
const VALUES = [{
  id: '63',
  variavel: 'IPCA - Variação mensal',
  unidade: '%',
  resultados: [
    {
      classificacoes: [{ id: '315', nome: 'Geral, grupo, subgrupo, item e subitem', categoria: { 7205: '1103003.Tomate' } }],
      series: [
        { localidade: { id: '1', nivel: { id: 'N1', nome: 'Brasil' }, nome: 'Brasil' }, serie: { 202609: '-3.15', 202610: '12.40', 202611: '-' } },
        { localidade: { id: '3501', nivel: { id: 'N7', nome: 'Região Metropolitana' }, nome: 'São Paulo - SP' }, serie: { 202610: '10.02', 202611: '...' } },
      ],
    },
  ],
}];

const CLASSIFICATION: IpcaClassification = { tableId: '7060', variableId: '63', classificationId: '315', nodes: [] };

async function reasonOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(InflationProviderError);
    return (error as InflationProviderError).reason;
  }
  throw new Error('expected the provider to fail');
}

describe('IbgeInflationIndexProvider', () => {
  it('reads the monthly-variation variable and the classification tree from the metadata', async () => {
    const fetcher = fetcherReturning(METADATA);
    const classification = await new IbgeInflationIndexProvider(fetcher).getClassification('7060');

    expect(fetcher.mock.calls[0]?.[0]).toBe('https://servicodados.ibge.gov.br/api/v3/agregados/7060/metadados');
    expect(classification).toMatchObject({ tableId: '7060', variableId: '63', classificationId: '315' });
    expect(classification.nodes.map((node) => [node.id, node.code, node.level])).toEqual([
      ['7169', '', 'general'], ['7170', '1', 'group'], ['7171', '11', 'subgroup'], ['7202', '1103', 'item'], ['7205', '1103003', 'subitem'],
    ]);
  });

  it('downloads national and regional series and skips missing values', async () => {
    const fetcher = fetcherReturning(VALUES);
    const rates = await new IbgeInflationIndexProvider(fetcher).getMonthlyRates({
      classification: CLASSIFICATION, categoryIds: ['7205'], region: 'N7:3501', months: 24,
    });

    expect(fetcher.mock.calls[0]?.[0]).toBe(
      'https://servicodados.ibge.gov.br/api/v3/agregados/7060/periodos/-24/variaveis/63?localidades=N1[all]|N7[3501]&classificacao=315[7205]',
    );
    expect(rates).toEqual([
      { tableId: '7060', region: 'BR', categoryId: '7205', month: '2026-09', ratePercent: -3.15 },
      { tableId: '7060', region: 'BR', categoryId: '7205', month: '2026-10', ratePercent: 12.4 },
      { tableId: '7060', region: 'N7:3501', categoryId: '7205', month: '2026-10', ratePercent: 10.02 },
    ]);
  });

  it('splits long category lists into several requests', async () => {
    const fetcher = fetcherReturning([]);
    const ids = Array.from({ length: 45 }, (_, index) => String(7000 + index));
    await new IbgeInflationIndexProvider(fetcher).getMonthlyRates({ classification: CLASSIFICATION, categoryIds: ids, region: 'BR', months: 3 });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]?.[0]).toContain('localidades=N1[all]&classificacao=315[7040,7041,7042,7043,7044]');
  });

  it('lists the areas with their own IPCA', async () => {
    const fetcher = fetcherReturning([
      { id: '5300108', nome: 'Brasília - DF', nivel: { id: 'N6', nome: 'Município' } },
      { id: '3501', nome: 'São Paulo - SP', nivel: { id: 'N7', nome: 'Região Metropolitana' } },
    ]);
    expect(await new IbgeInflationIndexProvider(fetcher).getRegions()).toEqual([
      { id: 'N6:5300108', name: 'Brasília - DF' },
      { id: 'N7:3501', name: 'São Paulo - SP' },
    ]);
  });

  it('classifies failures', async () => {
    const offline = new IbgeInflationIndexProvider(async () => { throw new TypeError('Network request failed'); });
    const serverError = new IbgeInflationIndexProvider(async () => jsonResponse(500, { message: 'erro' }));
    const notJson = new IbgeInflationIndexProvider(async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad'); } }));
    const noVariable = new IbgeInflationIndexProvider(async () => jsonResponse(200, { ...METADATA, variaveis: [] }));
    const notAList = new IbgeInflationIndexProvider(async () => jsonResponse(200, { error: true }));

    expect(await reasonOf(offline.getClassification('7060'))).toBe('offline');
    expect(await reasonOf(serverError.getClassification('7060'))).toBe('provider_unavailable');
    expect(await reasonOf(notJson.getClassification('7060'))).toBe('invalid_response');
    expect(await reasonOf(noVariable.getClassification('7060'))).toBe('invalid_response');
    expect(await reasonOf(notAList.getMonthlyRates({ classification: CLASSIFICATION, categoryIds: ['1'], region: 'BR', months: 1 }))).toBe('invalid_response');
  });
});
