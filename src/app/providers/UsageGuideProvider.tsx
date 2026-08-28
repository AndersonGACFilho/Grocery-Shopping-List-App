import React, { createContext, useContext, useMemo, useState } from 'react';
import { UsageGuide } from '../../shared/components/UsageGuide';

interface UsageGuideContextValue { readonly openGuide: () => void; }
const UsageGuideContext = createContext<UsageGuideContextValue | null>(null);

export const UsageGuideProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const value = useMemo(() => ({ openGuide: () => setIsOpen(true) }), []);
  return (
    <UsageGuideContext.Provider value={value}>
      {children}
      <UsageGuide visible={isOpen} onClose={() => setIsOpen(false)} />
    </UsageGuideContext.Provider>
  );
};

export function useUsageGuide(): UsageGuideContextValue {
  const context = useContext(UsageGuideContext);
  if (!context) throw new Error('useUsageGuide must be used within a UsageGuideProvider');
  return context;
}
