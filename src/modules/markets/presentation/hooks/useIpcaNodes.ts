import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { IpcaNode } from '../../../../core/pricing/IpcaTree';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';

/** IPCA node id → node, to show the name of a mapping. */
export function useIpcaNodes(): ReadonlyMap<string, IpcaNode> {
  const services = useAppServices();
  const [nodes, setNodes] = useState<ReadonlyMap<string, IpcaNode>>(new Map());
  useFocusEffect(useCallback(() => {
    void services.markets.getIpcaNodes.execute()
      .then((list) => setNodes(new Map(list.map((node) => [node.id, node]))))
      .catch(() => undefined);
  }, [services]));
  return nodes;
}
