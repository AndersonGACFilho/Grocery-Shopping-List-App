---
type: "implementation"
date: "2026-08-29T22:09:51.813533+00:00"
question: "Valide o botão; o botão de finalizar o carrinho sumiu; adicionar algo para limpar a barra de busca"
contributor: "graphify"
outcome: "useful"
source_nodes: ["PurchaseScreen", "AppInput", "FloatingQuickAddButton", "ProductsScreen"]
---

# Q: Valide o botão; o botão de finalizar o carrinho sumiu; adicionar algo para limpar a barra de busca

## Answer

Expanded from original query via vocab: [button, finalize, purchase, product, products, input, query, draft]. A inspeção no Android mostrou que o rodapé de Finalizar compra estava atrás da barra de abas flutuante. PurchaseScreen agora posiciona o rodapé acima de theme.layout.tabBarClearance, mede sua altura real para calcular o espaço da lista e a área segura do FloatingQuickAddButton. AppInput ganhou limpeza acessível e reutilizável, aplicada às buscas de Produtos, Comprar e categorias. Validação física confirmou FAB abrindo modal, arraste persistindo ao trocar de tela, botão Finalizar visível e busca sendo limpa.

## Outcome

- Signal: useful

## Source Nodes

- PurchaseScreen
- AppInput
- FloatingQuickAddButton
- ProductsScreen