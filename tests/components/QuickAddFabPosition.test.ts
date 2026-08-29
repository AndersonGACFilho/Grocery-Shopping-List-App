import { useQuickAddFabStore } from '../../src/shared/presentation/useQuickAddFabStore';

describe('quick-add FAB session position', () => {
  afterEach(() => {
    useQuickAddFabStore.setState({ position: { xRatio: 0.92, yRatio: 0.82 } });
  });

  it('keeps the last normalized position for the next mounted tab', () => {
    useQuickAddFabStore.getState().setPosition({ xRatio: 0.25, yRatio: 0.4 });

    expect(useQuickAddFabStore.getState().position).toEqual({ xRatio: 0.25, yRatio: 0.4 });
  });
});
