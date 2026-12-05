import { IpcaNode } from './IpcaTree';

/**
 * Suggests the IPCA node for a product or category from its name. Product
 * names (user content) are compared with subitem names without accents,
 * hyphens or simple plurals. The head noun must match ("Molho de tomate" is
 * not the subitem "Tomate"). Suggestions only apply after user confirmation.
 */
const STOPWORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'em', 'e', 'com', 'a', 'o', 'para', 'tipo', 'kg', 'g', 'ml', 'l', 'un']);

function singular(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('oes') || word.endsWith('aes')) return `${word.slice(0, -3)}ao`;
  if (word.endsWith('ns')) return `${word.slice(0, -2)}m`;
  if (word.endsWith('is') && word.length > 4) return `${word.slice(0, -2)}l`;
  if (word.endsWith('es') && /[rzs]es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

export function nameTokens(name: string): string[] {
  return name
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((token) => token.length > 0 && !STOPWORDS.has(token) && !/^\d/.test(token))
    .map(singular);
}

export interface IpcaMatch {
  readonly node: IpcaNode;
  readonly score: number;
}

/** Best subitem for a product name, or null when there is no clear match. */
export function matchProductToSubitem(productName: string, nodes: ReadonlyArray<IpcaNode>): IpcaMatch | null {
  const product = nameTokens(productName);
  const head = product[0];
  if (!head) return null;
  const productSet = new Set(product);
  const matches = nodes
    .filter((node) => node.level === 'subitem')
    .map((node) => ({ node, tokens: nameTokens(node.name) }))
    .filter(({ tokens }) => tokens[0] === head && tokens.every((token) => productSet.has(token)))
    .map(({ node, tokens }) => ({ node, score: tokens.length }))
    .sort((a, b) => b.score - a.score || a.node.name.length - b.node.name.length);
  const [best, second] = matches;
  if (!best) return null;
  if (second && second.score === best.score) return null; // ambiguous
  return best;
}

/** Best non-subitem node for a category name (e.g. "Limpeza" → "Artigos de limpeza"). */
export function matchCategoryToNode(categoryName: string, nodes: ReadonlyArray<IpcaNode>): IpcaMatch | null {
  const category = nameTokens(categoryName).filter((token) => token.length >= 4);
  if (category.length === 0) return null;
  const matches = nodes
    .filter((node) => node.level !== 'subitem' && node.level !== 'general')
    .map((node) => {
      const tokens = new Set(nameTokens(node.name));
      return { node, score: category.filter((token) => tokens.has(token)).length };
    })
    .filter((match) => match.score > 0)
    // Prefer the most specific level, then the shortest name.
    .sort((a, b) => b.score - a.score || b.node.code.length - a.node.code.length || a.node.name.length - b.node.name.length);
  return matches[0] ?? null;
}

/** Simple search for the IPCA picker. */
export function searchIpcaNodes(query: string, nodes: ReadonlyArray<IpcaNode>, limit = 30): IpcaNode[] {
  const tokens = nameTokens(query);
  if (tokens.length === 0) return [];
  return nodes
    .filter((node) => {
      const nodeTokens = nameTokens(node.name);
      return tokens.every((token) => nodeTokens.some((candidate) => candidate.startsWith(token)));
    })
    .sort((a, b) => a.name.length - b.name.length)
    .slice(0, limit);
}
