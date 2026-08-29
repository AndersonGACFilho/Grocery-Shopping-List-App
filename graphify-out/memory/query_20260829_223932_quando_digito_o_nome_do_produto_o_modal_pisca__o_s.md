---
type: "implementation"
date: "2026-08-29T22:39:32.758222+00:00"
question: "Quando digito o nome do produto o modal pisca, o seletor de incluir na compra atual some e não consigo habilitá-lo novamente; o mesmo ocorre no cadastro de Produtos e os dois deveriam compartilhar herança visual e de componentes"
contributor: "graphify"
outcome: "useful"
source_nodes: ["AppModal", "ProductFormModal", "ProductsScreen", "PurchaseQuickAddProductModal", "AppInput", "AppCurrencyInput"]
---

# Q: Quando digito o nome do produto o modal pisca, o seletor de incluir na compra atual some e não consigo habilitá-lo novamente; o mesmo ocorre no cadastro de Produtos e os dois deveriam compartilhar herança visual e de componentes

## Answer

Expanded from original query via graph vocab: [product, products, purchase, purchases, modal, input, switch, create, current, add]. AppModal aplicava KeyboardAvoidingView height no Android apesar de a Activity já usar adjustResize, causando redimensionamento duplicado e recálculo do cartão central durante a animação do teclado. O ajuste manual foi desabilitado no Android. Foi criado ProductFormModal como composição compartilhada de nome, categorias, preço, foco, aparência e ações. ProductsScreen passou a consumi-lo e removeu o seletor de categoria duplicado. PurchaseQuickAddProductModal agora estende a mesma composição com quantidade e mantém o modo de compra no rodapé fixo acima do teclado. O Switch recebeu onValueChange próprio e a área textual alterna o estado independentemente. 28 suítes/120 testes, typecheck e diff-check aprovados; validação física ficou aguardando desbloqueio do aparelho.

## Outcome

- Signal: useful

## Source Nodes

- AppModal
- ProductFormModal
- ProductsScreen
- PurchaseQuickAddProductModal
- AppInput
- AppCurrencyInput