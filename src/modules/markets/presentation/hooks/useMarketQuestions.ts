import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { MarketAnswer, MarketQuestion } from '../../application/MarketLookupUseCases';

export interface MarketQuestions {
  readonly questions: ReadonlyArray<MarketQuestion>;
  readonly answer: (lookupId: string, answer: MarketAnswer) => Promise<void>;
  readonly reload: () => void;
}

/** Purchases saved without a market whose queued shop lookup can now be answered. */
export function useMarketQuestions(): MarketQuestions {
  const services = useAppServices();
  const [questions, setQuestions] = useState<ReadonlyArray<MarketQuestion>>([]);

  const reload = useCallback(() => {
    void services.markets.getMarketQuestions.execute().then(setQuestions).catch(() => undefined);
  }, [services]);

  useFocusEffect(reload);

  const answer = async (lookupId: string, value: MarketAnswer) => {
    await services.markets.answerMarketQuestion.execute(lookupId, value);
    reload();
  };

  return { questions, answer, reload };
}
