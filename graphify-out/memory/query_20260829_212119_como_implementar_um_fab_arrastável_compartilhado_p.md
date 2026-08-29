---
type: "implementation"
date: "2026-08-29T21:21:19.991385+00:00"
question: "Como implementar um FAB arrastável compartilhado para adição rápida em Produtos e Comprar, mantendo posição entre telas na sessão e permitindo quantidade e destino planejado/selecionado?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["FloatingQuickAddButton", "useQuickAddFabStore", "ProductsScreen", "PurchaseScreen", "PurchaseQuickAddProductModal", "useProductsStore", "usePurchaseDraftStore"]
---

# Q: Como implementar um FAB arrastável compartilhado para adição rápida em Produtos e Comprar, mantendo posição entre telas na sessão e permitindo quantidade e destino planejado/selecionado?

## Answer

Foi criado um FloatingQuickAddButton reutilizável com posição normalizada em store Zustand de sessão. ProductsScreen usa o FAB para abrir o cadastro existente, removendo o botão redundante. PurchaseScreen abre um modal específico com nome, categoria, preço, incrementador/decrementador de quantidade e destino Planejados ou Selecionados, reutilizando os stores e casos de uso existentes.

## Outcome

- Signal: useful

## Source Nodes

- FloatingQuickAddButton
- useQuickAddFabStore
- ProductsScreen
- PurchaseScreen
- PurchaseQuickAddProductModal
- useProductsStore
- usePurchaseDraftStore