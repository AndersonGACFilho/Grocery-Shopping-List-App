---
type: "implementation"
date: "2026-08-29T22:30:38.059643+00:00"
question: "O conteúdo de todas as páginas entra no entalhe abaixo da navegação e a finalização da tela de compras está esteticamente ruim"
contributor: "graphify"
outcome: "useful"
source_nodes: ["RootNavigator", "tabBarStyle", "PurchaseScreen", "FloatingQuickAddButton", "WalletScreen", "ProductsScreen", "HistoryScreen", "SettingsScreen"]
---

# Q: O conteúdo de todas as páginas entra no entalhe abaixo da navegação e a finalização da tela de compras está esteticamente ruim

## Answer

A investigação expandiu a consulta para navigation, navigator, tab, tabs, bar, bottom, safe, screen, screens, container, style e purchase. A causa era a tab bar absoluta combinada com compensações locais redundantes. RootNavigator passou a aplicar uma área segura inferior única a todas as cenas; tabBarStyle centraliza altura e espaçamento; as telas removeram tabBarClearance próprio; PurchaseScreen usa um dock flutuante arredondado para finalização e o FAB respeita sua altura. Validado no Android físico, com 28 suítes e 120 testes aprovados, typecheck e diff-check limpos.

## Outcome

- Signal: useful

## Source Nodes

- RootNavigator
- tabBarStyle
- PurchaseScreen
- FloatingQuickAddButton
- WalletScreen
- ProductsScreen
- HistoryScreen
- SettingsScreen