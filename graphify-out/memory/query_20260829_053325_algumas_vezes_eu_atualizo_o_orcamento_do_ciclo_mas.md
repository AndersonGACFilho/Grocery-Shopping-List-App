---
type: "query"
date: "2026-08-29T05:33:25.123867+00:00"
question: "algumas vezes eu atualizo o orcamento do ciclo mas o valor não atualiza de vdd quando secre um produto no catalogo algumas vezes nçao consigo digitar no modal de criação de produtos o mesmo ocorre com se nem uso a busca"
contributor: "graphify"
outcome: "useful"
source_nodes: ["UpdateWalletConfigUseCase", "SettingsScreen", "ProductsScreen", "AppModal", "AppInput", "WalletScreen"]
---

# Q: algumas vezes eu atualizo o orcamento do ciclo mas o valor não atualiza de vdd quando secre um produto no catalogo algumas vezes nçao consigo digitar no modal de criação de produtos o mesmo ocorre com se nem uso a busca

## Answer

Expanded via graph vocabulary: SettingsScreen, UpdateWalletConfigUseCase, WalletScreen, ProductsScreen, AppModal, AppInput. Root causes: UpdateWalletConfigUseCase persisted the wallet default but did not update an already-existing active cycle; the product modal relied on incidental native focus while the underlying search keyboard could remain active. Fixed active-cycle budget persistence while preserving historical cycles, forwarded AppInput refs, added deterministic modal focus and keyboard dismissal. Verified modal text entry on the connected Android device and added an integration regression test. TypeScript and tests pass.

## Outcome

- Signal: useful

## Source Nodes

- UpdateWalletConfigUseCase
- SettingsScreen
- ProductsScreen
- AppModal
- AppInput
- WalletScreen