import { create } from 'zustand';
import { Wallet, BillingCycle, CycleSummary } from '../../../core/domain/entities';
import { AppServices } from '../../../app/bootstrap/AppContainer';
import { UpdateWalletConfigDto } from '../application/WalletUseCases';

interface WalletState {
  wallet: Wallet | null;
  currentCycle: BillingCycle | null;
  summary: CycleSummary | null;
  isLoading: boolean;
  error: string | null;
  loadWallet: (services: AppServices) => Promise<void>;
  updateConfig: (services: AppServices, dto: UpdateWalletConfigDto) => Promise<void>;
}

export const useWalletStore = create<WalletState>((set) => ({
  wallet: null,
  currentCycle: null,
  summary: null,
  isLoading: false,
  error: null,

  loadWallet: async (services: AppServices) => {
    set({ isLoading: true, error: null });
    try {
      const data = await services.getWalletSummaryUseCase.execute();
      set({
        wallet: data.wallet,
        currentCycle: data.currentCycle,
        summary: data.summary,
        isLoading: false,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load wallet';
      set({ error: msg, isLoading: false });
    }
  },

  updateConfig: async (services: AppServices, dto: UpdateWalletConfigDto) => {
    set({ isLoading: true, error: null });
    try {
      await services.updateWalletConfigUseCase.execute(dto);
      const data = await services.getWalletSummaryUseCase.execute();
      set({
        wallet: data.wallet,
        currentCycle: data.currentCycle,
        summary: data.summary,
        isLoading: false,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update wallet';
      set({ error: msg, isLoading: false });
      throw err;
    }
  },
}));
