# Architecture Diagrams

## 1. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph Presentation["Presentation Layer (React Native)"]
        UI["React Screens & Components"]
        Zustand["Zustand Reactive Stores"]
    end

    subgraph Application["Application Layer (Use Cases)"]
        WalletUC["Wallet Use Cases"]
        PurchaseUC["Purchase Finalize Use Case"]
        HistoryUC["History & Excel Use Cases"]
        ImportUC["Backup & Sync Use Cases"]
    end

    subgraph Domain["Domain Layer (Pure Business Logic)"]
        CycleResolver["Cycle Resolver & Date Clamping"]
        MoneyMath["Money Math (Integer Cents)"]
        Aggregator["History Aggregator"]
        Retention["Cycle Retention Policy"]
        MergePlan["Import Merge Planner"]
    end

    subgraph Contracts["Repository Interfaces"]
        IWallet["WalletRepository"]
        ICycle["CycleRepository"]
        IProduct["ProductRepository"]
        ICategory["CategoryRepository"]
        IPurchase["PurchaseRepository"]
    end

    subgraph Infrastructure["Infrastructure Layer"]
        Driver["DatabaseDriver (SQLite)"]
        SqliteRepos["SQLite Repositories"]
        Migrations["Versioned Migrations"]
        XlsxExporter["XlsxCycleExporter"]
        JsonBackup["JsonBackupExporter / Importer"]
    end

    UI --> Zustand
    Zustand --> Application
    Application --> Domain
    Application --> Contracts
    SqliteRepos -.-> Contracts
    SqliteRepos --> Driver
    Driver --> Migrations
```

## 2. Domain Relationship Diagram

```mermaid
flowchart TD
    Wallet["Wallet\n(id, name, defaultBudgetInCents, cycleStartDay)"]
    BillingCycle["BillingCycle\n(id, walletId, startDate, endDate, budgetInCents)"]
    Category["Category\n(id, name)"]
    Product["Product\n(id, name, categoryId, lastPriceInCents, lastPurchaseDate)"]
    Purchase["Purchase\n(id [UUID], cycleId, purchaseDate, purchaseTime, totalInCents)"]
    PurchaseItem["PurchaseItem\n(id, purchaseId, productId, quantity, unitPriceInCents, totalInCents)"]

    Wallet -->|"1:N"| BillingCycle
    BillingCycle -->|"1:N"| Purchase
    Purchase -->|"1:N"| PurchaseItem
    PurchaseItem -->|"N:1"| Product
    Product -->|"N:1"| Category
```

## 3. Idempotent Backup Import Workflow

```mermaid
flowchart TD
    File["JSON Backup File"] --> Parser["JsonBackupImporter.parseAndValidate()"]
    Parser --> SchemaCheck{"Valid Schema Version?"}
    SchemaCheck -- No --> Error["Throw UnsupportedBackupVersionError"]
    SchemaCheck -- Yes --> Plan["ImportMergePlan.buildImportMergePlan()"]
    
    Plan --> UUIDCheck["DuplicatePurchaseDetector (UUID)"]
    Plan --> MatchCat["Category & Product Resolver"]
    Plan --> Reassign["Local Billing Cycle Reassigner"]
    
    Plan --> Preview["Show Import Preview Modal"]
    Preview --> Confirm{"User Confirms?"}
    Confirm -- Cancel --> Abort["Abort (No DB Changes)"]
    Confirm -- Import --> Tx["Execute Atomic DB Transaction"]
    Tx --> Commit["Database Commit & Success Summary"]
```
