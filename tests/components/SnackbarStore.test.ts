import {
  SNACKBAR_DURATION_MS,
  SNACKBAR_WITH_ACTION_DURATION_MS,
  useSnackbarStore,
} from '../../src/shared/presentation/useSnackbarStore';

describe('useSnackbarStore', () => {
  afterEach(() => useSnackbarStore.getState().dismiss());

  it('shows one message at a time, giving actions more time', () => {
    const store = useSnackbarStore.getState();
    store.show({ text: 'Saved' });
    expect(useSnackbarStore.getState().current).toMatchObject({ text: 'Saved', durationMs: SNACKBAR_DURATION_MS });

    const undo = jest.fn();
    store.show({ text: 'Item removed', actionLabel: 'Undo', onAction: undo });
    expect(useSnackbarStore.getState().current).toMatchObject({ text: 'Item removed', durationMs: SNACKBAR_WITH_ACTION_DURATION_MS });
  });

  it('only dismisses the message it was asked to', () => {
    const store = useSnackbarStore.getState();
    const first = store.show({ text: 'First' });
    const second = store.show({ text: 'Second' });

    store.dismiss(first);
    expect(useSnackbarStore.getState().current?.id).toBe(second);
    store.dismiss(second);
    expect(useSnackbarStore.getState().current).toBeNull();
  });
});
