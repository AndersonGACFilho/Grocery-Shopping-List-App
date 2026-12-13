/**
 * The IPCA classification tree (IBGE table 7060, classification 315) built
 * from metadata names such as "1103003.Tomate". No category id is hard-coded:
 * the hierarchy comes from the numeric prefix, so a basket update by IBGE is
 * picked up from fresh metadata.
 */
export type IpcaLevel = 'general' | 'group' | 'subgroup' | 'item' | 'subitem';

export interface IpcaNode {
  /** IBGE category id (the value used in API queries). */
  readonly id: string;
  /** Hierarchical code: 1 digit group, 2 subgroup, 4 item, 7 subitem; '' for the general index. */
  readonly code: string;
  readonly name: string;
  readonly level: IpcaLevel;
  readonly parentCode: string | null;
}

/** Subgroup "Alimentação no domicílio" (food at home). */
export const FOOD_AT_HOME_CODE = '11';

const LEVEL_BY_CODE_LENGTH: Record<number, IpcaLevel> = { 1: 'group', 2: 'subgroup', 4: 'item', 7: 'subitem' };
const PARENT_LENGTH: Record<number, number> = { 2: 1, 4: 2, 7: 4 };

export function parseIpcaNode(id: string, rawName: string): IpcaNode | null {
  const match = /^\s*(\d+)\s*\.\s*(.+?)\s*$/.exec(rawName);
  if (!match) {
    return /geral/i.test(rawName) ? { id, code: '', name: rawName.trim(), level: 'general', parentCode: null } : null;
  }
  const code = match[1] as string;
  const level = LEVEL_BY_CODE_LENGTH[code.length];
  if (!level) return null;
  const parentLength = PARENT_LENGTH[code.length];
  return {
    id,
    code,
    name: match[2] as string,
    level,
    parentCode: parentLength === undefined ? '' : code.slice(0, parentLength),
  };
}

export class IpcaTree {
  private readonly byId = new Map<string, IpcaNode>();
  private readonly byCode = new Map<string, IpcaNode>();

  constructor(nodes: ReadonlyArray<IpcaNode>) {
    for (const node of nodes) {
      this.byId.set(node.id, node);
      this.byCode.set(node.code, node);
    }
  }

  get size(): number {
    return this.byId.size;
  }

  nodes(): IpcaNode[] {
    return [...this.byId.values()];
  }

  get(id: string | null | undefined): IpcaNode | null {
    return id ? this.byId.get(id) ?? null : null;
  }

  parent(node: IpcaNode): IpcaNode | null {
    return node.parentCode === null ? null : this.byCode.get(node.parentCode) ?? null;
  }

  /** Food at home if present, else the general index. */
  aggregate(): IpcaNode | null {
    return this.byCode.get(FOOD_AT_HOME_CODE) ?? this.byCode.get('') ?? null;
  }

  /** The node and its ancestors, most specific first. */
  ancestry(id: string | null | undefined): IpcaNode[] {
    const chain: IpcaNode[] = [];
    let node = this.get(id);
    while (node) {
      chain.push(node);
      node = this.parent(node);
    }
    return chain;
  }
}
