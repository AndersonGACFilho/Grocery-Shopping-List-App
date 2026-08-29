---
type: "implementation"
date: "2026-08-29T22:20:14.255177+00:00"
question: "Validar Planejados e Selecionados, encontrar abordagem melhor, manter todos os dados visíveis com teclado e melhorar digitação da quantidade sem vírgula"
contributor: "graphify"
outcome: "useful"
source_nodes: ["PurchaseQuickAddProductModal", "PurchaseScreen", "PurchasePlanningUseCases", "usePurchaseDraftStore", "AppQuantityStepper", "AppNumericKeypad"]
---

# Q: Validar Planejados e Selecionados, encontrar abordagem melhor, manter todos os dados visíveis com teclado e melhorar digitação da quantidade sem vírgula

## Answer

Expanded from original query via vocab: [purchase, draft, item, items, quantity, price, product, products, input, modal]. Selected era o rascunho da compra atual e entrava no total; Planned era uma intenção persistida para depois. A interface foi renomeada para Compra atual e Para depois. No modal, a escolha técnica foi substituída por um switch Incluir na compra atual, ligado por padrão, com texto explicativo e CTA contextual Adicionar à compra ou Salvar para depois. O modal foi compactado com preço e quantidade na mesma linha, cabeçalho/rodapé densos e ação fixa. A quantidade direta aceita somente dígitos e o keypad exato não exige separador decimal.

## Outcome

- Signal: useful

## Source Nodes

- PurchaseQuickAddProductModal
- PurchaseScreen
- PurchasePlanningUseCases
- usePurchaseDraftStore
- AppQuantityStepper
- AppNumericKeypad