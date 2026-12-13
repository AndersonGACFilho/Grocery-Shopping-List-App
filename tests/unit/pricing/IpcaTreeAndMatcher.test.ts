import { IpcaTree, parseIpcaNode } from '../../../src/core/pricing/IpcaTree';
import { matchCategoryToNode, matchProductToSubitem, nameTokens, searchIpcaNodes } from '../../../src/core/pricing/IpcaMatcher';
import { IPCA_NODES } from './fixtures';

describe('IpcaTree', () => {
  it('parses levels and parents from the hierarchical prefix', () => {
    expect(parseIpcaNode('7193', '1103003.Tomate')).toEqual({ id: '7193', code: '1103003', name: 'Tomate', level: 'subitem', parentCode: '1103' });
    expect(parseIpcaNode('7171', '11.Alimentação no domicílio')).toMatchObject({ level: 'subgroup', parentCode: '1' });
    expect(parseIpcaNode('7170', '1.Alimentação e bebidas')).toMatchObject({ level: 'group', parentCode: '' });
    expect(parseIpcaNode('7169', 'Índice geral')).toMatchObject({ level: 'general', parentCode: null });
    expect(parseIpcaNode('1', 'Sem código')).toBeNull();
  });

  it('walks the ancestry and finds the food-at-home aggregate', () => {
    const tree = new IpcaTree(IPCA_NODES);
    expect(tree.ancestry('7193').map((node) => node.name)).toEqual([
      'Tomate', 'Tubérculos, raízes e legumes', 'Alimentação no domicílio', 'Alimentação e bebidas', 'Índice geral',
    ]);
    expect(tree.aggregate()?.id).toBe('7171');
    expect(new IpcaTree(IPCA_NODES.filter((node) => node.code !== '11')).aggregate()?.level).toBe('general');
  });
});

describe('IpcaMatcher', () => {
  it('normalizes accents, hyphens and simple plurals', () => {
    expect(nameTokens('Limões Tahiti')).toEqual(['limao', 'tahiti']);
    expect(nameTokens('Banana-prata 1kg')).toEqual(['banana', 'prata']);
  });

  it.each([
    ['Tomate italiano', 'Tomate'],
    ['tomates', 'Tomate'],
    ['Banana prata', 'Banana-prata'],
    ['Limões', 'Limão'],
    ['Leite longa vida integral 1L', 'Leite longa vida'],
    ['Arroz branco tipo 1 5kg', 'Arroz'],
    ['Molho de tomate tradicional', 'Molho de tomate'],
  ])('matches "%s" to the subitem "%s"', (productName, subitem) => {
    expect(matchProductToSubitem(productName, IPCA_NODES)?.node.name).toBe(subitem);
  });

  it('requires the head noun to match', () => {
    expect(matchProductToSubitem('Extrato de tomate', IPCA_NODES)).toBeNull();
    expect(matchProductToSubitem('Pão francês', IPCA_NODES)).toBeNull();
  });

  it('returns null when two subitems match equally', () => {
    expect(matchProductToSubitem('Banana', IPCA_NODES)).toBeNull();
  });

  it('suggests a node for categories', () => {
    expect(matchCategoryToNode('Limpeza', IPCA_NODES)?.node.code).toBe('2201');
    expect(matchCategoryToNode('Higiene', IPCA_NODES)?.node.code).toBe('6301');
    expect(matchCategoryToNode('Frutas', IPCA_NODES)?.node.code).toBe('1106');
    expect(matchCategoryToNode('Diversos', IPCA_NODES)).toBeNull();
  });

  it('searches nodes by prefix', () => {
    expect(searchIpcaNodes('bana', IPCA_NODES).map((node) => node.name)).toEqual(['Banana-prata', 'Banana-d\'água']);
    expect(searchIpcaNodes('', IPCA_NODES)).toEqual([]);
  });
});
