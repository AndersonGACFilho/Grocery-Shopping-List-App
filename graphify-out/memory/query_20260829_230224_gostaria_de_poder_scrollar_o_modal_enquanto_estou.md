---
type: "implementation"
date: "2026-08-29T23:02:24.453446+00:00"
question: "gostaria de poder scrollar o modal enquanto estou com o teclado aberto"
contributor: "graphify"
outcome: "useful"
source_nodes: ["AppModal", "ProductFormModal", "PurchaseQuickAddProductModal", "AppCurrencyInput"]
---

# Q: gostaria de poder scrollar o modal enquanto estou com o teclado aberto

## Answer

Expanded from original query via graph vocab: [modal, view, input, product, purchase]. AppModal já centralizava o ScrollView, mas keyboardDismissMode=on-drag fazia o gesto de rolagem dispensar o teclado. O modo foi alterado para none, mantendo keyboardShouldPersistTaps=always e nestedScrollEnabled; o indicador vertical persistente foi habilitado no Android. Validado fisicamente: o modal rolou entre preço/quantidade e nome/categoria com o teclado aberto, enquanto seletor e CTA permaneceram fixos.

## Outcome

- Signal: useful

## Source Nodes

- AppModal
- ProductFormModal
- PurchaseQuickAddProductModal
- AppCurrencyInput