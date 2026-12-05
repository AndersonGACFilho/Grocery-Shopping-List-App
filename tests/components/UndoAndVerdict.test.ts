import i18n from '../../src/app/i18n/i18n';
import { describeComparison, differencePercent } from '../../src/modules/markets/presentation/priceVerdict';
import { deferWithUndo, offerUndo } from '../../src/shared/presentation/undo';
import { SNACKBAR_WITH_ACTION_DURATION_MS, useSnackbarStore } from '../../src/shared/presentation/useSnackbarStore';

describe('undo snackbars', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    useSnackbarStore.getState().dismiss();
    jest.useRealTimers();
  });

  it('offers to revert a change that already happened', () => {
    const undo = jest.fn();
    offerUndo('Item removed', 'Undo', undo);

    useSnackbarStore.getState().current?.onAction?.();
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it('commits a deferred deletion only when the snackbar time runs out', () => {
    const commit = jest.fn();
    const undo = jest.fn();
    deferWithUndo('List deleted', 'Undo', commit, undo);

    jest.advanceTimersByTime(SNACKBAR_WITH_ACTION_DURATION_MS - 1);
    expect(commit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(undo).not.toHaveBeenCalled();
  });

  it('never commits a deferred deletion that was undone', () => {
    const commit = jest.fn();
    const undo = jest.fn();
    deferWithUndo('List deleted', 'Undo', commit, undo);

    useSnackbarStore.getState().current?.onAction?.();
    jest.advanceTimersByTime(SNACKBAR_WITH_ACTION_DURATION_MS * 2);
    expect(undo).toHaveBeenCalledTimes(1);
    expect(commit).not.toHaveBeenCalled();
  });
});

describe('price comparison wording', () => {
  afterEach(async () => {
    await i18n.changeLanguage('pt-BR');
  });

  const assessment = (verdict: 'cheaper' | 'more_expensive' | 'equivalent' | 'inconclusive' | 'not_comparable', deltaLog: number) => ({
    deltaLog, standardError: 0.01, low: deltaLog - 0.02, high: deltaLog + 0.02, verdict, probabilityACheaper: 0.9,
  });

  it('turns a log difference into a whole percentage', () => {
    expect(differencePercent(Math.log(1.04))).toBe(4);
    expect(differencePercent(-Math.log(1.1))).toBe(10);
  });

  it('describes each verdict with a tone in both languages', async () => {
    await i18n.changeLanguage('pt-BR');
    expect(describeComparison(assessment('cheaper', -Math.log(1.06)), i18n.t)).toEqual({ label: '~6% mais barato', tone: 'good' });
    expect(describeComparison(assessment('more_expensive', Math.log(1.06)), i18n.t)).toEqual({ label: '~6% mais caro', tone: 'bad' });

    await i18n.changeLanguage('en');
    expect(describeComparison(assessment('equivalent', 0.001), i18n.t).tone).toBe('neutral');
    expect(describeComparison(assessment('not_comparable', 0), i18n.t).label).not.toContain('verdict.');
  });
});
