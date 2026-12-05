import { resources } from '../../src/app/i18n/i18n';

function keysOf(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keysOf(child, prefix ? `${prefix}.${key}` : key));
}

describe('i18n resources', () => {
  it('has the same keys in pt-BR and en for every namespace', () => {
    const namespaces = Object.keys(resources['pt-BR']) as Array<keyof typeof resources['pt-BR']>;
    expect(Object.keys(resources.en).sort()).toEqual([...namespaces].sort());
    for (const namespace of namespaces) {
      const pt = keysOf(resources['pt-BR'][namespace]).sort();
      const en = keysOf(resources.en[namespace]).sort();
      expect({ namespace, keys: en }).toEqual({ namespace, keys: pt });
    }
  });
});
