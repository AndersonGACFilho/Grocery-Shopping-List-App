/**
 * Base class for all domain and application errors.
 */
export abstract class DomainError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class InvalidCycleStartDayError extends DomainError {
  constructor(day: number) {
    super(`Invalid cycle start day: ${day}. Must be an integer between 1 and 31.`, 'INVALID_CYCLE_START_DAY');
  }
}

export class InvalidQuantityError extends DomainError {
  constructor(quantity: number) {
    super(`Invalid quantity: ${quantity}. Quantity must be strictly greater than 0.`, 'INVALID_QUANTITY');
  }
}

export class InvalidPriceError extends DomainError {
  constructor(price: number) {
    super(`Invalid price: ${price}. Price must be greater than or equal to 0.`, 'INVALID_PRICE');
  }
}

export class InvalidBudgetError extends DomainError {
  constructor(budget: number) {
    super(`Invalid budget: ${budget}. Budget must be greater than or equal to 0.`, 'INVALID_BUDGET');
  }
}

export class InvalidPackageError extends DomainError {
  constructor(size: number | null) {
    super(`Invalid package size: ${size}. A package needs a size greater than 0 and a unit.`, 'INVALID_PACKAGE');
  }
}

export class InvalidNameError extends DomainError {
  constructor(entityName: string) {
    super(`${entityName} name cannot be blank or empty.`, 'INVALID_NAME');
  }
}

export class ProductNotFoundError extends DomainError {
  constructor(productId: string) {
    super(`Product with ID '${productId}' was not found.`, 'PRODUCT_NOT_FOUND');
  }
}

export class CategoryNotFoundError extends DomainError {
  constructor(categoryId: string) {
    super(`Category with ID '${categoryId}' was not found.`, 'CATEGORY_NOT_FOUND');
  }
}

export class CycleNotFoundError extends DomainError {
  constructor(cycleId: string) {
    super(`Billing cycle with ID '${cycleId}' was not found.`, 'CYCLE_NOT_FOUND');
  }
}

export class InvalidCycleDateRangeError extends DomainError {
  constructor(startDate: string, endDate: string) {
    super(`Cycle start date '${startDate}' must be on or before end date '${endDate}'.`, 'INVALID_CYCLE_DATE_RANGE');
  }
}

export class CycleDateOverlapError extends DomainError {
  constructor(cycleId: string, conflictingCycleId: string) {
    super(`Cycle '${cycleId}' overlaps cycle '${conflictingCycleId}'.`, 'CYCLE_DATE_OVERLAP');
  }
}

export class DuplicatePurchaseError extends DomainError {
  constructor(purchaseId: string) {
    super(`Purchase with UUID '${purchaseId}' already exists.`, 'DUPLICATE_PURCHASE');
  }
}

export class UnsupportedBackupVersionError extends DomainError {
  constructor(version: number, supportedVersion: number) {
    super(
      `Unsupported backup schema version: ${version}. Maximum supported version is ${supportedVersion}.`,
      'UNSUPPORTED_BACKUP_VERSION'
    );
  }
}

export class InvalidBackupFormatError extends DomainError {
  constructor(details: string) {
    super(`Invalid backup file format: ${details}`, 'INVALID_BACKUP_FORMAT');
  }
}

export class MarketNotFoundError extends DomainError {
  constructor(marketId: string) {
    super(`Market with ID '${marketId}' was not found.`, 'MARKET_NOT_FOUND');
  }
}

export class ShoppingListNotFoundError extends DomainError {
  constructor(listId: string) {
    super(`Shopping list with ID '${listId}' was not found.`, 'SHOPPING_LIST_NOT_FOUND');
  }
}
