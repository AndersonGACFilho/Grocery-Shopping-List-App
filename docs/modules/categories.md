# Module: Categories

## 1. Purpose & Responsibilities
Provides domain grouping for catalog products, initial localized default categories creation, and custom category management.

## 2. Domain Rules
- **Category Entity**: `id`, `name`, `createdAt`, `updatedAt`.
- **Default Category Creation**: During first-time application bootstrap, default categories are created in the user's initial interface locale (e.g. `Hortifruti`, `Mercearia`, `Carnes` for `pt-BR`) and saved as regular user domain records.
- **Never Auto-Translate**: Saved category names are user domain data and are NEVER altered or translated when the interface language is switched.

## 3. Public API & Use Cases
- `InitializeDefaultCategoriesUseCase`
- `GetCategoriesUseCase`
- `CreateCategoryUseCase`
- `UpdateCategoryUseCase`
- `DeleteCategoryUseCase`

## 4. Persistence
Stored in `categories` table in SQLite via `SqliteCategoryRepository`.
