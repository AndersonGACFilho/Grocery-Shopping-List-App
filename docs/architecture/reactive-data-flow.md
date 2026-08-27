# Reactive Data Flow

## 1. Single Source of Truth
Authoritative persistent state lives in the local SQLite database. Zustand reactive stores provide clean, localized presentation caches for reactive component re-rendering without storing duplicated business state.

## 2. User Action to Re-render Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as User
    participant UI as React Native UI
    participant Store as Zustand Store
    participant UseCase as Application Use Case
    participant Domain as Domain Service
    participant Repo as SQLite Repository
    participant DB as SQLite Database

    User->>UI: Selects items & taps Finalize Purchase
    UI->>Store: finalize(services)
    Store->>UseCase: FinalizePurchaseUseCase.execute(dto)
    UseCase->>Domain: CycleResolver.resolveBillingCycleDates(date, startDay)
    UseCase->>Domain: Calculators.calculatePurchaseTotal(items)
    UseCase->>Repo: Run in Database Transaction
    Repo->>DB: INSERT purchases, purchase_items, UPDATE product last prices
    DB-->>Repo: Transaction Committed
    Repo-->>UseCase: PurchaseWithItems
    UseCase-->>Store: Finalized Purchase
    Store->>Store: Clear draft state & reset checklist
    Store-->>UI: Reactive UI Re-render with updated Wallet & History
```

## 3. Live Checklist Reactivity
While walking through the grocery store:
1. When a user selects a product, `usePurchaseDraftStore` immediately calculates `itemTotal = quantity * unitPrice`.
2. The store automatically derives `currentPurchaseTotal = sum(itemTotals)`.
3. The sticky footer projects `projectedCycleTotal = alreadySpent + currentPurchaseTotal` and `projectedRemaining = cycleBudget - projectedCycleTotal` live, without hitting the database on every keystroke.

Screens also invalidate their repository-backed Zustand slices on tab focus, so
finalized purchases and product edits appear without a manual pull-to-refresh.
