---
type: "implementation"
date: "2026-08-29T05:38:21.019222+00:00"
question: "Como manter todos os campos e botoes do modal de produtos visiveis com o teclado aberto?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["AppModal", "ProductsScreen", "AppInput"]
---

# Q: Como manter todos os campos e botoes do modal de produtos visiveis com o teclado aberto?

## Answer

O AppModal passou a aceitar um rodape fixo fora da area rolavel; o formulario de produto usa esse rodape para Cancelar e Salvar, com espacamentos compactos e ajuste de teclado. Verificado visualmente no Android com Nome, Categoria, Ultimo preco e ambos os botoes visiveis.

## Outcome

- Signal: useful

## Source Nodes

- AppModal
- ProductsScreen
- AppInput