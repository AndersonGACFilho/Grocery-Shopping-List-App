import {
  WalletRepository,
  CycleRepository,
  PurchaseRepository,
  ProductRepository,
  CategoryRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { Wallet, BillingCycle, CycleSummary } from '../../../core/domain/entities';
import { AppClock } from '../../../core/date/AppClock';
import { resolveBillingCycleDates, generateCycleId } from '../../../core/domain/CycleResolver';
import { aggregateCycleHistory } from '../../../core/domain/HistoryAggregator';
import { InvalidBudgetError, InvalidCycleStartDayError } from '../../../core/errors/DomainErrors';
import { CurrencyCode, MoneyInCents } from '../../../core/money/Money';
import { ChangeCycleClosingDayUseCase } from '../../cycles/application/ChangeCycleClosingDayUseCase';

export interface WalletDashboardData {
  readonly wallet: Wallet;
  readonly currentCycle: BillingCycle;
  readonly summary: CycleSummary;
}

export class GetWalletSummaryUseCase {
  constructor(
    private walletRepo: WalletRepository,
    private cycleRepo: CycleRepository,
    private purchaseRepo: PurchaseRepository,
    private productRepo: ProductRepository,
    private categoryRepo: CategoryRepository,
    private clock: AppClock
  ) {}

  async execute(): Promise<WalletDashboardData> {
    let wallet = await this.walletRepo.getWallet();
    const today = this.clock.today();

    if (!wallet) {
      // Initialize default wallet (R$ 1.200,00 budget, cycle starts on day 10)
      wallet = {
        id: 'default_wallet',
        name: 'Groceries',
        defaultBudgetInCents: 120000,
        cycleStartDay: 10,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        currencyCode: 'BRL',
      };
      await this.walletRepo.saveWallet(wallet);
    }

    // Resolve current billing cycle
    const { startDate, endDate } = resolveBillingCycleDates(today, wallet.cycleStartDay);
    const cycleId = generateCycleId(startDate, endDate);

    let currentCycle = await this.cycleRepo.getCycleById(cycleId);
    if (!currentCycle) {
      // Snapshot the wallet's default budget for this new cycle
      currentCycle = {
        id: cycleId,
        walletId: wallet.id,
        startDate: startDate.toString(),
        endDate: endDate.toString(),
        budgetInCents: wallet.defaultBudgetInCents,
        createdAt: new Date().toISOString(),
        currencyCode: wallet.currencyCode ?? 'BRL',
      };
      await this.cycleRepo.createCycle(currentCycle);
    }

    const purchases = await this.purchaseRepo.getPurchasesByCycleId(cycleId);
    const products = await this.productRepo.getAllProducts();
    const categories = await this.categoryRepo.getAllCategories();

    const summary = aggregateCycleHistory(currentCycle, purchases, products, categories);

    return {
      wallet,
      currentCycle,
      summary,
    };
  }
}

export interface UpdateWalletConfigDto {
  readonly name?: string;
  readonly defaultBudgetInCents?: MoneyInCents;
  readonly cycleStartDay?: number;
  readonly currencyCode?: CurrencyCode;
}

export class UpdateWalletConfigUseCase {
  constructor(
    private walletRepo: WalletRepository,
    private cycleRepo: CycleRepository,
    private clock: AppClock,
    private purchaseRepo?: PurchaseRepository,
    private dbDriver?: import('../../../infrastructure/database/driver/DatabaseDriver').DatabaseDriver,
  ) {}

  async execute(dto: UpdateWalletConfigDto): Promise<Wallet> {
    const existing = await this.walletRepo.getWallet();
    const now = new Date().toISOString();

    const defaultBudget = dto.defaultBudgetInCents ?? existing?.defaultBudgetInCents ?? 120000;
    const budgetWasChanged = dto.defaultBudgetInCents !== undefined
      && dto.defaultBudgetInCents !== (existing?.defaultBudgetInCents ?? 120000);
    const cycleStartDay = dto.cycleStartDay ?? existing?.cycleStartDay ?? 10;
    const name = dto.name !== undefined ? dto.name.trim() : (existing?.name ?? 'Groceries');

    if (defaultBudget < 0) {
      throw new InvalidBudgetError(defaultBudget);
    }
    if (!Number.isInteger(cycleStartDay) || cycleStartDay < 1 || cycleStartDay > 31) {
      throw new InvalidCycleStartDayError(cycleStartDay);
    }

    const updatedWallet: Wallet = {
      id: existing?.id ?? 'default_wallet',
      name,
      defaultBudgetInCents: defaultBudget,
      cycleStartDay,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      currencyCode: dto.currencyCode ?? existing?.currencyCode ?? 'BRL',
    };

    if (existing && existing.cycleStartDay !== updatedWallet.cycleStartDay && this.purchaseRepo && this.dbDriver) {
      await new ChangeCycleClosingDayUseCase(
        this.walletRepo,
        this.cycleRepo,
        this.purchaseRepo,
        this.dbDriver,
        this.clock,
      ).execute(updatedWallet, updatedWallet.cycleStartDay);
    } else {
      await this.walletRepo.saveWallet(updatedWallet);
    }

    // If cycleStartDay or budget changed, ensure current cycle reflects prospectively
    const today = this.clock.today();
    const { startDate, endDate } = resolveBillingCycleDates(today, updatedWallet.cycleStartDay);
    const currentCycleId = generateCycleId(startDate, endDate);

    const existingCurrentCycle = await this.cycleRepo.getCycleById(currentCycleId);
    if (!existingCurrentCycle) {
      await this.cycleRepo.createCycle({
        id: currentCycleId,
        walletId: updatedWallet.id,
        startDate: startDate.toString(),
        endDate: endDate.toString(),
        budgetInCents: updatedWallet.defaultBudgetInCents,
        createdAt: now,
        currencyCode: updatedWallet.currencyCode ?? 'BRL',
      });
    } else if (
      budgetWasChanged
      && existingCurrentCycle.budgetInCents !== updatedWallet.defaultBudgetInCents
    ) {
      // The settings screen edits the active cycle's budget, not only the
      // default copied into future cycles. Historical cycles remain untouched.
      await this.cycleRepo.updateCycle({
        ...existingCurrentCycle,
        budgetInCents: updatedWallet.defaultBudgetInCents,
      });
    }

    return updatedWallet;
  }
}
