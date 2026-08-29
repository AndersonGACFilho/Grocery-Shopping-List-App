---
type: "implementation"
date: "2026-08-29T05:41:27.824123+00:00"
question: "Como deixar o modal de produto menor, com aparencia de card, mantendo todos os campos e botoes visiveis com o teclado?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["AppModal", "ProductsScreen"]
---

# Q: Como deixar o modal de produto menor, com aparencia de card, mantendo todos os campos e botoes visiveis com o teclado?

## Answer

AppModal ganhou largura percentual independente da escala de UI. ProductsScreen usa 92% da largura, maxWidth 480, titulo h3, espacamentos compactos e remove divisores do cabecalho e rodape. No Android, Nome, Categoria, Ultimo preco, Cancelar e Salvar permanecem simultaneamente visiveis acima do teclado.

## Outcome

- Signal: useful

## Source Nodes

- AppModal
- ProductsScreen